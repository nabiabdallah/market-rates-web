import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { axe } from 'vitest-axe';

import { ApiError } from '../../api/client';
import { getRates, type Rate } from '../../api/rates';
import { RatesPage } from './RatesPage';

vi.mock('../../api/rates');

const getRatesMock = vi.mocked(getRates);

const EURUSD: Rate = {
  id: 'eur-usd',
  name: 'Euro / US dollar',
  kind: 'FX',
  rate: '1.08450',
  quoteCurrency: 'USD',
  asOf: '2026-01-05T13:45:00Z',
  stale: false,
};
const BTC: Rate = {
  id: 'btc',
  name: 'Bitcoin',
  kind: 'CRYPTO',
  rate: '0.1000000000000000001',
  quoteCurrency: 'EUR',
  asOf: null,
  stale: true,
};
const GOLD: Rate = { ...EURUSD, id: 'a/b?c', name: 'Gold', kind: 'METAL', rate: null, stale: false };

const NOTICE = 'These rates may be out of date. The last refresh failed.';

function localTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<RatesPage />} />
        <Route path="/rates/:id" element={<p>detail page</p>} />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function dataRows() {
  return screen.getAllByRole('row').slice(1);
}

beforeEach(() => {
  getRatesMock.mockReset();
});

describe('RatesPage', () => {
  it('AC1: shows "Loading rates…" as a status until the list arrives', async () => {
    const pending = deferred<Rate[]>();
    getRatesMock.mockReturnValue(pending.promise);
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Rates' })).toBeInTheDocument();
    expect(screen.getByText('Loading rates…').closest('[role="status"]')).not.toBeNull();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await act(async () => {
      pending.resolve([EURUSD]);
      await pending.promise;
    });
    expect(screen.queryByText('Loading rates…')).not.toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Rates' })).toBeInTheDocument();
  });

  it('AC2: shows one row per asset in the order sent, with name, kind label, rate and as-of time', async () => {
    getRatesMock.mockResolvedValue([BTC, EURUSD, GOLD]);
    renderPage();
    await screen.findByRole('table', { name: 'Rates' });
    const headers = screen.getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual(['Name', 'Kind', 'Rate', 'As of']);
    headers.forEach((h) => {
      expect(h).toHaveAttribute('scope', 'col');
    });
    const rows = dataRows();
    expect(rows).toHaveLength(3);
    expect(within(rows[0] as HTMLElement).getByRole('link', { name: 'Bitcoin' })).toBeInTheDocument();
    expect(
      within(rows[1] as HTMLElement).getByRole('link', { name: 'Euro / US dollar' }),
    ).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByRole('link', { name: 'Gold' })).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('Crypto')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('FX')).toBeInTheDocument();
    expect(within(rows[2] as HTMLElement).getByText('Metal')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText('1.08450 USD')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText(localTime(EURUSD.asOf ?? ''))).toBeInTheDocument();
  });

  it('shows an unknown kind as sent', async () => {
    getRatesMock.mockResolvedValue([{ ...EURUSD, kind: 'COMMODITY' }]);
    renderPage();
    expect(await screen.findByText('COMMODITY')).toBeInTheDocument();
  });

  it('AC3: shows the rate string exactly as sent followed by the quote currency', async () => {
    getRatesMock.mockResolvedValue([BTC]);
    renderPage();
    expect(await screen.findByText('0.1000000000000000001 EUR')).toBeInTheDocument();
  });

  it('AC4: shows "Not available" for a null rate and "Unknown" for a null asOf', async () => {
    getRatesMock.mockResolvedValue([{ ...EURUSD, rate: null, asOf: null }]);
    renderPage();
    expect(await screen.findByText('Not available')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('AC5: shows asOf in local time and keeps the ISO value in <time>', async () => {
    getRatesMock.mockResolvedValue([{ ...EURUSD, asOf: '2026-01-05T13:45:00Z' }]);
    renderPage();
    const time = await screen.findByText(localTime('2026-01-05T13:45:00Z'));
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-01-05T13:45:00Z');
  });

  it('AC6: marks a stale row with the text "Stale" and not a fresh one', async () => {
    getRatesMock.mockResolvedValue([BTC, EURUSD]);
    renderPage();
    await screen.findByRole('table');
    const rows = dataRows();
    expect(within(rows[0] as HTMLElement).getByText('Stale')).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).queryByText('Stale')).not.toBeInTheDocument();
  });

  it('AC7: shows "No assets yet." and no table for an empty list', async () => {
    getRatesMock.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('No assets yet.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Rates' })).toBeInTheDocument();
  });

  it('AC8: shows only the problem title with a "Try again" button when the list fails', async () => {
    getRatesMock.mockRejectedValue(new ApiError(500, 'Service down', 'err-123'));
    renderPage();
    expect(await screen.findByText('Service down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/err-123/)).not.toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('AC9: shows the network message, and the table after "Try again" succeeds, moving focus to the heading', async () => {
    getRatesMock.mockRejectedValueOnce(new ApiError(0, 'The service could not be reached'));
    getRatesMock.mockResolvedValueOnce([EURUSD]);
    renderPage();
    expect(await screen.findByText('The service could not be reached')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Rates' })).toBeInTheDocument();
    expect(screen.queryByText('The service could not be reached')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Rates' })).toHaveFocus();
  });

  it('AC9: ignores a second press of "Try again" while the request is in flight', async () => {
    const retry = deferred<Rate[]>();
    getRatesMock.mockRejectedValueOnce(new ApiError(500, 'Service down'));
    getRatesMock.mockReturnValueOnce(retry.promise);
    renderPage();
    const button = await screen.findByRole('button', { name: 'Try again' });
    await userEvent.click(button);
    expect(getRatesMock).toHaveBeenCalledTimes(2);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(getRatesMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      retry.resolve([EURUSD]);
      await retry.promise;
    });
  });

  it('AC9: "Try again" can be pressed with the keyboard', async () => {
    getRatesMock.mockRejectedValueOnce(new ApiError(500, 'Service down'));
    getRatesMock.mockResolvedValueOnce([EURUSD]);
    renderPage();
    await screen.findByText('Service down');
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('AC13: opens /rates/:id, URL-encoded, when an asset name is activated with the mouse', async () => {
    getRatesMock.mockResolvedValue([GOLD]);
    renderPage();
    const link = await screen.findByRole('link', { name: 'Gold' });
    expect(link).toHaveAttribute('href', '/rates/a%2Fb%3Fc');
    await userEvent.click(link);
    expect(screen.getByTestId('location')).toHaveTextContent('/rates/a%2Fb%3Fc');
    expect(screen.getByText('detail page')).toBeInTheDocument();
  });

  it('AC13: opens /rates/:id when an asset name is activated with Enter', async () => {
    getRatesMock.mockResolvedValue([EURUSD]);
    renderPage();
    await screen.findByRole('table');
    await userEvent.tab();
    expect(screen.getByRole('link', { name: 'Euro / US dollar' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByTestId('location')).toHaveTextContent('/rates/eur-usd');
  });

  it('keeps the table inside a horizontally scrollable wrapper', async () => {
    getRatesMock.mockResolvedValue([EURUSD]);
    renderPage();
    const table = await screen.findByRole('table');
    expect(table.closest('.overflow-x-auto')).not.toBeNull();
  });

  describe('refresh and teardown (fake timers)', () => {
    async function flush(ms = 0) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(ms);
      });
    }

    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('AC10: requests the list again after 30 seconds and replaces the rows without a loading state', async () => {
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockResolvedValueOnce([{ ...EURUSD, rate: '1.09999' }, BTC]);
      renderPage();
      await flush();
      expect(getRatesMock).toHaveBeenCalledTimes(1);
      await flush(29_999);
      expect(getRatesMock).toHaveBeenCalledTimes(1);
      await flush(1);
      expect(getRatesMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByText('Loading rates…')).not.toBeInTheDocument();
      expect(screen.getByText('1.09999 USD')).toBeInTheDocument();
      expect(screen.queryByText('1.08450 USD')).not.toBeInTheDocument();
      expect(dataRows()).toHaveLength(2);
    });

    it('does not show the loading state while a refresh is pending, and keeps the old rows', async () => {
      const refresh = deferred<Rate[]>();
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockReturnValueOnce(refresh.promise);
      renderPage();
      await flush(30_000);
      expect(getRatesMock).toHaveBeenCalledTimes(2);
      expect(screen.queryByText('Loading rates…')).not.toBeInTheDocument();
      expect(screen.getByText('1.08450 USD')).toBeInTheDocument();
      await flush();
    });

    it('never starts a refresh while the previous one is pending', async () => {
      const refresh = deferred<Rate[]>();
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockReturnValueOnce(refresh.promise);
      getRatesMock.mockResolvedValue([EURUSD]);
      renderPage();
      await flush(30_000);
      await flush(120_000);
      expect(getRatesMock).toHaveBeenCalledTimes(2);
      await act(async () => {
        refresh.resolve([EURUSD]);
        await refresh.promise;
      });
      await flush(30_000);
      expect(getRatesMock).toHaveBeenCalledTimes(3);
    });

    it('keeps refreshing after an empty list', async () => {
      getRatesMock.mockResolvedValueOnce([]);
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      renderPage();
      await flush();
      expect(screen.getByText('No assets yet.')).toBeInTheDocument();
      await flush(30_000);
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('does not refresh by itself after the first load failed', async () => {
      getRatesMock.mockRejectedValue(new ApiError(500, 'Service down'));
      renderPage();
      await flush();
      await flush(120_000);
      expect(getRatesMock).toHaveBeenCalledTimes(1);
    });

    it('AC11: keeps the rows and shows the notice when a refresh fails, then removes it after a success', async () => {
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockRejectedValueOnce(new ApiError(500, 'Service down'));
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      renderPage();
      await flush();
      await flush(30_000);
      const notice = screen.getByText(NOTICE);
      const region = notice.closest('[role="status"]');
      expect(region).not.toBeNull();
      expect(screen.getByText('1.08450 USD')).toBeInTheDocument();
      expect(screen.queryByText('Service down')).not.toBeInTheDocument();
      await flush(30_000);
      expect(screen.queryByText(NOTICE)).not.toBeInTheDocument();
      expect(region).toBeInTheDocument();
      expect(region).toBeEmptyDOMElement();
    });

    it('AC11: the status container for the notice is mounted before any failure', async () => {
      getRatesMock.mockResolvedValue([EURUSD]);
      renderPage();
      await flush();
      expect(screen.getAllByRole('status').some((el) => el.textContent === '')).toBe(true);
    });

    it('AC12: aborts the in-flight request on leaving and makes no further call', async () => {
      const first = deferred<Rate[]>();
      getRatesMock.mockReturnValueOnce(first.promise);
      const { unmount } = renderPage();
      const signal = getRatesMock.mock.calls[0]?.[0];
      expect(signal).toBeInstanceOf(AbortSignal);
      expect(signal?.aborted).toBe(false);
      unmount();
      expect(signal?.aborted).toBe(true);
      await act(async () => {
        first.resolve([EURUSD]);
        await first.promise;
        await vi.advanceTimersByTimeAsync(120_000);
      });
      expect(getRatesMock).toHaveBeenCalledTimes(1);
    });

    it('AC12: aborts a pending refresh and stops the timer on leaving', async () => {
      const refresh = deferred<Rate[]>();
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockReturnValueOnce(refresh.promise);
      const { unmount } = renderPage();
      await flush(30_000);
      const signal = getRatesMock.mock.calls[1]?.[0];
      unmount();
      expect(signal?.aborted).toBe(true);
      await flush(120_000);
      expect(getRatesMock).toHaveBeenCalledTimes(2);
    });

    it('AC12: stops the timer when leaving while it is pending', async () => {
      getRatesMock.mockResolvedValue([EURUSD]);
      const { unmount } = renderPage();
      await flush();
      unmount();
      await flush(120_000);
      expect(getRatesMock).toHaveBeenCalledTimes(1);
    });

    it('does not set state from an aborted result', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const first = deferred<Rate[]>();
      getRatesMock.mockReturnValueOnce(first.promise);
      const { unmount } = renderPage();
      unmount();
      await act(async () => {
        first.reject(new DOMException('aborted', 'AbortError'));
        await first.promise.catch(() => undefined);
      });
      expect(errorSpy).not.toHaveBeenCalled();
      errorSpy.mockRestore();
    });

    it('AC21: has no accessibility violations when the refresh notice is shown', async () => {
      getRatesMock.mockResolvedValueOnce([EURUSD]);
      getRatesMock.mockRejectedValueOnce(new ApiError(500, 'Service down'));
      const { container } = renderPage();
      await flush();
      await flush(30_000);
      expect(screen.getByText(NOTICE)).toBeInTheDocument();
      vi.useRealTimers();
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  describe('accessibility', () => {
    it('AC21: has no violations while loading', async () => {
      getRatesMock.mockReturnValue(new Promise(() => undefined));
      const { container } = renderPage();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations when empty', async () => {
      getRatesMock.mockResolvedValue([]);
      const { container } = renderPage();
      await screen.findByText('No assets yet.');
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations on the error state', async () => {
      getRatesMock.mockRejectedValue(new ApiError(500, 'Service down'));
      const { container } = renderPage();
      await screen.findByText('Service down');
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations when filled, including stale rows and missing values', async () => {
      getRatesMock.mockResolvedValue([EURUSD, BTC, GOLD]);
      const { container } = renderPage();
      await screen.findByRole('table');
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  it('AC20: writes nothing to localStorage, sessionStorage or cookies', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const cookieSet = vi.spyOn(Document.prototype, 'cookie', 'set');
    getRatesMock.mockRejectedValueOnce(new ApiError(500, 'Service down'));
    getRatesMock.mockResolvedValueOnce([EURUSD]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    await screen.findByRole('table');
    expect(setItem).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    setItem.mockRestore();
    cookieSet.mockRestore();
  });
});
