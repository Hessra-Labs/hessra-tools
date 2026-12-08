// weather -- handler test. Replays fixtures/<case>.json offline; with
// RECORD=1 it calls the real upstream once and writes the fixture.
//
//   record:  RECORD=1 deno test --allow-env --allow-read=. --allow-write=fixtures --allow-net=api.open-meteo.com handler_test.ts
//   replay:  deno test --allow-env --allow-read=. handler_test.ts
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.

import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0";
import type { ToolContext } from "jsr:@hessra/tool@^0.4.0";
import { handler } from "./handler.ts";

const fixtures = new URL("./fixtures/", import.meta.url);
const recording = Deno.env.get("RECORD") === "1";

interface Exchange {
  request: { method: string; url: string };
  response: { status: number; headers: Record<string, string>; body: string };
}

function stripQuery(url: string): string {
  const u = new URL(url);
  return `${u.origin}${u.pathname}`;
}

async function loadFixture(name: string): Promise<Exchange[]> {
  const text = await Deno.readTextFile(new URL(`${name}.json`, fixtures));
  return JSON.parse(text) as Exchange[];
}

// Pages of one method share one URL (the query string is stripped), so replay
// consumes matching exchanges in recorded order instead of returning the first
// every time.
function replayFetch(exchanges: Exchange[]): typeof fetch {
  const pending = [...exchanges];
  return (input, init) => {
    const method = init?.method ?? "GET";
    const url = stripQuery(
      String(input instanceof Request ? input.url : input),
    );
    const at = pending.findIndex((e) =>
      e.request.method === method && e.request.url === url
    );
    const hit = at === -1 ? undefined : pending.splice(at, 1)[0];
    if (!hit) {
      throw new Error(`no recorded response for ${method} ${url}`);
    }
    return Promise.resolve(
      new Response(hit.response.body, {
        status: hit.response.status,
        headers: hit.response.headers,
      }),
    );
  };
}

function recordFetch(name: string, exchanges: Exchange[]): typeof fetch {
  return async (input, init) => {
    const res = await globalThis.fetch(input, init);
    const body = await res.text();
    const headers: Record<string, string> = {};
    const type = res.headers.get("content-type");
    if (type) headers["content-type"] = type;
    exchanges.push({
      request: {
        method: init?.method ?? "GET",
        url: stripQuery(String(input instanceof Request ? input.url : input)),
      },
      response: { status: res.status, headers, body },
    });
    await Deno.mkdir(fixtures, { recursive: true });
    await Deno.writeTextFile(
      new URL(`${name}.json`, fixtures),
      JSON.stringify(exchanges, null, 2) + "\n",
    );
    return new Response(body, { status: res.status, headers });
  };
}

/** A context for one named case: real fetch when recording, replay otherwise. */
async function context(name: string): Promise<ToolContext> {
  const exchanges: Exchange[] = recording ? [] : await loadFixture(name);
  return {
    token: "",
    // When replaying, an unset secret gets a placeholder so the handler's
    // "is not set" check passes; the recorded response never needed it.
    env: (n) => Deno.env.get(n) ?? (recording ? undefined : "fixture"),
    fetch: recording ? recordFetch(name, exchanges) : replayFetch(exchanges),
  };
}

/** A context whose upstream answers every request with `body`, for the cases no recording covers. */
function answering(body: unknown): ToolContext {
  return {
    token: "",
    env: () => undefined,
    fetch: () =>
      Promise.resolve(
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
  };
}

Deno.test("weather: basic case", async () => {
  const ctx = await context("basic");
  const out = JSON.parse(
    await handler({ latitude: 52.52, longitude: 13.41 }, ctx),
  );
  assert(
    typeof out.current.temperature_c === "number",
    "no current temperature",
  );
  assertEquals(out.daily.length, 3, "default is three forecast days");
  assert(out.daily[0].date, "daily rows carry a date");
});

Deno.test("weather: out-of-range coordinates are refused before any request", async () => {
  const ctx = await context("basic");
  await assertRejects(
    () => handler({ latitude: 95, longitude: 0 }, ctx),
    Error,
    "latitude",
  );
});

Deno.test("weather: a response without the expected fields is refused", async () => {
  await assertRejects(
    () => handler({ latitude: 52.52, longitude: 13.41 }, answering({})),
    Error,
    "unexpected response",
  );
  // Daily columns of different lengths would build rows with holes.
  const uneven = {
    latitude: 52.52,
    longitude: 13.41,
    timezone: "Europe/Berlin",
    current: {
      time: "2026-10-21T12:00",
      temperature_2m: 11.3,
      weather_code: 3,
      wind_speed_10m: 9.4,
    },
    daily: {
      time: ["2026-10-21", "2026-10-22"],
      temperature_2m_max: [13.1],
      temperature_2m_min: [7.2, 6.9],
      precipitation_sum: [0, 0],
      weather_code: [3, 3],
    },
  };
  await assertRejects(
    () => handler({ latitude: 52.52, longitude: 13.41 }, answering(uneven)),
    Error,
    "unexpected response",
  );
});
