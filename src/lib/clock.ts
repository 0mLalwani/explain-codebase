/*
  The server's clock, read once per request. Server components pass it to the
  client so the first paint and hydration agree about when "five minutes ago"
  falls; after that the client keeps its own clock from an interval.

  It lives here rather than at the call site because reading the time inside a
  component's render is exactly what the render-purity rule forbids, and a
  server component reading the request's time is not the case that rule is
  about.
*/
export function serverNow(): number {
  return Date.now();
}
