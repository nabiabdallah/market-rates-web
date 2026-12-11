import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { axe } from 'vitest-axe';

import { getRate, getRates, type Rate } from '../api/rates';
import { App } from './App';

vi.mock('../api/rates');

const EURUSD: Rate = {
  id: 'eur-usd',
  name: 'Euro / US dollar',
  kind: 'FX',
  rate: '1.08450',
  quoteCurrency: 'USD',
  asOf: '2026-01-05T13:45:00Z',
  stale: false,
};

beforeEach(() => {
  vi.mocked(getRates).mockReset().mockResolvedValue([EURUSD]);
  vi.mocked(getRate).mockReset().mockResolvedValue(EURUSD);
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('App', () => {
  it('shows the Rates screen at /', async () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1, name: 'Rates' })).toBeInTheDocument();
    expect(await screen.findByRole('table', { name: 'Rates' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Welcome' })).not.toBeInTheDocument();
  });

  it('shows the rate detail at /rates/:id', async () => {
    renderAt('/rates/eur-usd');
    expect(await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' })).toBeInTheDocument();
    expect(vi.mocked(getRate).mock.calls[0]?.[0]).toBe('eur-usd');
  });

  it('opens the detail from the list and comes back', async () => {
    renderAt('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Euro / US dollar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Back to all rates' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Rates' })).toBeInTheDocument();
  });

  it('moves focus to the heading when the detail opens', async () => {
    renderAt('/');
    await userEvent.click(await screen.findByRole('link', { name: 'Euro / US dollar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Euro / US dollar' })).toHaveFocus();
  });

  it('shows "not found" for an unknown address, with a way back', async () => {
    renderAt('/no-such-page');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Go to the start page' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Rates' })).toBeInTheDocument();
  });

  it('has no accessibility violations in the shell', async () => {
    const { container } = renderAt('/no-such-page');
    expect(await axe(container)).toHaveNoViolations();
  });
});
