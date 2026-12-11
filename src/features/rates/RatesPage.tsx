import { Link } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AsOf, kindLabel, RateValue, StaleMarker } from './format';
import { TryAgain } from './TryAgain';
import { useFocusAfterRecovery } from './useFocusAfterRecovery';
import { useRates } from './useRates';

/** The Rates screen: every asset and its last known rate, refreshed every 30 seconds. */
export function RatesPage() {
  const { state, pending, retry } = useRates();
  const heading = useFocusAfterRecovery(state.kind === 'error', state.kind === 'ready');

  return (
    <section className="flex flex-col gap-4">
      <PageTitle ref={heading}>Rates</PageTitle>
      {state.kind === 'loading' && <p role="status">Loading rates…</p>}
      {state.kind === 'error' && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert">{state.message}</p>
          <TryAgain pending={pending} onRetry={retry} />
        </div>
      )}
      {state.kind === 'ready' && (
        <>
          <div role="status" className="text-amber-900">
            {state.refreshFailed ? 'These rates may be out of date. The last refresh failed.' : null}
          </div>
          {state.rates.length === 0 ? (
            <p role="status">No assets yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <caption className="sr-only">Rates</caption>
                <thead>
                  <tr className="border-b border-slate-300">
                    <th scope="col" className="p-2">
                      Name
                    </th>
                    <th scope="col" className="p-2">
                      Kind
                    </th>
                    <th scope="col" className="p-2">
                      Rate
                    </th>
                    <th scope="col" className="p-2">
                      As of
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {state.rates.map((rate) => (
                    <tr key={rate.id} className="border-b border-slate-200">
                      <td className="p-2 break-words">
                        <Link to={`/rates/${encodeURIComponent(rate.id)}`} className="underline">
                          {rate.name}
                        </Link>
                      </td>
                      <td className="p-2">{kindLabel(rate.kind)}</td>
                      <td className="p-2">
                        <RateValue rate={rate.rate} quoteCurrency={rate.quoteCurrency} />
                      </td>
                      <td className="p-2">
                        <AsOf asOf={rate.asOf} />
                        {rate.stale && <StaleMarker />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
