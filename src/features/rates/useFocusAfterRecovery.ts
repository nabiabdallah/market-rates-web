import { useEffect, useRef } from 'react';

/** Moves focus to the heading when a screen goes from a failure to its result (the button that was pressed is gone). */
export function useFocusAfterRecovery(failed: boolean, ready: boolean) {
  const heading = useRef<HTMLHeadingElement>(null);
  const hadFailure = useRef(false);
  useEffect(() => {
    if (failed) hadFailure.current = true;
    else if (ready && hadFailure.current) {
      hadFailure.current = false;
      heading.current?.focus();
    }
  }, [failed, ready]);
  return heading;
}
