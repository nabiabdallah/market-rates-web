import { ApiError, apiGet } from './client';

/** One asset and its last known rate. `rate` is a decimal string, kept as sent: never parse it to a number. */
export interface Rate {
  id: string;
  name: string;
  kind: string;
  rate: string | null;
  quoteCurrency: string;
  asOf: string | null;
  stale: boolean;
}

const unexpected = () => new ApiError(200, 'The service sent an unexpected answer');

function isRate(value: unknown): value is Rate {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === 'string' &&
    typeof v.name === 'string' &&
    typeof v.kind === 'string' &&
    (v.rate === null || typeof v.rate === 'string') &&
    typeof v.quoteCurrency === 'string' &&
    (v.asOf === null || (typeof v.asOf === 'string' && !Number.isNaN(Date.parse(v.asOf)))) &&
    typeof v.stale === 'boolean'
  );
}

export async function getRates(signal?: AbortSignal): Promise<Rate[]> {
  const body = await apiGet<unknown>('/v1/rates', signal);
  const rates = typeof body === 'object' && body !== null ? (body as { rates?: unknown }).rates : undefined;
  if (!Array.isArray(rates) || !rates.every(isRate)) throw unexpected();
  return rates;
}

export async function getRate(id: string, signal?: AbortSignal): Promise<Rate> {
  // encodeURIComponent leaves "." and ".." alone, and they would climb out of /v1/rates.
  if (id === '.' || id === '..') throw new ApiError(404, 'Not Found');
  const body = await apiGet<unknown>(`/v1/rates/${encodeURIComponent(id)}`, signal);
  if (!isRate(body)) throw unexpected();
  return body;
}
