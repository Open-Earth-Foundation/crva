/** Set by this app's proxy on a 401 that means "sign in again", not a refusal from the CRVA API. */
export const SIGN_IN_HEADER = "x-crva-sign-in";

/** Sends the browser to sign in, then back to the current page. */
export function goToSignIn(): void {
  const here = `${window.location.pathname}${window.location.search}`;
  // A full page load: /auth/login is a route handler that redirects to the identity service.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/auth/login?returnTo=${encodeURIComponent(here)}`);
}
