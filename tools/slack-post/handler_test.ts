// slack_post -- handler test. Replays fixtures/<case>.json offline; with
// RECORD=1 it calls the real upstream once and writes the fixture.
//
//   record:  RECORD=1 SLACK_BOT_TOKEN=... deno test --allow-env --allow-read=. --allow-write=fixtures --allow-net=slack.com handler_test.ts
//   replay:  deno test --allow-env --allow-read=. handler_test.ts
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.
//
// The fixtures under fixtures/ were written by hand in the shape Slack's API
// documents (an xoxb token was not available when the tool was built); re-run
// the record command against a real workspace to replace them.

import { assert, assertEquals, assertRejects } from "jsr:@std/assert@^1.0.0";
import type { ToolContext } from "jsr:@hessra/tool@^0.2.0";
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

function replayFetch(exchanges: Exchange[]): typeof fetch {
  return (input, init) => {
    const method = init?.method ?? "GET";
    const url = stripQuery(
      String(input instanceof Request ? input.url : input),
    );
    const hit = exchanges.find((e) =>
      e.request.method === method && e.request.url === url
    );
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

Deno.test("slack_post: basic case", async () => {
  const ctx = await context("basic");
  const out = JSON.parse(
    await handler({
      channel: "C0123ABCDE",
      text: "Standup notes are in the doc.",
    }, ctx),
  );
  assertEquals(out.posted, true);
  assertEquals(out.channel, "C0123ABCDE");
  assertEquals(out.ts, "1762194400.000100");
});

Deno.test("slack_post: not a member of the channel", async () => {
  const ctx = await context("not_in_channel");
  await assertRejects(
    () => handler({ channel: "C0999ZZZZZ", text: "hello" }, ctx),
    Error,
    "invite the bot",
  );
});

Deno.test("slack_post: bad arguments are refused before any request", async () => {
  const ctx = await context("basic");
  await assertRejects(
    () => handler({ channel: "general", text: "x" }, ctx),
    Error,
    "channel id",
  );
  await assertRejects(
    () => handler({ channel: "C0123ABCDE", text: "   " }, ctx),
    Error,
    "non-empty",
  );
  await assertRejects(
    () => handler({ channel: "C0123ABCDE", text: "x".repeat(4001) }, ctx),
    Error,
    "limit is 4000",
  );
  await assertRejects(
    () =>
      handler(
        { channel: "C0123ABCDE", text: "x", thread_ts: "yesterday" },
        ctx,
      ),
    Error,
    "thread_ts",
  );
});
