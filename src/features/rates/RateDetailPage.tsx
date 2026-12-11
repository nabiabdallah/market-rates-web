import { useEffect } from 'react';
import { Link, useParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { AsOf, kindLabel, RateValue, StaleMarker } from './format';
import { TryAgain } from './TryAgain';
import { useFocusAfterRecovery } from './useFocusAfterRecovery';
import { useRate } from './useRate';

function BackLink() {
  return (
    <Link to="/" className="underline">
      Back to all rates
    </Link>
  );
}

/** The detail of one asset. It fetches its own data and does not refresh. */
export function RateDetailPage() {
  const { id = '' } = useParams();
  const { state, pending, retry } = useRate(id);
  const heading = useFocusAfterRecovery(
    state.kind === 'error' || state.kind === 'unavailable',
    state.kind === 'ready',
  );

  // On arrival the heading takes focus once the answer is in (the link that was activated is gone).
  const settled = state.kind !== 'loading';
  useEffect(() => {
    if (settled) heading.current?.focus();
  }, [id, settled, heading]);

  return (
    <section className="flex flex-col gap-4">
      <PageTitle ref={heading}>{state.kind === 'ready' ? state.rate.name : 'Rate'}</PageTitle>
      {state.kind === 'loading' && <p role="status">Loading rate…</p>}
      {state.kind === 'notFound' && (
        <>
          <p role="status">Rate not found</p>
          <BackLink />
        </>
      )}
      {(state.kind === 'unavailable' || state.kind === 'error') && (
        <>
          <p role="alert">{state.kind === 'unavailable' ? 'Rate unavailable right now' : state.message}</p>
          <div>
            <TryAgain pending={pending} onRetry={retry} />
          </div>
          <BackLink />
        </>
      )}
      {state.kind === 'ready' && (
        <>
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2">
            <dt className="font-medium">Kind</dt>
            <dd>{kindLabel(state.rate.kind)}</dd>
            <dt className="font-medium">Rate</dt>
            <dd>
              <RateValue rate={state.rate.rate} quoteCurrency={state.rate.quoteCurrency} />
            </dd>
            <dt className="font-medium">As of</dt>
            <dd>
              <AsOf asOf={state.rate.asOf} />
              {state.rate.stale && <StaleMarker />}
            </dd>
          </dl>
          <BackLink />
        </>
      )}
    </section>
  );
}
