import { render, screen } from '@testing-library/react';

import { AsOf, kindLabel, RateValue, StaleMarker } from './format';

describe('rates formatting', () => {
  it.each([
    ['CRYPTO', 'Crypto'],
    ['METAL', 'Metal'],
    ['FX', 'FX'],
    ['EQUITY', 'Equity'],
    ['INDEX', 'Index'],
  ])('AC2: shows the kind %s as "%s"', (kind, label) => {
    expect(kindLabel(kind)).toBe(label);
  });

  it('AC2: shows an unknown kind as sent', () => {
    expect(kindLabel('COMMODITY')).toBe('COMMODITY');
  });

  it('AC3: shows the rate string exactly as sent, then the quote currency', () => {
    render(<RateValue rate="0.1000000000000000001" quoteCurrency="USD" />);
    expect(screen.getByText('0.1000000000000000001 USD')).toBeInTheDocument();
  });

  it('AC4: shows "Not available" when the rate is null', () => {
    render(<RateValue rate={null} quoteCurrency="USD" />);
    expect(screen.getByText('Not available')).toBeInTheDocument();
  });

  it('AC5: shows asOf in local time with date and time, keeping the ISO value in <time>', () => {
    const expected = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date('2026-01-05T13:45:00Z'),
    );
    render(<AsOf asOf="2026-01-05T13:45:00Z" />);
    const time = screen.getByText(expected);
    expect(time.tagName).toBe('TIME');
    expect(time).toHaveAttribute('datetime', '2026-01-05T13:45:00Z');
  });

  it('AC4: shows "Unknown" when asOf is null', () => {
    render(<AsOf asOf={null} />);
    expect(screen.getByText('Unknown')).toBeInTheDocument();
  });

  it('AC6: the stale marker shows the text "Stale" and tells screen readers the rate may be old', () => {
    render(<StaleMarker />);
    expect(screen.getByText('Stale')).toBeVisible();
    expect(screen.getByText('The rate may be old')).toBeInTheDocument();
  });
});
