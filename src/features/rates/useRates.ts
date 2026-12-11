import { useCallback, useEffect, useState } from 'react';

import { getRates, type Rate } from '../../api/rates';
import { messageOf } from './messages';

const REFRESH_MS = 30_000;

export type RatesState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; rates: Rate[]; refreshFailed: boolean };

/**
 * Loads the list, then asks again 30 s after each answer (so requests never overlap). Everything is aborted when
 * the screen is left; an aborted request never sets state.
 */
export function useRates(): { state: RatesState; pending: boolean; retry: () => void } {
  const [state, setState] = useState<RatesState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(first: boolean) {
      try {
        const rates = await getRates(signal);
        if (signal.aborted) return;
        setState({ kind: 'ready', rates, refreshFailed: false });
      } catch (error) {
        if (signal.aborted) return;
        if (first) {
          setState({ kind: 'error', message: messageOf(error) });
          setPending(false);
          return;
        }
        setState((previous) => (previous.kind === 'ready' ? { ...previous, refreshFailed: true } : previous));
      }
      setPending(false);
      timer = setTimeout(() => {
        void load(false);
      }, REFRESH_MS);
    }

    void load(true);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setPending(true);
    setAttempt((n) => n + 1);
  }, []);

  return { state, pending, retry };
}
