/** "Try again". aria-disabled (not disabled) while the request runs, so the button keeps focus. */
export function TryAgain({ pending, onRetry }: { pending: boolean; onRetry: () => void }) {
  return (
    <button
      type="button"
      aria-disabled={pending}
      onClick={() => {
        if (!pending) onRetry();
      }}
      className="rounded bg-slate-900 px-3 py-1 text-white aria-disabled:opacity-60"
    >
      Try again
    </button>
  );
}
