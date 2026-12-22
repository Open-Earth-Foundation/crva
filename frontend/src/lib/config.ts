import "server-only";

/** Where the CRVA API lives: the local mock today, the real services later (CC-1381). */
export function crvaApiUrl(): string {
  return process.env.CRVA_API_URL ?? "http://localhost:8082";
}

/** Sample-data buttons for demos. Off unless an environment turns them on. */
export function demoEnabled(): boolean {
  return process.env.CRVA_DEMO === "true";
}

/** The city the root page opens until the app has a city picker. */
export function devCityId(): string | undefined {
  return process.env.CRVA_DEV_CITY_ID || undefined;
}
