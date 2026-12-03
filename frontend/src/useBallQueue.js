import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { applyQueueToView, applyUndoToView } from './engine/scoring.js';

export function useBallQueue({ matchId, view, setData, setActError, act }) {
  const [queue, setQueue] = useState(() => {
    try {
      const stored = localStorage.getItem(`cricket_ball_queue_${matchId}`);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'syncing' | 'offline' | 'error'

  const queueRef = useRef(queue);
  queueRef.current = queue;

  const serverViewRef = useRef(view);
  // Keep serverViewRef updated with incoming server view when queue is empty
  useEffect(() => {
    if (view && queueRef.current.length === 0) {
      serverViewRef.current = view;
    }
  }, [view]);

  const isProcessingRef = useRef(false);
  const retryTimerRef = useRef(null);
  const waitersRef = useRef([]);

  const resolveWaiters = (result) => {
    const waiters = waitersRef.current.splice(0, waitersRef.current.length);
    waiters.forEach((resolve) => resolve(result));
  };

  useEffect(() => {
    return () => {
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      resolveWaiters({ ok: false, error: 'Cancelled' });
    };
  }, [matchId]);

  const saveQueue = (q) => {
    queueRef.current = q;
    setQueue(q);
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

  const processQueue = async () => {
    if (isProcessingRef.current || queueRef.current.length === 0) {
      if (!isProcessingRef.current && queueRef.current.length === 0) {
        resolveWaiters({ ok: true });
      }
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
      const item = queueRef.current[0];
      try {
        const res = await api(`/matches/${matchId}/balls`, {
          method: 'POST',
          body: item.candidate,
        });

        // Ball successfully written on server!
        serverViewRef.current = res;
        const remaining = queueRef.current.slice(1);
        saveQueue(remaining);

        if (remaining.length === 0) {
          setData(res);
          setSyncStatus('synced');
          if (setActError) setActError('');
        } else {
          // Re-apply remaining pending balls on top of new confirmed baseline
          const optimisticView = applyQueueToView(res, remaining);
          setData(optimisticView);
        }
      } catch (err) {
        console.error('Ball queue sync error:', err);
        lastErrMessage = err.message || 'Sync error';

        // If client is offline or fetch failed (network down)
        const isNetwork = !navigator.onLine || err.message?.includes('network') || err.message?.includes('Failed to fetch');
        if (isNetwork) {
          setSyncStatus('offline');
          shouldScheduleRetry = true;
          break;
        } else if (err.status >= 400 && err.status < 500) {
          // Validation conflict (e.g. state was already modified on another device)
          if (setActError) setActError(`Scoring error: ${err.message}`);
          setSyncStatus('error');
          // Remove the invalid item so it does not block subsequent balls
          const remaining = queueRef.current.slice(1);
          saveQueue(remaining);
          // Continue processing any remaining valid balls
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
      resolveWaiters({ ok: false, error: lastErrMessage || 'Still syncing pending balls. Please wait and try again.' });
      retryTimerRef.current = setTimeout(() => {
        processQueue();
      }, 3000);
    }
  };

  /**
   * Waits until all queued balls have finished syncing to the server.
   * Useful before transitioning innings (POST /continue) or finishing match (POST /finish).
   */
  const flushQueue = () => {
    if (queueRef.current.length === 0 && !isProcessingRef.current) {
      return Promise.resolve({ ok: true });
    }
    return new Promise((resolve) => {
      waitersRef.current.push(resolve);
      processQueue();
    });
  };

  // Listen to browser coming online to resume queue sync
  useEffect(() => {
    const handleOnline = () => {
      processQueue();
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [matchId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Process any pending balls from previous session upon load
  useEffect(() => {
    if (queueRef.current.length > 0 && view) {
      // Re-apply any stored balls optimistically to current view
      const optimisticView = applyQueueToView(view, queueRef.current);
      setData(optimisticView);
      processQueue();
    }
  }, [view?.match?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // User submits a ball
  const sendBall = (candidate) => {
    const newQueue = [...queueRef.current, { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, candidate }];
    saveQueue(newQueue);

    // Optimistically calculate and render new score immediately!
    const optimisticView = applyQueueToView(serverViewRef.current || view, newQueue);
    setData(optimisticView);

    // Kick off queue processing in background
    processQueue();
    return true;
  };

  // User clicks undo — optimistic instantaneous rollback!
  const undoBall = async () => {
    if (queueRef.current.length > 0) {
      // Cancel the most recently queued ball locally
      const remaining = queueRef.current.slice(0, -1);
      saveQueue(remaining);
      const optimisticView = applyQueueToView(serverViewRef.current || view, remaining);
      setData(optimisticView);
      return { ok: true };
    }

    // Queue is empty: optimistically pop the last ball from current view state immediately!
    const prevView = serverViewRef.current || view;
    const optimisticView = applyUndoToView(prevView);
    if (optimisticView && optimisticView !== prevView) {
      // INSTANT UI UPDATE (<1ms)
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
        setData(res);
      }
      setSyncStatus('synced');
      if (setActError) setActError('');
      return { ok: true, data: res };
    } catch (err) {
      console.error('Server undo error:', err);
      // Rollback to previous view if delete failed on server
      if (prevView) {
        setData(prevView);
        serverViewRef.current = prevView;
      }
      setSyncStatus('error');
      if (setActError) setActError(`Undo failed: ${err.message}`);
      return { ok: false, error: err.message };
    }
  };

  return {
    queue,
    syncStatus,
    sendBall,
    undoBall,
    flushQueue,
  };
}
