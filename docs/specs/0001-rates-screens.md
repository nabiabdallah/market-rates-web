# Spec: Rates screen and rate detail

- Status: Draft
- Owner: repository owner (issue #1)
- Related ADRs: none

## Problem

People who follow market rates need to see the last known rate of every asset in one place, and to open one asset
to read its details. The market-rates service already exposes this data read-only; there is no screen for it yet.

## Scope

**In:**

- A Rates screen (`/`) listing every asset, refreshed every 30 seconds.
- A Rate detail screen (`/rates/:id`) for one asset, with a link back to the list.
- Both screens replace the skeleton home page at `/`; one feature folder `src/features/rates/` holds both.

**Out (explicitly not doing):**

- Login, roles, personal data, anything stored in the browser (`localStorage`, cookies, `sessionStorage`).
- Sorting, filtering, searching or paging the table.
- Charts, history, conversion between currencies, editing any data.
- Auto-refresh of the detail screen (assumes Q4).
- Links from the table rows to the detail screen are in; any other navigation is not.

## Screens

### Rates (`/`)

Title (h1): "Rates". A table with columns: Name, Kind, Rate, As of. Each name links to `/rates/:id`.

- **Rate cell:** the `rate` string exactly as sent, followed by a space and `quoteCurrency` (e.g. `1.08450 USD`).
  No parsing to a number, no rounding, no reformatting. If `rate` is `null`: "Not available".
- **As of cell:** `asOf` in the reader's local time zone, with date and time (`Intl.DateTimeFormat`, reader's
  locale, `dateStyle: medium`, `timeStyle: short`), in a `<time datetime="…">` element. If `null`: "Unknown".
- **Stale:** when `stale` is true the row shows a visible text marker "Stale" next to the as-of time (not colour
  alone), with an accessible description that the rate may be old.
- **Loading:** "Loading rates…" (status role) until the first answer.
- **Empty:** `rates` is an empty list: "No assets yet." and no table.
- **Error (first load fails):** the problem `title` (or "The service could not be reached" for a network
  failure) and a "Try again" button that repeats the request.
- **Filled:** the table. Many rows scroll with the page; long names wrap.
- **Refresh:** every 30 seconds the list is requested again without reloading the page or showing the loading
  state; rows are replaced when the answer arrives. If a refresh fails, the last rows stay and a notice
  "These rates may be out of date. The last refresh failed." shows above the table; the next successful refresh
  removes it. Refreshing stops when the person leaves the screen.

### Rate detail (`/rates/:id`)

Title (h1): the asset's name. A "Back to all rates" link to `/`. A definition list with the same fields: Kind, Rate
(with quote currency), As of, and the Stale marker, formatted as above.

- **Loading:** "Loading rate…".
- **Not found:** the API answers 404: "Rate not found" with the back link. (Not an error banner; a missing asset
  is a normal outcome.)
- **Unavailable:** the API answers 503: "Rate unavailable right now" with a "Try again" button and the back link.
- **Error (other):** the problem `title` or the network message, "Try again", and the back link.
- **Filled:** the details. There is no empty state: the call returns one object or an error.
- The `:id` is URL-encoded when it is placed in the API path.

## Contract

Against the market-rates service, same origin under `/api`. No OpenAPI document is linked in this repository (see
Q6); the shapes below come from the issue.

- `GET /api/v1/rates` → 200 `{"rates": [Rate]}`. Errors: any non-2xx is a problem document; show its `title`.
- `GET /api/v1/rates/{id}` → 200 `Rate`; 404 unknown id; 503 rate unavailable; other non-2xx → problem `title`.
- `Rate`: `id` string, `name` string, `kind` string, `rate` decimal **string** or `null`, `quoteCurrency` string,
  `asOf` ISO-8601 instant string or `null`, `stale` boolean.
- Problem documents are `application/problem+json` (RFC 9457); only `title` is shown, never the body.
- Calls go through `src/api/` (`apiGet`); no other code calls `fetch`.

## Authorization

No login; everyone who can reach the site sees both screens. There are no actions. 401/403 are not expected; if
received they are shown as the generic error with the problem `title`. 404 on detail is the not-found state.

## Acceptance criteria

1. Given the service is slow, when `/` opens, then "Loading rates…" is shown until the list arrives.
2. Given a list with assets, when `/` loads, then a table shows one row per asset with name, kind, rate with quote
   currency, and as-of time.
3. Given `rate` is `"0.1000000000000000001"`, when shown, then the text is exactly that string followed by the
   quote currency (no rounding, no number conversion).
4. Given `rate` is `null`, when shown, then the cell reads "Not available"; given `asOf` is `null`, then "Unknown".
5. Given `asOf` is `2026-01-05T13:45:00Z`, when shown, then the time appears in the reader's local zone with the
   date, and the `<time>` element keeps the ISO value.
6. Given an asset has `stale: true`, when listed, then its row shows the text "Stale"; a row with `stale: false`
   does not.
7. Given the list is empty, when `/` loads, then "No assets yet." shows and no table.
8. Given the list call returns a problem document with title "Service down", when `/` loads, then "Service down"
   shows with a "Try again" button, and no other part of the document is shown.
9. Given the network fails, when `/` loads, then "The service could not be reached" shows with "Try again";
   when "Try again" is pressed and the call succeeds, then the table shows.
10. Given the table is shown, when 30 seconds pass, then the list is requested again and updated rows replace the
    old ones without a loading state or a page reload.
11. Given the table is shown, when a refresh fails, then the previous rows stay and "These rates may be out of
    date. The last refresh failed." shows; when the next refresh succeeds, then the notice disappears.
12. Given a request is in flight or a timer is pending, when the person leaves `/`, then the request is aborted
    and no further refresh is made.
13. Given the table, when a person activates an asset name (mouse or Enter), then `/rates/:id` opens.
14. Given `/rates/eur-usd` and the service returns the asset, when it loads, then the name is the h1 and kind,
    rate with quote currency, as-of time and stale marker are shown with the same formatting as the list.
15. Given the detail is shown, when "Back to all rates" is activated, then `/` opens.
16. Given the service answers 404, when the detail loads, then "Rate not found" and the back link show.
17. Given the service answers 503, when the detail loads, then "Rate unavailable right now" shows with
    "Try again"; when pressed and the call then succeeds, then the details show.
18. Given any other failure on the detail, when it loads, then the problem `title` (or the network message), "Try
    again" and the back link show.
19. Given an id containing `/` or `?`, when the detail loads, then the API path has it URL-encoded.
20. Given the screens run, then nothing is written to `localStorage`, `sessionStorage` or cookies.
21. Given each state of each screen (loading, empty, error, filled; detail also not-found and unavailable), then an
    axe check reports no violations.

## Accessibility

- Table has a caption or accessible name ("Rates"), `th scope="col"` headers; the asset name is a real link.
- "Loading…" is a status region; the refresh-failed notice is `role="status"` (polite) so it is announced without
  moving focus. Refreshes that succeed are not announced.
- After "Try again" on an error, focus stays on the control that was pressed or moves to the result heading; on
  navigation to the detail, focus moves to the h1.
- The stale marker is text, not colour only; contrast meets WCAG 2.2 AA. Everything is keyboard operable in
  document order. An axe check runs per state.

## Failure modes

- Problem document: only `title` shown; fallback text `Request failed (<status>)` from `src/api/client.ts`.
- Network failure: "The service could not be reached".
- Slow answer: loading state on first load; during refresh the old rows stay.
- Overlapping refresh: a new request is not started while the previous one is pending.
- Double submit: "Try again" is disabled while its request is in flight.
- Navigating away mid-request: aborted via `AbortSignal`; no state update after unmount.
- Session expiry: not applicable, no login.
- Malformed 200 body (e.g. `rates` missing): treated as the generic error, not a crash.

## Rollout

Needs the market-rates service with `GET /api/v1/rates` and `GET /api/v1/rates/{id}`, already deployed per the
issue. The ingress routes `/api` to it on the same origin, so no change to the Content-Security-Policy. If the
service is unreachable the screens show their error states.

## Non-functional

- Bundle: stay within `scripts/check-bundle.mjs`; no new dependency (use `fetch` via `apiGet`, `Intl`, React Router).
- Caching: none in the browser beyond HTTP defaults; data is read fresh on every refresh.
- No personal data; nothing in URLs except the asset id; nothing in browser storage.
- The refresh cost is one `GET` per open tab every 30 s.
- Modern evergreen browsers; table remains usable at narrow widths (horizontal scroll rather than clipping).

## Open questions

- Q1. In what order are the rows shown? Recommended: the order the service sends (no sorting in the UI, as the
  service owns it).
- Q2. What does the detail screen show for the "kind" and "name" if the list is already known? Recommended: always
  fetch the detail; don't share state between screens (keeps features simple and data fresh).
- Q3. Should a stale rate be visually de-emphasised as well as marked? Recommended: no, only the text marker.
- Q4. Should the detail screen also refresh every 30 s? Recommended: no (the issue asks only for the list).
- Q5. What are the possible `kind` values, and should they be shown raw or as friendly labels? Recommended: show
  the raw value as sent.
- Q6. Is there an OpenAPI document or service version to link for the contract? Recommended: add the link to this
  spec when it exists; the shapes above come from the issue.
