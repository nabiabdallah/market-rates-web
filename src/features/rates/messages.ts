import { ApiError } from '../../api/client';

/** What to show for a failure: the problem's title only, never the whole document. */
export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong';
}
