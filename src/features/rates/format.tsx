const KINDS: Record<string, string> = {
  CRYPTO: 'Crypto',
  METAL: 'Metal',
  FX: 'FX',
  EQUITY: 'Equity',
  INDEX: 'Index',
};

const asOfFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** A label for the service's kind; a kind the service added later is shown as sent. */
export function kindLabel(kind: string): string {
  return Object.hasOwn(KINDS, kind) ? (KINDS[kind] ?? kind) : kind;
}

/** The rate string exactly as sent: no number conversion, no rounding. */
export function RateValue({ rate, quoteCurrency }: { rate: string | null; quoteCurrency: string }) {
  return <span>{rate === null ? 'Not available' : `${rate} ${quoteCurrency}`}</span>;
}

export function AsOf({ asOf }: { asOf: string | null }) {
  if (asOf === null) return <span>Unknown</span>;
  return <time dateTime={asOf}>{asOfFormat.format(new Date(asOf))}</time>;
}

export function StaleMarker() {
  return (
    <span className="ml-2 rounded border border-amber-700 px-1 text-xs font-medium text-amber-900">
      Stale <span className="sr-only">The rate may be old</span>
    </span>
  );
}
