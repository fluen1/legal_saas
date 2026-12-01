/**
 * Begrænser fejl-alarmer pr. serverinstans: samme besked højst én gang pr. 10 min,
 * og højst 10 alarmer pr. 10 min i alt, så en fejlstorm ikke fylder indbakken.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 10;

const recent = new Map<string, number>();
let windowStart = Date.now();
let sentInWindow = 0;

export function shouldAlert(message: string, now: number = Date.now()): boolean {
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    sentInWindow = 0;
    recent.clear();
  }
  if (sentInWindow >= MAX_PER_WINDOW) return false;
  if (recent.has(message)) return false;
  recent.set(message, now);
  sentInWindow++;
  return true;
}

/** Kun til tests. */
export function resetAlertThrottle(now: number = Date.now()): void {
  recent.clear();
  windowStart = now;
  sentInWindow = 0;
}
