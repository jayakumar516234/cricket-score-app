import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { applyQueueToView, applyUndoToView, validateBall } from './engine/scoring.js';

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

export function useBallQueue({
  matchId,
  view,
  setData,
  setActError,
  liveSyncEnabled = true,
  syncInterval = 1,
}) {
  const [queue, setQueue] = useState(() => {
    try {
      const stored = localStorage.getItem(`cricket_ball_queue_${matchId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'syncing' | 'buffered' | 'local' | 'offline' | 'error'

  const queueRef = useRef(queue);
  queueRef.current = queue;

  const liveSyncRef = useRef(Boolean(liveSyncEnabled));
  liveSyncRef.current = Boolean(liveSyncEnabled);

  const intervalRef = useRef(Math.max(1, Math.min(6, Number(syncInterval) || 1)));
  intervalRef.current = Math.max(1, Math.min(6, Number(syncInterval) || 1));

  const serverViewRef = useRef(view);
  const optimisticViewRef = useRef(view);
  // Keep refs updated with incoming server view when queue is empty
  useEffect(() => {
    if (view && queueRef.current.length === 0) {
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

  const persistNow = (q) => {
    try {
      if (q.length === 0) {
        localStorage.removeItem(`cricket_ball_queue_${matchId}`);
      } else {
        localStorage.setItem(`cricket_ball_queue_${matchId}`, JSON.stringify(q));
      }
    } catch (e) {
      console.warn('Could not persist ball queue to localStorage:', e);
    }
  };

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (persistTimerRef.current) {
        clearTimeout(persistTimerRef.current);
        persistNow(queueRef.current);
      }
      resolveWaiters({ ok: false, error: 'Cancelled' });
    };
  }, [matchId]);

  const saveQueue = (q, { deferStorage = false } = {}) => {
    queueRef.current = q;
    setQueue(q);
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
    }
    if (deferStorage) {
      persistTimerRef.current = setTimeout(() => {
        persistTimerRef.current = null;
        persistNow(queueRef.current);
      }, 0);
    } else {
      persistNow(q);
    }
  };

  const applyServerAndRemaining = (res, consumedCount) => {
    serverViewRef.current = res;
    const remaining = queueRef.current.slice(consumedCount);
    saveQueue(remaining);
    if (remaining.length === 0) {
      optimisticViewRef.current = res;
      setData(res);
      setSyncStatus('synced');
      if (setActError) setActError('');
    } else {
      const optimisticView = applyQueueToView(res, remaining);
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
    }
    return remaining;
  };

  const processQueue = async ({ force = false } = {}) => {
    if (isProcessingRef.current || queueRef.current.length === 0) {
      if (!isProcessingRef.current && queueRef.current.length === 0) {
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

    while (queueRef.current.length > 0) {
      const batch = [...queueRef.current];
      try {
        if (batch.length > 1) {
          const res = await api(`/matches/${matchId}/balls/batch`, {
            method: 'POST',
            body: { balls: batch.map((b) => b.candidate) },
          });
          applyServerAndRemaining(res, batch.length);
        } else {
          const res = await api(`/matches/${matchId}/balls`, {
            method: 'POST',
            body: batch[0].candidate,
          });
          applyServerAndRemaining(res, 1);
        }
      } catch (err) {
        console.error('Ball queue sync error:', err);
        lastErrMessage = err.message || 'Sync error';

        const isNetwork = !navigator.onLine || err.message?.includes('network') || err.message?.includes('Failed to fetch');
        if (isNetwork) {
          setSyncStatus('offline');
          shouldScheduleRetry = true;
          break;
        }

        // If a multi-ball batch failed validation (4xx), process one-by-one so only the bad ball is isolated
        if (batch.length > 1 && err.status >= 400 && err.status < 500) {
          const item = queueRef.current[0];
          try {
            const singleRes = await api(`/matches/${matchId}/balls`, {
              method: 'POST',
              body: item.candidate,
            });
            applyServerAndRemaining(singleRes, 1);
          } catch (singleErr) {
            if (singleErr.status >= 400 && singleErr.status < 500) {
              if (setActError) setActError(`Scoring error: ${singleErr.message}`);
              setSyncStatus('error');
              saveQueue(queueRef.current.slice(1));
            } else {
              setSyncStatus('error');
              shouldScheduleRetry = true;
              break;
            }
          }
          continue;
        }

        if (err.status >= 400 && err.status < 500) {
          if (setActError) setActError(`Scoring error: ${err.message}`);
          setSyncStatus('error');
          saveQueue(queueRef.current.slice(1));
        } else {
          setSyncStatus('error');
          shouldScheduleRetry = true;
          break;
        }
      }
    }

    isProcessingRef.current = false;
    if (queueRef.current.length === 0) {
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
   * Always flushes regardless of interval or live-sync gate (used on innings/match end & manual sync).
   */
  const flushQueue = () => {
    if (persistTimerRef.current) {
      clearTimeout(persistTimerRef.current);
      persistTimerRef.current = null;
      persistNow(queueRef.current);
    }
    if (queueRef.current.length === 0 && !isProcessingRef.current) {
      return Promise.resolve({ ok: true });
    }
    return new Promise((resolve) => {
      waitersRef.current.push(resolve);
      processQueue({ force: true });
    });
  };

  // Listen to browser coming online to resume queue sync when live sync threshold is met
  useEffect(() => {
    const handleOnline = () => {
      if (liveSyncRef.current && queueRef.current.length >= intervalRef.current) {
        processQueue();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-apply stored local balls upon load and auto-sync only if live gate + interval threshold allow
  useEffect(() => {
    if (queueRef.current.length > 0 && view) {
      if (!serverViewRef.current || serverViewRef.current.match?.id !== view.match?.id) {
        serverViewRef.current = view;
      }
      const optimisticView = applyQueueToView(serverViewRef.current || view, queueRef.current);
      setData(optimisticView);
      const currIdx = (optimisticView?.match?.currentInnings || 1) - 1;
      const innCompleted = Boolean(optimisticView?.innings?.[currIdx]?.state?.completed);
      if (liveSyncRef.current && (queueRef.current.length >= intervalRef.current || innCompleted)) {
        processQueue();
      } else {
        setSyncStatus(liveSyncRef.current ? 'buffered' : 'local');
      }
    }
  }, [view?.match?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // React immediately when Super Admin / Settings live sync flags or interval change
  useEffect(() => {
    if (queueRef.current.length === 0) return;
    if (liveSyncEnabled && queueRef.current.length >= intervalRef.current) {
      processQueue();
    } else if (!isProcessingRef.current) {
      setSyncStatus(liveSyncEnabled ? 'buffered' : 'local');
    }
  }, [liveSyncEnabled, syncInterval]); // eslint-disable-line react-hooks/exhaustive-deps

  // User submits a ball — synchronously validates against the latest state so rapid double-taps can never push 1.1 or an illegal 7th ball
  const sendBall = (candidate) => {
    const baseView = serverViewRef.current || view;
    const latestView = queueRef.current.length > 0
      ? (optimisticViewRef.current || applyQueueToView(baseView, queueRef.current))
      : (optimisticViewRef.current || baseView);

    const ctx = getInningsCfg(latestView);
    if (!ctx) return false;
    if (ctx.inn.state?.completed) return false;
    const problem = validateBall(ctx.inn.state, ctx.cfg, candidate);
    if (problem) return false;

    const newQueue = [...queueRef.current, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, candidate }];
    const optimisticView = applyQueueToView(baseView, newQueue);
    optimisticViewRef.current = optimisticView;
    setData(optimisticView);
    saveQueue(newQueue, { deferStorage: true });

    const currIdx = (optimisticView?.match?.currentInnings || 1) - 1;
    const inningsCompleted = Boolean(optimisticView?.innings?.[currIdx]?.state?.completed);

    if (liveSyncRef.current) {
      if (newQueue.length >= intervalRef.current || inningsCompleted) {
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
    if (queueRef.current.length > 0) {
      // Cancel the most recently queued ball locally
      const remaining = queueRef.current.slice(0, -1);
      const baseView = serverViewRef.current || view;
      const optimisticView = remaining.length > 0 ? applyQueueToView(baseView, remaining) : baseView;
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      saveQueue(remaining, { deferStorage: true });
      if (remaining.length === 0) {
        setSyncStatus('synced');
      } else if (!isProcessingRef.current) {
        setSyncStatus(liveSyncRef.current ? 'buffered' : 'local');
      }
      return { ok: true };
    }

    // Queue is empty: optimistically pop the last ball from current view state immediately!
    const prevView = serverViewRef.current || view;
    const optimisticView = applyUndoToView(prevView);
    if (optimisticView && optimisticView !== prevView) {
      // INSTANT UI UPDATE (<1ms)
      optimisticViewRef.current = optimisticView;
      setData(optimisticView);
      serverViewRef.current = optimisticView;
    }

    // Call server undo in background / async
    setSyncStatus('syncing');
    try {
      const res = await api(`/matches/${matchId}/balls/last`, { method: 'DELETE' });
      serverViewRef.current = res;
      // If no new balls were queued while deleting, apply confirmed server view
      if (queueRef.current.length === 0) {
        optimisticViewRef.current = res;
        setData(res);
      } else {
        const merged = applyQueueToView(res, queueRef.current);
        optimisticViewRef.current = merged;
        setData(merged);
      }
      setSyncStatus('synced');
      if (setActError) setActError('');
      return { ok: true, data: res };
    } catch (err) {
      console.error('Server undo error:', err);
      // Rollback to previous view if delete failed on server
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
    if (queueRef.current.length > 0) {
      const merged = applyQueueToView(res, queueRef.current);
      optimisticViewRef.current = merged;
      setData(merged);
    } else {
      optimisticViewRef.current = res;
      setData(res);
    }
  };

  return {
    queue,
    syncStatus,
    liveSyncEnabled: Boolean(liveSyncEnabled),
    syncInterval: Math.max(1, Math.min(6, Number(syncInterval) || 1)),
    sendBall,
    undoBall,
    flushQueue,
    syncServerView,
  };
}
