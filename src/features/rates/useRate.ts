import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '../../api/client';
import { getRate, type Rate } from '../../api/rates';
import { messageOf } from './messages';

export type RateState =
  | { kind: 'loading' }
  | { kind: 'ready'; rate: Rate }
  | { kind: 'notFound' }
  | { kind: 'unavailable' }
  | { kind: 'error'; message: string };

interface Result {
  id: string;
  attempt: number;
  state: RateState;
}

function stateOf(error: unknown): RateState {
  if (error instanceof ApiError && error.status === 404) return { kind: 'notFound' };
  if (error instanceof ApiError && error.status === 503) return { kind: 'unavailable' };
  return { kind: 'error', message: messageOf(error) };
}

/**
 * Loads one rate (once; the detail does not refresh). The request is aborted when the id changes, on retry and on
 * leaving; an aborted request never sets state. An answer for another id is never shown.
 */
export function useRate(id: string): { state: RateState; pending: boolean; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | undefined>();

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getRate(id, signal).then(
      (rate) => {
        if (!signal.aborted) setResult({ id, attempt, state: { kind: 'ready', rate } });
      },
      (error: unknown) => {
        if (!signal.aborted) setResult({ id, attempt, state: stateOf(error) });
      },
    );
    return () => {
      controller.abort();
    };
  }, [id, attempt]);

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  if (result?.id !== id) return { state: { kind: 'loading' }, pending: true, retry };
  // After "Try again" the old failure stays on screen (so the button keeps focus) until the new answer arrives.
  return { state: result.state, pending: result.attempt !== attempt, retry };
}
