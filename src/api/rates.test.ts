import { ApiError } from './client';
import { getRate, getRates } from './rates';

function respond(status: number, body?: unknown, contentType = 'application/json'): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

const eurUsd = {
  id: 'eur-usd',
  name: 'Euro / US dollar',
  kind: 'FX',
  rate: '1.08450',
  quoteCurrency: 'USD',
  asOf: '2026-01-05T13:45:00Z',
  stale: false,
};

describe('rates api', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
  });

  it('gets the list from /api/v1/rates and returns the rates in the order sent', async () => {
    const second = { ...eurUsd, id: 'btc', name: 'Bitcoin', kind: 'CRYPTO' };
    fetchMock.mockResolvedValue(respond(200, { rates: [second, eurUsd] }));
    const rates = await getRates();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/rates');
    expect(rates.map((r) => r.id)).toEqual(['btc', 'eur-usd']);
  });

  it('AC3: keeps a decimal rate as the exact string sent', async () => {
    fetchMock.mockResolvedValue(respond(200, { rates: [{ ...eurUsd, rate: '0.1000000000000000001' }] }));
    const [rate] = await getRates();
    expect(rate?.rate).toBe('0.1000000000000000001');
  });

  it('accepts null rate and null asOf', async () => {
    fetchMock.mockResolvedValue(respond(200, { rates: [{ ...eurUsd, rate: null, asOf: null }] }));
    const [rate] = await getRates();
    expect(rate?.rate).toBeNull();
    expect(rate?.asOf).toBeNull();
  });

  it('passes the abort signal on', async () => {
    fetchMock.mockResolvedValue(respond(200, { rates: [] }));
    const controller = new AbortController();
    await getRates(controller.signal);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });

  it('AC19: URL-encodes the id in the detail path', async () => {
    fetchMock.mockResolvedValue(respond(200, eurUsd));
    await getRate('a/b?c');
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/rates/a%2Fb%3Fc');
  });

  it('gets one rate', async () => {
    fetchMock.mockResolvedValue(respond(200, eurUsd));
    await expect(getRate('eur-usd')).resolves.toEqual(eurUsd);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/rates/eur-usd');
  });

  it('passes the abort signal on for the detail', async () => {
    fetchMock.mockResolvedValue(respond(200, eurUsd));
    const controller = new AbortController();
    await getRate('eur-usd', controller.signal);
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toBe(controller.signal);
  });

  it.each(['.', '..'])('answers 404 for the id "%s" without calling the API', async (id) => {
    await expect(getRate(id)).rejects.toMatchObject({ name: 'ApiError', status: 404 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('passes a 404 problem through as an ApiError', async () => {
    fetchMock.mockResolvedValue(respond(404, { title: 'Not here' }, 'application/problem+json'));
    await expect(getRate('nope')).rejects.toMatchObject({ status: 404, message: 'Not here' });
  });

  it('passes a 503 problem through as an ApiError with its title', async () => {
    fetchMock.mockResolvedValue(respond(503, { title: 'Down' }, 'application/problem+json'));
    const error: unknown = await getRates().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 503, message: 'Down' });
  });

  it('reports a network failure as an ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));
    await expect(getRates()).rejects.toMatchObject({
      status: 0,
      message: 'The service could not be reached',
    });
  });

  describe('malformed 200 bodies', () => {
    const unexpected = { status: 200, message: 'The service sent an unexpected answer' };

    it.each([
      ['rates missing', {}],
      ['rates not an array', { rates: 'x' }],
      ['body is null', null],
      ['an entry without a name', { rates: [{ ...eurUsd, name: undefined }] }],
      ['rate is a number', { rates: [{ ...eurUsd, rate: 1.0845 }] }],
      ['stale is a string', { rates: [{ ...eurUsd, stale: 'no' }] }],
      ['asOf is not a date', { rates: [{ ...eurUsd, asOf: 'yesterday' }] }],
      ['asOf is a number', { rates: [{ ...eurUsd, asOf: 5 }] }],
    ])('rejects the list when %s', async (_name, body) => {
      fetchMock.mockResolvedValue(respond(200, body));
      await expect(getRates()).rejects.toMatchObject(unexpected);
    });

    it.each([
      ['an array', []],
      ['quoteCurrency missing', { ...eurUsd, quoteCurrency: undefined }],
      ['kind is a number', { ...eurUsd, kind: 3 }],
      ['asOf is not a date', { ...eurUsd, asOf: 'soon' }],
    ])('rejects the detail when it is %s', async (_name, body) => {
      fetchMock.mockResolvedValue(respond(200, body));
      await expect(getRate('eur-usd')).rejects.toMatchObject(unexpected);
    });
  });
});
