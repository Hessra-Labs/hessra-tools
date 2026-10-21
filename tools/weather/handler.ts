// weather -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// Open-Meteo forecast for one point. No geocoding: that is a second host,
// and the manifest pins exactly one. The model supplies coordinates.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** Decimal degrees, -90 to 90 */
  latitude: number;
  /** Decimal degrees, -180 to 180 */
  longitude: number;
  /** Forecast days, 1 to 7 (default 3) */
  days?: number;
}

const UPSTREAM = "api.open-meteo.com";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";

interface Forecast {
  latitude: number;
  longitude: number;
  timezone: string;
  current: {
    time: string;
    temperature_2m: number;
    weather_code: number;
    wind_speed_10m: number;
  };
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    weather_code: number[];
  };
}

function finiteIn(
  value: unknown,
  min: number,
  max: number,
  what: string,
): number {
  if (
    typeof value !== "number" || !Number.isFinite(value) || value < min ||
    value > max
  ) {
    throw new Error(`${what} must be a number between ${min} and ${max}`);
  }
  return value;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  const latitude = finiteIn(args.latitude, -90, 90, "latitude");
  const longitude = finiteIn(args.longitude, -180, 180, "longitude");
  const days = args.days === undefined
    ? 3
    : Math.min(7, Math.max(1, Math.trunc(finiteIn(args.days, 1, 7, "days"))));

  const url = new URL(`https://${UPSTREAM}/v1/forecast`);
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set("current", "temperature_2m,weather_code,wind_speed_10m");
  url.searchParams.set(
    "daily",
    "temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code",
  );
  url.searchParams.set("forecast_days", String(days));
  url.searchParams.set("timezone", "auto");

  const data = await fetchJson<Forecast>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });

  const daily = data.daily.time.map((date, i) => ({
    date,
    temperature_max_c: data.daily.temperature_2m_max[i],
    temperature_min_c: data.daily.temperature_2m_min[i],
    precipitation_mm: data.daily.precipitation_sum[i],
    weather_code: data.daily.weather_code[i],
  }));

  return JSON.stringify(
    {
      latitude: data.latitude,
      longitude: data.longitude,
      timezone: data.timezone,
      current: {
        time: data.current.time,
        temperature_c: data.current.temperature_2m,
        weather_code: data.current.weather_code,
        wind_speed_kmh: data.current.wind_speed_10m,
      },
      daily,
    },
    null,
    2,
  );
}
