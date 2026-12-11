# 0001. Data fetching with feature hooks, abort and validation

- Status: Accepted
- Spec: docs/specs/0001-rates-screens.md

## Context

The rates screens are the first code to call the backend. The project has no data-fetching library, and the spec
forbids a new dependency. The screens must stop requesting when the person leaves, never show an answer for an
earlier request, and survive a malformed answer.

## Decision

- Each feature owns small hooks (`useRates`, `useRate`) built on `useState` and `useEffect`. No library.
- Every request gets an `AbortController`, aborted when the effect is cleaned up (leaving the screen, a new id,
  a retry). `apiGet` reports an aborted fetch as a network error, so the hooks check `signal.aborted` before
  setting any state and drop the result.
- Polling is a chain: the next `setTimeout` is set only after the previous request settles, so requests never overlap.
- `src/api/` validates response bodies (`isRate`) instead of casting them. A malformed 200 becomes
  `ApiError(200, 'The service sent an unexpected answer')`, distinct from a network failure (status 0).
- "Try again" uses `aria-disabled` and ignores clicks while a request runs, so the button keeps focus.

## Consequences

- No bundle cost and no dependency. Each new screen repeats a little hook code; revisit with a library if more
  screens need caching or shared state.
- Component tests mock `src/api/rates`; `fetch` is stubbed only in `src/api/*.test.ts`.
