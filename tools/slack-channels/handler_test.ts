// slack_channels -- handler test. Replays fixtures/<case>.json offline; with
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
import type { ToolContext } from "jsr:@hessra/tool@^0.3.0";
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

// Pages of users.conversations share one URL (the cursor is a query
// parameter, which the fixture strips), so replay consumes matching
// exchanges in recorded order instead of returning the first every time.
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

Deno.test("slack_channels: basic case", async () => {
  const ctx = await context("basic");
  const out = JSON.parse(await handler({}, ctx));
  assertEquals(out.count, 2);
  assertEquals(out.channels.map((c: { name: string }) => c.name), [
    "engineering",
    "support",
  ]);
  assertEquals(out.channels[0].id, "C0123ABCDE");
  assertEquals(out.channels[0].private, false);
  assertEquals(out.channels[0].topic, "Builds, deploys, incidents");
});

Deno.test("slack_channels: a bot in more channels than one page", async () => {
  const ctx = await context("paged");
  const out = JSON.parse(await handler({}, ctx));
  assertEquals(out.count, 4);
  assert(out.channels.some((c: { private: boolean }) => c.private));
  assertEquals(
    out.channels.map((c: { name: string }) => c.name),
    ["engineering", "incidents", "ops-private", "support"],
  );
});

Deno.test("slack_channels: a token without the scope", async () => {
  const ctx = await context("missing_scope");
  await assertRejects(() => handler({}, ctx), Error, "missing_scope");
});
