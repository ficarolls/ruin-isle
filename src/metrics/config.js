// Where the players' numbers go: the author's PostHog project for the game, apart from the course site's.
const live = {
  key: 'phc_r2r6xjs6ramy6E6XWbDA8YwbY8SdTKEbf5LEXfPXVeZv',      // public by design: it can only send. Empty turns all of it off.
  host: 'https://eu.i.posthog.com',
  ui: 'https://eu.posthog.com',
  sites: ['ficarolls.github.io']                                // only the game at these addresses reports
};

// tools/metrics.py puts a receiver of its own here; on a real address nothing can.
const local = ['localhost', '127.0.0.1'].includes(globalThis.location?.hostname);
export const config = { ...live, ...(local ? globalThis.__metricsConfig : null) };
