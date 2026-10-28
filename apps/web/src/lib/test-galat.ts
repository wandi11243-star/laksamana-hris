import { ApiError } from '@laksamana/api';

// Shared coded-error factory for tests: builds a real ApiError so
// `pesanError(code, …)` renders the code-specific Indonesian message.
// Do not replace this with a code-less Error subclass — the empty code always
// falls through to the generic fallback and never exercises the mapping
// the test claims to cover.
export function galat(code: string, message = 'Galat uji', status = 422): ApiError {
  return new ApiError(status, { code, message });
}
