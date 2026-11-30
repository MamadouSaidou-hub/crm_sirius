/**
 * Where to send a user after signing in. The destination comes from the URL
 * (`?redirect=/payroll`), so it is untrusted: only a path inside this site is
 * accepted, otherwise the login page could be used to bounce users to a
 * look-alike site ("open redirect").
 */

const DEFAULT_DESTINATION = "/dashboard";

/**
 * Accepts "/something" (optionally with a query string) and nothing else:
 * no other site ("https://…", "//host", "/\host"), no scheme ("javascript:"),
 * no whitespace or backslashes, and never the login page itself.
 */
export function safeRedirect(
  target: string | null | undefined,
  fallback: string = DEFAULT_DESTINATION,
): string {
  if (!target) return fallback;
  if (!/^\/(?![/\\])[^\s\\]*$/.test(target)) return fallback;
  if (target === "/login" || /^\/login([/?#]|$)/.test(target)) return fallback;
  return target;
}
