import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { axe } from 'vitest-axe';

import { ApiError } from '../../api/client';
import { getRate, type Rate } from '../../api/rates';
import { RateDetailPage } from './RateDetailPage';

vi.mock('../../api/rates');

const getRateMock = vi.mocked(getRate);

const EURUSD: Rate = {
  id: 'eur-usd',
  name: 'Euro / US dollar',
  kind: 'FX',
  rate: '0.1000000000000000001',
  quoteCurrency: 'USD',
  asOf: '2026-01-05T13:45:00Z',
  stale: true,
};

function localTime(iso: string): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname}</p>;
}

function renderAt(path = '/rates/eur-usd') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Link to="/rates/other">go to other</Link>
      <Routes>
        <Route path="/" element={<p>list page</p>} />
        <Route path="/rates/:id" element={<RateDetailPage />} />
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

beforeEach(() => {
  getRateMock.mockReset();
});

describe('RateDetailPage', () => {
  it('shows "Loading rate…" as a status, without the back link, until the rate arrives', async () => {
    const pending = deferred<Rate>();
    getRateMock.mockReturnValue(pending.promise);
    renderAt();
    expect(screen.getByText('Loading rate…').closest('[role="status"]')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Rate' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Back to all rates' })).not.toBeInTheDocument();
    await act(async () => {
      pending.resolve(EURUSD);
      await pending.promise;
    });
    expect(screen.queryByText('Loading rate…')).not.toBeInTheDocument();
  });

  it('AC14: shows the name as h1 and kind, rate, as-of time and stale marker with the list formatting', async () => {
    getRateMock.mockResolvedValue(EURUSD);
    renderAt('/rates/eur-usd');
    expect(await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' })).toBeInTheDocument();
    expect(getRateMock).toHaveBeenCalledWith('eur-usd', expect.any(AbortSignal));
    const term = (name: string) => screen.getByText(name, { selector: 'dt' });
    const detail = (name: string) => term(name).nextElementSibling as HTMLElement;
    expect(within(detail('Kind')).getByText('FX')).toBeInTheDocument();
    expect(within(detail('Rate')).getByText('0.1000000000000000001 USD')).toBeInTheDocument();
    const time = within(detail('As of')).getByText(localTime('2026-01-05T13:45:00Z'));
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-01-05T13:45:00Z');
    expect(screen.getByText('Stale')).toBeInTheDocument();
  });

  it('AC14: shows "Not available" and "Unknown" for null values and no stale marker for a fresh rate', async () => {
    getRateMock.mockResolvedValue({ ...EURUSD, rate: null, asOf: null, stale: false });
    renderAt();
    expect(await screen.findByText('Not available')).toBeInTheDocument();
    expect(screen.getByText('Unknown')).toBeInTheDocument();
    expect(screen.queryByText('Stale')).not.toBeInTheDocument();
  });

  it('AC14: shows an unknown kind as sent', async () => {
    getRateMock.mockResolvedValue({ ...EURUSD, kind: 'COMMODITY' });
    renderAt();
    expect(await screen.findByText('COMMODITY')).toBeInTheDocument();
  });

  it('AC15: opens / when "Back to all rates" is activated', async () => {
    getRateMock.mockResolvedValue(EURUSD);
    renderAt();
    await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' });
    await userEvent.click(screen.getByRole('link', { name: 'Back to all rates' }));
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
    expect(screen.getByText('list page')).toBeInTheDocument();
  });

  it('AC16: shows "Rate not found" with the back link, and no error banner or retry, on 404', async () => {
    getRateMock.mockRejectedValue(new ApiError(404, 'Not Found'));
    renderAt();
    expect(await screen.findByText('Rate not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all rates' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.queryByText('Not Found')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Rate' })).toBeInTheDocument();
  });

  it('AC17: shows "Rate unavailable right now" with "Try again" and the back link on 503', async () => {
    getRateMock.mockRejectedValue(new ApiError(503, 'Upstream is down'));
    renderAt();
    expect(await screen.findByText('Rate unavailable right now')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all rates' })).toBeInTheDocument();
    expect(screen.queryByText('Upstream is down')).not.toBeInTheDocument();
  });

  it('AC17: shows the details, with focus on the h1, after "Try again" succeeds', async () => {
    getRateMock.mockRejectedValueOnce(new ApiError(503, 'Upstream is down'));
    getRateMock.mockResolvedValueOnce(EURUSD);
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' });
    expect(screen.getByText('0.1000000000000000001 USD')).toBeInTheDocument();
    expect(screen.queryByText('Rate unavailable right now')).not.toBeInTheDocument();
    expect(heading).toHaveFocus();
  });

  it('AC17: ignores a second press of "Try again" while the retry is in flight', async () => {
    const retry = deferred<Rate>();
    getRateMock.mockRejectedValueOnce(new ApiError(503, 'x'));
    getRateMock.mockReturnValueOnce(retry.promise);
    renderAt();
    const button = await screen.findByRole('button', { name: 'Try again' });
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(button);
    expect(getRateMock).toHaveBeenCalledTimes(2);
    await act(async () => {
      retry.resolve(EURUSD);
      await retry.promise;
    });
  });

  it('AC18: shows only the problem title, "Try again" and the back link for another failure', async () => {
    getRateMock.mockRejectedValue(new ApiError(500, 'Service down', 'err-9'));
    renderAt();
    expect(await screen.findByText('Service down')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all rates' })).toBeInTheDocument();
    expect(screen.queryByText(/err-9/)).not.toBeInTheDocument();
  });

  it('AC18: shows the network message with "Try again" and the back link', async () => {
    getRateMock.mockRejectedValue(new ApiError(0, 'The service could not be reached'));
    renderAt();
    expect(await screen.findByText('The service could not be reached')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all rates' })).toBeInTheDocument();
  });

  it('AC18: shows the generic message for a 401', async () => {
    getRateMock.mockRejectedValue(new ApiError(401, 'Unauthorized'));
    renderAt();
    expect(await screen.findByText('Unauthorized')).toBeInTheDocument();
  });

  it('AC19: asks the API for the id as it is in the URL, leaving the encoding to the API layer', async () => {
    getRateMock.mockResolvedValue({ ...EURUSD, id: 'a/b?c', name: 'Odd one' });
    renderAt('/rates/a%2Fb%3Fc');
    await screen.findByRole('heading', { level: 1, name: 'Odd one' });
    expect(getRateMock.mock.calls[0]?.[0]).toBe('a/b?c');
  });

  it('aborts the request and fetches again when the id changes', async () => {
    getRateMock.mockResolvedValue(EURUSD);
    renderAt('/rates/eur-usd');
    await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' });
    const firstSignal = getRateMock.mock.calls[0]?.[1];
    getRateMock.mockResolvedValue({ ...EURUSD, id: 'other', name: 'Other asset' });
    await userEvent.click(screen.getByRole('link', { name: 'go to other' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Other asset' })).toBeInTheDocument();
    expect(firstSignal?.aborted).toBe(true);
    expect(getRateMock.mock.calls[1]?.[0]).toBe('other');
    expect(getRateMock.mock.calls[1]?.[1]?.aborted).toBe(false);
  });

  it('does not show a late answer for the previous id', async () => {
    const slow = deferred<Rate>();
    getRateMock.mockReturnValueOnce(slow.promise);
    getRateMock.mockResolvedValueOnce({ ...EURUSD, id: 'other', name: 'Other asset' });
    renderAt('/rates/eur-usd');
    await userEvent.click(screen.getByRole('link', { name: 'go to other' }));
    await screen.findByRole('heading', { level: 1, name: 'Other asset' });
    await act(async () => {
      slow.resolve(EURUSD);
      await slow.promise;
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Other asset' })).toBeInTheDocument();
  });

  it('aborts the in-flight request when the person leaves', () => {
    getRateMock.mockReturnValue(new Promise(() => undefined));
    const { unmount } = renderAt();
    const signal = getRateMock.mock.calls[0]?.[1];
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it('starts a new request with a fresh signal when "Try again" is pressed', async () => {
    getRateMock.mockRejectedValueOnce(new ApiError(503, 'x'));
    getRateMock.mockReturnValueOnce(new Promise(() => undefined));
    renderAt();
    const firstSignal = getRateMock.mock.calls[0]?.[1];
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(getRateMock).toHaveBeenCalledTimes(2);
    expect(getRateMock.mock.calls[1]?.[1]?.aborted).toBe(false);
    expect(firstSignal).toBeDefined();
  });

  it('does not refresh by itself', async () => {
    vi.useFakeTimers();
    try {
      getRateMock.mockResolvedValue(EURUSD);
      renderAt();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(120_000);
      });
      expect(getRateMock).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('AC20: writes nothing to localStorage, sessionStorage or cookies', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const cookieSet = vi.spyOn(Document.prototype, 'cookie', 'set');
    getRateMock.mockResolvedValue(EURUSD);
    renderAt();
    await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' });
    expect(setItem).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    setItem.mockRestore();
    cookieSet.mockRestore();
  });

  describe('accessibility', () => {
    it('AC21: has no violations while loading', async () => {
      getRateMock.mockReturnValue(new Promise(() => undefined));
      const { container } = renderAt();
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations when filled', async () => {
      getRateMock.mockResolvedValue(EURUSD);
      const { container } = renderAt();
      await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' });
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations when not found', async () => {
      getRateMock.mockRejectedValue(new ApiError(404, 'Not Found'));
      const { container } = renderAt();
      await screen.findByText('Rate not found');
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations when unavailable', async () => {
      getRateMock.mockRejectedValue(new ApiError(503, 'x'));
      const { container } = renderAt();
      await screen.findByText('Rate unavailable right now');
      expect(await axe(container)).toHaveNoViolations();
    });

    it('AC21: has no violations on another error', async () => {
      getRateMock.mockRejectedValue(new ApiError(500, 'Service down'));
      const { container } = renderAt();
      await screen.findByText('Service down');
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});
