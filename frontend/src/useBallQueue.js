import { useEffect, useRef, useState } from 'react';
import { api, getToken } from './api.js';
import { invalidateCache, seedCache } from './useFetch.js';
import { applyLocalFlowToView, applyUndoToView, validateBall } from './engine/scoring.js';

function getInningsCfg(v) {
  const match = v?.match;
  if (!match) return null;
  const innIndex = (match.currentInnings || 1) - 1;
  const inn = v.innings?.[innIndex];
  if (!inn) return null;
  const isHomeBatting = inn.battingTeam === match.homeTeam.id;
  const battingXI = ((isHomeBatting ? match.xi?.home : match.xi?.away) || []).map((p) => p.id);
  const bowlingXI = ((isHomeBatting ? match.xi?.away : match.xi?.home) || []).map((p) => p.id);
  return {
    inn,
    cfg: {
      maxOvers: match.overs,
      battingXI,
      bowlingXI,
      target: inn.target ?? null,
    },
  };
}

const EMPTY_FLOW = { inn1Balls: [], inn2Started: false, inn2Balls: [] };
const FLOW_PREFIX = 'cricket_local_flow_';
const inFlightFlushes = new Map();

export function readStoredFlow(matchId) {
  try {
    const rawFlow = localStorage.getItem(`${FLOW_PREFIX}${matchId}`);
    if (rawFlow) {
      const parsed = JSON.parse(rawFlow);
      return {
        inn1Balls: Array.isArray(parsed?.inn1Balls) ? parsed.inn1Balls : [],
        inn2Started: Boolean(parsed?.inn2Started),
        inn2Balls: Array.isArray(parsed?.inn2Balls) ? parsed.inn2Balls : [],
      };
    }
    const legacy = localStorage.getItem(`cricket_ball_queue_${matchId}`);
    if (legacy) {
      const arr = JSON.parse(legacy);
      if (Array.isArray(arr) && arr.length > 0) {
        return { inn1Balls: arr, inn2Started: false, inn2Balls: [] };
      }
    }
  } catch {}
  return { ...EMPTY_FLOW };
}

function writeStoredFlow(matchId, f) {
  try {
    localStorage.removeItem(`cricket_ball_queue_${matchId}`);
    if (!hasPendingFlow(f)) {
      localStorage.removeItem(`${FLOW_PREFIX}${matchId}`);
    } else {
      localStorage.setItem(`${FLOW_PREFIX}${matchId}`, JSON.stringify(f));
    }
  } catch (e) {
    console.warn('Could not persist local match flow to localStorage:', e);
  }
}

export function hasPendingFlow(flow) {
  return Boolean(
    flow &&
      ((flow.inn1Balls && flow.inn1Balls.length > 0) ||
        flow.inn2Started ||
        (flow.inn2Balls && flow.inn2Balls.length > 0))
  );
}

/**
 * Flushes one match's pending local flow to the backend DB safely & idempotently.
 * Safe to call on navigation Back, Dashboard/Matches load, or before Logout.
 */
export async function flushStoredFlow(matchId) {
  if (!matchId || matchId.startsWith('offline_')) return { ok: true };
  if (inFlightFlushes.has(matchId)) {
    return inFlightFlushes.get(matchId);
  }
  const snap = readStoredFlow(matchId);
  if (!hasPendingFlow(snap)) return { ok: true };
  const token = getToken();
  if (!token || token === 'offline_token') return { ok: false, unauthenticated: true };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, offline: true };

  const p = (async () => {
    try {
      const res = await api(`/matches/${matchId}/complete-local`, {
        method: 'POST',
        body: {
          inn1Balls: (snap.inn1Balls || []).map((b) => b.candidate || b),
          startSecondInnings: Boolean(snap.inn2Started),
          inn2Balls: (snap.inn2Balls || []).map((b) => b.candidate || b),
          finish: false,
        },
      });
      const latest = readStoredFlow(matchId);
      const serverInn = res?.match?.currentInnings || 1;
      const nextFlow = {
        inn1Balls: serverInn === 1 ? (latest.inn1Balls || []).slice((snap.inn1Balls || []).length) : [],
        inn2Started: serverInn >= 2 ? false : Boolean(latest.inn2Started && !snap.inn2Started),
        inn2Balls: (latest.inn2Balls || []).slice((snap.inn2Balls || []).length),
      };
      writeStoredFlow(matchId, nextFlow);
      if (res?.match?.id) {
        seedCache(`/matches/${matchId}`, res);
      }
      invalidateCache(['/matches', '/stats', '/tournaments']);
      return { ok: true, res };
    } catch (err) {
      if (err?.status === 409 || err?.status === 404) {
        // Match already ended or removed on server — check status before discarding
        try {
          const check = await api(`/matches/${matchId}`);
          if (check?.match?.status && check.match.status !== 'live') {
            writeStoredFlow(matchId, { ...EMPTY_FLOW });
            seedCache(`/matches/${matchId}`, check);
            invalidateCache(['/matches', '/stats', '/tournaments']);
            return { ok: true, res: check };
          }
        } catch {}
      }
      return { ok: false, error: err?.message || 'Sync deferred' };
    }
  })().finally(() => {
    inFlightFlushes.delete(matchId);
  });

  inFlightFlushes.set(matchId, p);
  return p;
}

/**
 * Flushes ALL pending local match flows in localStorage (e.g. before Logout or on Dashboard/Matches open).
 */
export async function flushAllLocalMatchFlows({ timeoutMs = 4000 } = {}) {
  if (typeof window === 'undefined') return { ok: true };
  const token = getToken();
  if (!token || token === 'offline_token') return { ok: false };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false };
  let keys = [];
  try {
    keys = Object.keys(localStorage).filter((k) => k.startsWith(FLOW_PREFIX));
  } catch {
    return { ok: true };
  }
  if (keys.length === 0) return { ok: true };
  const ids = keys.map((k) => k.slice(FLOW_PREFIX.length)).filter(Boolean);
  const work = Promise.allSettled(ids.map((id) => flushStoredFlow(id)));
  if (timeoutMs > 0) {
    await Promise.race([
      work,
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } else {
    await work;
  }
  return { ok: true };
}

function activeBallsOf(flow, serverCurrentInnings = 1) {
  if (!flow) return [];
  if (flow.inn2Started || serverCurrentInnings === 2) return flow.inn2Balls || [];
  return flow.inn1Balls || [];
}

export function useBallQueue({
  matchId,
  view,
  setData,
  setActError,
  liveSyncEnabled = true,
  syncInterval = 1,
}) {
  const [flow, setFlow] = useState(() => readStoredFlow(matchId));
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'syncing' | 'buffered' | 'local' | 'offline' | 'error'

  const flowRef = useRef(flow);
  flowRef.current = flow;

  const liveSyncRef = useRef(Boolean(liveSyncEnabled));
  liveSyncRef.current = Boolean(liveSyncEnabled);

  const intervalRef = useRef(Math.max(1, Math.min(6, Number(syncInterval) || 1)));
  intervalRef.current = Math.max(1, Math.min(6, Number(syncInterval) || 1));

  const serverViewRef = useRef(view);
  const optimisticViewRef = useRef(view);
  useEffect(() => {
    if (view && !hasPendingFlow(flowRef.current)) {
      serverViewRef.current = view;
      optimisticViewRef.current = view;
    }
  }, [view]);

  const isProcessingRef = useRef(false);
  const retryTimerRef = useRef(null);
  const waitersRef = useRef([]);
  const persistTimerRef = useRef(null);

  const resolveWaiters = (result) => {
    const waiters = waitersRef.current.splice(0, waitersRef.current.length);
    waiters.forEach((resolve) => resolve(result));
  };

  const persistNow = (f) => {
    writeStoredFlow(matchId, f);
  };

  useEffect(() => {
    // Reload stored flow if matchId changed cleanly
    const stored = readStoredFlow(matchId);
    flowRef.current = stored;
    setFlow(stored);

    // Wait for any unmount-triggered flush from previous screen before syncing fresh view
    if (inFlightFlushes.has(matchId)) {
      inFlightFlushes.get(matchId).then((r) => {
        const after = readStoredFlow(matchId);
        flowRef.current = after;
        setFlow(after);
        if (r?.res?.match) {
          serverViewRef.current = r.res;
          const merged = hasPendingFlow(after) ? applyLocalFlowToView(r.res, after) : r.res;
          optimisticViewRef.current = merged;
          setData(merged);
        }
      });
    }

    const flushOnLeave = () => {
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      persistNow(flowRef.current);
    };
    window.addEventListener('beforeunload', flushOnLeave);
    window.addEventListener('pagehide', flushOnLeave);
    return () => {
      window.removeEventListener('beforeunload', flushOnLeave);
      window.removeEventListener('pagehide', flushOnLeave);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      persistNow(flowRef.current);
      if (hasPendingFlow(flowRef.current)) {
        // Push local score updates into live DB when user leaves/backs out of scoring page
        flushStoredFlow(matchId);
      }
      resolveWaiters({ ok: false, error: 'Cancelled' });
    };
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveFlow = (nextFlow) => {
    flowRef.current = nextFlow;
    setFlow(nextFlow);
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    persistNow(nextFlow);
  };

  const applyServerWithRemaining = (res, nextFlow) => {
    serverViewRef.current = res;
    saveFlow(nextFlow);
    if (!hasPendingFlow(nextFlow)) {
      optimisticViewRef.current = res;
      setData(res);
      setSyncStatus('synced');
      if (setActError) setActError('');
    } else {
      const merged = applyLocalFlowToView(res, nextFlow);
      optimisticViewRef.current = merged;
      setData(merged);
    }
  };

  const processQueue = async ({ force = false } = {}) => {
    const f = flowRef.current;
    if (isProcessingRef.current || !hasPendingFlow(f)) {
      if (!isProcessingRef.current && !hasPendingFlow(f)) {
        resolveWaiters({ ok: true });
      }
      return;
    }
    if (!force && !liveSyncRef.current) {
      setSyncStatus('local');
      return;
    }
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    isProcessingRef.current = true;
    setSyncStatus('syncing');

    let shouldScheduleRetry = false;
    let lastErrMessage = '';

    while (hasPendingFlow(flowRef.current)) {
      const snap = flowRef.current;
      const serverInn = serverViewRef.current?.match?.currentInnings || 1;
      try {
        // If 2nd innings was started locally OR we have both innings buffered, upload via /complete-local
        if (serverInn === 1 && (snap.inn2Started || snap.inn2Balls.length > 0)) {
          const res = await api(`/matches/${matchId}/complete-local`, {
            method: 'POST',
            body: {
              inn1Balls: snap.inn1Balls.map((b) => b.candidate),
              startSecondInnings: true,
              inn2Balls: snap.inn2Balls.map((b) => b.candidate),
              finish: false,
            },
          });
          const cur = flowRef.current;
          const remainingInn2 = cur.inn2Balls.slice(snap.inn2Balls.length);
          applyServerWithRemaining(res, { inn1Balls: [], inn2Started: false, inn2Balls: remainingInn2 });
          continue;
        }

        const activeKey = serverInn === 2 ? 'inn2Balls' : 'inn1Balls';
        const batch = [...(snap[activeKey] || [])];
        if (batch.length === 0) {
          applyServerWithRemaining(serverViewRef.current, { ...EMPTY_FLOW });
          break;
        }

        if (batch.length > 1) {
          const res = await api(`/matches/${matchId}/balls/batch`, {
            method: 'POST',
            body: { balls: batch.map((b) => b.candidate) },
          });
          const cur = flowRef.current;
          const nextFlow = {
            ...cur,
            [activeKey]: (cur[activeKey] || []).slice(batch.length),
          };
          applyServerWithRemaining(res, nextFlow);
        } else {
          const res = await api(`/matches/${matchId}/balls`, {
            method: 'POST',
            body: batch[0].candidate,
          });
          const cur = flowRef.current;
          const nextFlow = {
            ...cur,
            [activeKey]: (cur[activeKey] || []).slice(1),
          };
          applyServerWithRemaining(res, nextFlow);
        }
      } catch (err) {
        console.error('Ball queue update error:', err);
        lastErrMessage = err.message || 'Update error';

        const isNetwork = !navigator.onLine || err.message?.includes('network') || err.message?.includes('Failed to fetch');
        if (isNetwork) {
          setSyncStatus('offline');
          shouldScheduleRetry = true;
          break;
        }

        const activeKey = (serverViewRef.current?.match?.currentInnings || 1) === 2 ? 'inn2Balls' : 'inn1Balls';
        const batch = snap[activeKey] || [];
        if (batch.length > 1 && err.status >= 400 && err.status < 500 && !snap.inn2Started) {
          const item = batch[0];
          try {
            const singleRes = await api(`/matches/${matchId}/balls`, {
              method: 'POST',
              body: item.candidate,
            });
            const cur = flowRef.current;
            applyServerWithRemaining(singleRes, {
              ...cur,
              [activeKey]: (cur[activeKey] || []).slice(1),
            });
          } catch (singleErr) {
            if (singleErr.status >= 400 && singleErr.status < 500) {
              if (setActError) setActError(`Scoring error: ${singleErr.message}`);
              setSyncStatus('error');
              const cur = flowRef.current;
              saveFlow({ ...cur, [activeKey]: (cur[activeKey] || []).slice(1) });
            } else {
              setSyncStatus('error');
              shouldScheduleRetry = true;
              break;
            }
          }
          continue;
        }

        if (err.status >= 400 && err.status < 500 && err.status !== 409) {
          if (setActError) setActError(`Scoring error: ${err.message}`);
          setSyncStatus('error');
          if (!snap.inn2Started && batch.length > 0) {
            const cur = flowRef.current;
            saveFlow({ ...cur, [activeKey]: (cur[activeKey] || []).slice(1) });
          } else {
            break;
          }
        } else {
          setSyncStatus('error');
          shouldScheduleRetry = true;
          break;
        }
      }
    }

    isProcessingRef.current = false;
    if (!hasPendingFlow(flowRef.current)) {
      setSyncStatus('synced');
      resolveWaiters({ ok: true });
    } else if (shouldScheduleRetry) {
      resolveWaiters({ ok: false, error: lastErrMessage || 'Updating scores… Please wait a moment and try again.' });
      if (liveSyncRef.current) {
        retryTimerRef.current = setTimeout(() => {
          processQueue();
        }, 3000);
      }
    } else {
      resolveWaiters({ ok: false, error: lastErrMessage || 'Pending balls could not be updated' });
    }
  };

  /**
   * Waits until all queued balls have finished syncing to the server.
   */
  const flushQueue = () => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
      persistNow(flowRef.current);
    }
    if (!hasPendingFlow(flowRef.current) && !isProcessingRef.current) {
      return Promise.resolve({ ok: true });
    }
    return new Promise((resolve) => {
      waitersRef.current.push(resolve);
      processQueue({ force: true });
    });
  };

  /**
   * Transitions from 1st innings to 2nd innings 100% locally in 0ms when Live Updates is OFF.
   */
  const startSecondInningsLocally = () => {
    const baseView = serverViewRef.current || view;
    const nextFlow = {
      ...flowRef.current,
      inn2Started: true,
    };
    const merged = applyLocalFlowToView(baseView, nextFlow);
    optimisticViewRef.current = merged;
    setData(merged);
    saveFlow(nextFlow);
    setSyncStatus('local');
    return merged;
  };

  /**
   * Uploads all locally stored Innings 1 & Innings 2 balls and finishes the match in ONE API request.
   */
  const completeMatchLocally = async ({ force, tieBreakWinner } = {}) => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
      persistNow(flowRef.current);
    }
    if (inFlightFlushes.has(matchId)) {
      await inFlightFlushes.get(matchId);
    }
    const snap = readStoredFlow(matchId);
    flowRef.current = snap;
    setSyncStatus('syncing');
    try {
      const res = await api(`/matches/${matchId}/complete-local`, {
        method: 'POST',
        body: {
          inn1Balls: (snap.inn1Balls || []).map((b) => b.candidate || b),
          startSecondInnings: Boolean(snap.inn2Started),
          inn2Balls: (snap.inn2Balls || []).map((b) => b.candidate || b),
          finish: true,
          force: force || undefined,
          tieBreakWinner,
        },
      });
      serverViewRef.current = res;
      optimisticViewRef.current = res;
      saveFlow({ ...EMPTY_FLOW });
      if (res?.match?.id) {
        seedCache(`/matches/${matchId}`, res);
      }
      invalidateCache(['/matches', '/stats', '/tournaments', '/teams']);
      setData(res);
      setSyncStatus('synced');
      if (setActError) setActError('');
      return res;
    } catch (err) {
      setSyncStatus('error');
      throw err;
    }
  };

  // Listen to browser coming online to resume queue sync when live sync threshold is met
  useEffect(() => {
    const handleOnline = () => {
      const active = activeBallsOf(flowRef.current, serverViewRef.current?.match?.currentInnings || 1);
      if (liveSyncRef.current && active.length >= intervalRef.current) {
        processQueue();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-apply stored local flow upon load
  useEffect(() => {
    if (hasPendingFlow(flowRef.current) && view) {
      if (!serverViewRef.current || serverViewRef.current.match?.id !== view.match?.id) {
        serverViewRef.current = view;
      }
      const optimisticView = applyLocalFlowToView(serverViewRef.current || view, flowRef.current);
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      const currIdx = (optimisticView?.match?.currentInnings || 1) - 1;
      const innCompleted = Boolean(optimisticView?.innings?.[currIdx]?.state?.completed);
      const active = activeBallsOf(flowRef.current, serverViewRef.current?.match?.currentInnings || 1);
      if (liveSyncRef.current && (flowRef.current.inn2Started || active.length >= intervalRef.current || innCompleted)) {
        processQueue();
      } else {
        setSyncStatus(liveSyncRef.current ? 'buffered' : 'local');
      }
    }
  }, [view?.match?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // React when Live Updates flag / interval changes
  useEffect(() => {
    if (!hasPendingFlow(flowRef.current)) return;
    const active = activeBallsOf(flowRef.current, serverViewRef.current?.match?.currentInnings || 1);
    if (liveSyncEnabled && (flowRef.current.inn2Started || active.length >= intervalRef.current)) {
      processQueue();
    } else if (!isProcessingRef.current) {
      setSyncStatus(liveSyncEnabled ? 'buffered' : 'local');
    }
  }, [liveSyncEnabled, syncInterval]); // eslint-disable-line react-hooks/exhaustive-deps

  // User submits a ball — synchronously validates against latest state so 1-over never reaches 1.1
  const sendBall = (candidate) => {
    const baseView = serverViewRef.current || view;
    const latestView = hasPendingFlow(flowRef.current)
      ? (optimisticViewRef.current || applyLocalFlowToView(baseView, flowRef.current))
      : (optimisticViewRef.current || baseView);

    const ctx = getInningsCfg(latestView);
    if (!ctx) return false;
    if (ctx.inn.state?.completed) return false;
    const problem = validateBall(ctx.inn.state, ctx.cfg, candidate);
    if (problem) return false;

    const serverInn = baseView?.match?.currentInnings || 1;
    const isInn2 = flowRef.current.inn2Started || serverInn === 2;
    const activeKey = isInn2 ? 'inn2Balls' : 'inn1Balls';
    const ballId = candidate.clientId || `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const stampedCandidate = { ...candidate, clientId: ballId };
    const nextBalls = [
      ...(flowRef.current[activeKey] || []),
      { id: ballId, candidate: stampedCandidate },
    ];
    const nextFlow = { ...flowRef.current, [activeKey]: nextBalls };

    const optimisticView = applyLocalFlowToView(baseView, nextFlow);
    optimisticViewRef.current = optimisticView;
    setData(optimisticView);
    saveFlow(nextFlow);

    const currIdx = (optimisticView?.match?.currentInnings || 1) - 1;
    const inningsCompleted = Boolean(optimisticView?.innings?.[currIdx]?.state?.completed);

    if (liveSyncRef.current) {
      if (nextBalls.length >= intervalRef.current || inningsCompleted) {
        processQueue();
      } else {
        setSyncStatus('buffered');
      }
    } else {
      setSyncStatus('local');
    }
    return true;
  };

  // User clicks undo — optimistic instantaneous rollback!
  const undoBall = async () => {
    const baseView = serverViewRef.current || view;
    const serverInn = baseView?.match?.currentInnings || 1;
    const isInn2 = flowRef.current.inn2Started || serverInn === 2;
    const activeKey = isInn2 ? 'inn2Balls' : 'inn1Balls';
    const activeList = flowRef.current[activeKey] || [];

    if (activeList.length > 0) {
      const nextFlow = { ...flowRef.current, [activeKey]: activeList.slice(0, -1) };
      const optimisticView = hasPendingFlow(nextFlow)
        ? applyLocalFlowToView(baseView, nextFlow)
        : baseView;
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      saveFlow(nextFlow);
      if (!hasPendingFlow(nextFlow)) {
        setSyncStatus('synced');
      } else if (!isProcessingRef.current) {
        setSyncStatus(liveSyncRef.current ? 'buffered' : 'local');
      }
      return { ok: true };
    }

    // If 2nd innings was started locally with 0 balls bowled, stepping back returns to TargetView
    if (flowRef.current.inn2Started && serverInn === 1) {
      const nextFlow = { ...flowRef.current, inn2Started: false };
      const optimisticView = hasPendingFlow(nextFlow) ? applyLocalFlowToView(baseView, nextFlow) : baseView;
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      saveFlow(nextFlow);
      setSyncStatus('local');
      return { ok: true };
    }

    // Queue is empty: optimistically pop the last ball from current view state immediately!
    const prevView = baseView;
    const optimisticView = applyUndoToView(prevView);
    if (optimisticView && optimisticView !== prevView) {
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      serverViewRef.current = optimisticView;
    }

    setSyncStatus('syncing');
    try {
      const res = await api(`/matches/${matchId}/balls/last`, { method: 'DELETE' });
      serverViewRef.current = res;
      if (!hasPendingFlow(flowRef.current)) {
        optimisticViewRef.current = res;
        setData(res);
      } else {
        const merged = applyLocalFlowToView(res, flowRef.current);
        optimisticViewRef.current = merged;
        setData(merged);
      }
      setSyncStatus('synced');
      if (setActError) setActError('');
      return { ok: true, data: res };
    } catch (err) {
      console.error('Server undo error:', err);
      if (prevView) {
        optimisticViewRef.current = prevView;
        setData(prevView);
        serverViewRef.current = prevView;
      }
      setSyncStatus('error');
      if (setActError) setActError(`Undo failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  };

  const syncServerView = (res) => {
    if (!res?.match) return;
    serverViewRef.current = res;
    if (hasPendingFlow(flowRef.current)) {
      const merged = applyLocalFlowToView(res, flowRef.current);
      optimisticViewRef.current = merged;
      setData(merged);
    } else {
      optimisticViewRef.current = res;
      setData(res);
    }
  };

  const queue = activeBallsOf(flow, view?.match?.currentInnings || 1);

  return {
    queue,
    hasLocalFlow: hasPendingFlow(flow),
    syncStatus,
    liveSyncEnabled: Boolean(liveSyncEnabled),
    syncInterval: Math.max(1, Math.min(6, Number(syncInterval) || 1)),
    sendBall,
    undoBall,
    flushQueue,
    startSecondInningsLocally,
    completeMatchLocally,
    syncServerView,
  };
}
