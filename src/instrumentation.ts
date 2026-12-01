/**
 * Fanger uhåndterede server-fejl (Next.js onRequestError) og sender en admin-alarm
 * uden ekstern leverandør. Begrænset af alert-throttle.
 */
export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath?: string; routeType?: string }
) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const err = error instanceof Error ? error : new Error(String(error));
  const { shouldAlert } = await import('@/lib/alert-throttle');
  if (!shouldAlert(`${request.path}:${err.message}`)) return;
  const { reportError } = await import('@/lib/monitoring');
  reportError(err, {
    path: request.path,
    method: request.method,
    route: context.routePath ?? '',
    type: context.routeType ?? '',
  });
}
