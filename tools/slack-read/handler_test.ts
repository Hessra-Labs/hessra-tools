// slack_read -- handler test. Replays fixtures/<case>.json offline; with
// RECORD=1 it calls the real upstream once and writes the fixture.
//
//   record:  RECORD=1 SLACK_BOT_TOKEN=xoxb-... SLACK_RECORD_CHANNEL=C... SLACK_RECORD_OTHER_CHANNEL=C... just record slack-read
//   replay:  just test slack-read
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.
//
// The assertions are on shape, not on particular messages, so a recording
// from any workspace with a few messages in the channel passes them.
//
// fixtures/*.json are hand-written in the shape Slack documents (no xoxb
// token was at hand when the tool was built); delete this paragraph once
// `just record` has replaced them.

import {
  assert,
  assertEquals,
  assertMatch,
  assertRejects,
} from "jsr:@std/assert@^1.0.0";
import type { ToolContext } from "jsr:@hessra/tool@^0.3.0";
import { handler } from "./handler.ts";

const fixtures = new URL("./fixtures/", import.meta.url);
const recording = Deno.env.get("RECORD") === "1";

// Placeholder ids. A fixture never names the workspace it was recorded in:
// recordFetch rewrites the live ids to these before the file is written, and
// replay calls the handler with them.
const CHANNEL = "C0123ABCDE"; // a channel the bot has been invited to
const OTHER = "C0999ZZZZZ"; // a public channel the bot is not a member of

function recordEnv(name: string, what: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`RECORD=1 needs ${name}: ${what}`);
  return v;
}

/** The ids the handler is called with: live when recording, placeholders otherwise. */
const ids = recording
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

interface Exchange {
  request: { method: string; url: string };
  response: { status: number; headers: Record<string, string>; body: string };
}

function stripQuery(url: string): string {
  const u = new URL(url);
  return `${u.origin}${u.pathname}`;
}

/**
 * Rewrites Slack ids so the fixture names nobody: the two known channels to
 * their placeholders, every other channel, user or team id to a numbered one,
 * stable within a recording. Ids are an upper-case letter and 8 to 10
 * upper-case alphanumerics with at least one digit; a word in message text
 * that looks like one is rewritten too, harmlessly. Read the fixture before
 * committing it anyway: the message text is whatever was in the channel.
 */
function scrubber(): (body: string) => string {
  const seen = new Map<string, string>([
    [ids.channel, CHANNEL],
    [ids.other, OTHER],
  ]);
  return (body) =>
    body.replace(/\b[CGUT][A-Z0-9]{8,10}\b/g, (id) => {
      if (!/\d/.test(id)) return id;
      let out = seen.get(id);
      if (!out) {
        out = `${id[0]}0${String(seen.size - 1).padStart(8, "0")}`;
        seen.set(id, out);
      }
      return out;
    });
}

async function loadFixture(name: string): Promise<Exchange[]> {
  const text = await Deno.readTextFile(new URL(`${name}.json`, fixtures));
  return JSON.parse(text) as Exchange[];
}

// Pages of one method share one URL (the cursor is a query parameter, which
// the fixture strips), so replay consumes matching exchanges in recorded order
// instead of returning the first every time.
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
  const scrub = scrubber();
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
    await Deno.mkdir(fixtures, { recursive: true });
    await Deno.writeTextFile(
      new URL(`${name}.json`, fixtures),
      JSON.stringify(exchanges, null, 2) + "\n",
    );
    return new Response(body, { status: res.status, headers });
  };
}

/**
 * A context for one named case: real fetch when recording, replay otherwise.
 * A hand-written case replays even under RECORD=1: no small workspace can
 * produce its response, and recording it would overwrite it with the wrong
 * one.
 */
async function context(
  name: string,
  opts: { handwritten?: boolean } = {},
): Promise<ToolContext> {
  const live = recording && !opts.handwritten;
  const exchanges: Exchange[] = live ? [] : await loadFixture(name);
  return {
    token: "",
    // When replaying, an unset secret gets a placeholder so the handler's
    // "is not set" check passes; the recorded response never needed it.
    env: (n) => Deno.env.get(n) ?? (live ? undefined : "fixture"),
    fetch: live ? recordFetch(name, exchanges) : replayFetch(exchanges),
  };
}

Deno.test("slack_read: basic case", async () => {
  const ctx = await context("basic");
  const out = JSON.parse(await handler({ channel: ids.channel }, ctx));
  assertEquals(out.channel, ids.channel);
  assertEquals(out.count, out.messages.length);
  assert(out.count >= 1, "the channel had no messages; record one with a few");
  for (const m of out.messages) {
    assertEquals(typeof m.text, "string");
    assertMatch(m.time, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    assert(m.user !== null || m.bot_id !== null, "a message names its author");
    assertEquals(typeof m.replies, "number");
  }
  assertEquals(typeof out.has_more, "boolean");
});

Deno.test("slack_read: not a member of the channel", async () => {
  const ctx = await context("not_in_channel");
  await assertRejects(
    () => handler({ channel: ids.other }, ctx),
    Error,
    "not_in_channel",
  );
});

Deno.test("slack_read: a channel that is not an id is refused before any request", async () => {
  const ctx = await context("basic");
  await assertRejects(
    () => handler({ channel: "#engineering" }, ctx),
    Error,
    "channel id",
  );
  await assertRejects(
    () => handler({ channel: CHANNEL, limit: Number.NaN }, ctx),
    Error,
    "limit",
  );
});
