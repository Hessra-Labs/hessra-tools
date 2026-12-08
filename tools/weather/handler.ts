// weather: current conditions and a short daily forecast for one point, from
// Open-Meteo.
//
// Exposure: neutral. The response is numbers, codes and timestamps, with no
// text a person wrote, so using this tool marks the session with nothing and
// a sink (writing a file, posting a message) can still follow it.
//
// One host: there is no place-name input because geocoding is a second host,
// and a tool reaches exactly the one its manifest names. The model supplies
// coordinates.
//
// This is the one hand-written file in the package; manifest.toml and tool.ts
// are derived from SPEC.toml. Author contract (`hessra-agent tool lint`
// enforces it): web-standard APIs and the SDK only, no `Deno.*`, no `npm:`,
// and every request through `ctx.fetch` or `fetchJson` so the test can replay
// a recorded response.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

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

/** The fields of Open-Meteo's forecast response this tool reads. */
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

/** `args` come from the model: check each value before it reaches a URL. */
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isListOf(value: unknown, type: "string" | "number"): boolean {
  return Array.isArray(value) && value.every((v) => typeof v === type);
}

/**
 * The response is as untrusted as the arguments: confirm the shape this tool
 * reads before reading it, so a changed or broken upstream is one clear error
 * and never a half-built answer.
 */
function asForecast(data: unknown): Forecast {
  const bad = () => new Error("Open-Meteo returned an unexpected response");
  if (!isRecord(data) || !isRecord(data.current) || !isRecord(data.daily)) {
    throw bad();
  }
  const { current, daily } = data;
  const days = Array.isArray(daily.time) ? daily.time.length : -1;
  const sameLength = (v: unknown) => Array.isArray(v) && v.length === days;
  if (
    typeof data.latitude !== "number" || typeof data.longitude !== "number" ||
    typeof data.timezone !== "string" ||
    typeof current.time !== "string" ||
    typeof current.temperature_2m !== "number" ||
    typeof current.weather_code !== "number" ||
    typeof current.wind_speed_10m !== "number" ||
    !isListOf(daily.time, "string") ||
    !isListOf(daily.temperature_2m_max, "number") ||
    !isListOf(daily.temperature_2m_min, "number") ||
    !isListOf(daily.precipitation_sum, "number") ||
    !isListOf(daily.weather_code, "number") ||
    !sameLength(daily.temperature_2m_max) ||
    !sameLength(daily.temperature_2m_min) ||
    !sameLength(daily.precipitation_sum) || !sameLength(daily.weather_code)
  ) {
    throw bad();
  }
  return data as unknown as Forecast;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  const latitude = finiteIn(args.latitude, -90, 90, "latitude");
  const longitude = finiteIn(args.longitude, -180, 180, "longitude");
  const days = args.days === undefined
    ? 3
    : Math.trunc(finiteIn(args.days, 1, 7, "days"));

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

  const data = asForecast(
    await fetchJson<unknown>(ctx, url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    }),
  );

  // Name the units in the keys: the model reads this, not Open-Meteo's docs.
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
