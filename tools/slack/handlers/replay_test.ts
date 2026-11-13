// slack -- the record/replay harness every handler test of this
// package shares, with the Slack id scrubber. Hand-written after derivation; `tool new --force` keeps it.
// Named *_test.ts so it stays out of the pack and the lint; it holds no tests
// of its own.
//
// A fixture is the list of exchanges one case made, in order. Replay consumes
// matching exchanges in recorded order (pages of one method share one URL
// once the query string is stripped), so a handler that pages replays
// faithfully. Recording calls the real upstream and writes the fixture after
// each exchange.

import type { ToolContext } from "jsr:@hessra/tool@^0.4.0";

export const recording = Deno.env.get("RECORD") === "1";

// Placeholder ids. A fixture never names the workspace it was recorded in:
// recordFetch rewrites the live ids to these before the file is written, and
// replay calls the handlers with them.
export const CHANNEL = "C0123ABCDE"; // a channel the bot has been invited to
export const OTHER = "C0999ZZZZZ"; // a public channel the bot is not a member of
export const SLACK_ID = /^[CG][A-Z0-9]{8,10}$/;

function recordEnv(name: string, what: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`RECORD=1 needs ${name}: ${what}`);
  return v;
}

/** The ids the handlers are called with: live when recording, placeholders otherwise. */
export const ids = recording
  ? {
    channel: recordEnv(
      "SLACK_RECORD_CHANNEL",
      "the id of a channel the bot has been invited to",
    ),
    other: recordEnv(
      "SLACK_RECORD_OTHER_CHANNEL",
      "the id of a public channel the bot is not in",
    ),
  }
  : { channel: CHANNEL, other: OTHER };

/**
 * Rewrites Slack ids so the fixture names nobody: the two known channels to
 * their placeholders, every other channel, user, team, bot or app id to a
 * numbered one, stable within a recording. Ids are an upper-case letter and 8
 * to 10 upper-case alphanumerics with at least one digit; a word in message
 * text that looks like one is rewritten too, harmlessly. Read the fixture
 * before committing it anyway: the message text is whatever was in the channel.
 */
export function scrubber(): (body: string) => string {
  const seen = new Map<string, string>([
    [ids.channel, CHANNEL],
    [ids.other, OTHER],
  ]);
  return (body) =>
    body.replace(/\b[ABCGUT][A-Z0-9]{8,10}\b/g, (id) => {
      if (!/\d/.test(id)) return id;
      let out = seen.get(id);
      if (!out) {
        out = `${id[0]}0${String(seen.size - 1).padStart(8, "0")}`;
        seen.set(id, out);
      }
      return out;
    });
}

export interface Exchange {
  request: { method: string; url: string };
  response: { status: number; headers: Record<string, string>; body: string };
}

export function stripQuery(url: string): string {
  const u = new URL(url);
  return `${u.origin}${u.pathname}`;
}

export async function loadFixture(dir: URL, name: string): Promise<Exchange[]> {
  const text = await Deno.readTextFile(new URL(`${name}.json`, dir));
  return JSON.parse(text) as Exchange[];
}

export function replayFetch(exchanges: Exchange[]): typeof fetch {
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

/**
 * The real fetch, writing the fixture after each exchange. `scrub` rewrites a
 * response body before it is stored (ids, names: a fixture names nobody).
 */
export function recordFetch(
  dir: URL,
  name: string,
  exchanges: Exchange[],
  scrub: (body: string) => string = (b) => b,
): typeof fetch {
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
      response: { status: res.status, headers, body: scrub(body) },
    });
    await Deno.mkdir(dir, { recursive: true });
    await Deno.writeTextFile(
      new URL(`${name}.json`, dir),
      JSON.stringify(exchanges, null, 2) + "\n",
    );
    return new Response(body, { status: res.status, headers });
  };
}

/**
 * A context for one named case under `dir`: real fetch when recording, replay
 * otherwise. A hand-written case replays even under RECORD=1: no upstream
 * call can produce its response, and recording would overwrite it.
 */
export async function context(
  dir: URL,
  name: string,
  opts: { handwritten?: boolean; scrub?: (body: string) => string } = {},
): Promise<ToolContext> {
  const live = recording && !opts.handwritten;
  const exchanges: Exchange[] = live ? [] : await loadFixture(dir, name);
  return {
    token: "",
    // When replaying, an unset secret gets a placeholder so the handler's
    // "is not set" check passes; the recorded response never needed it.
    env: (n) => Deno.env.get(n) ?? (live ? undefined : "fixture"),
    fetch: live
      ? recordFetch(dir, name, exchanges, opts.scrub ?? scrubber())
      : replayFetch(exchanges),
  };
}
