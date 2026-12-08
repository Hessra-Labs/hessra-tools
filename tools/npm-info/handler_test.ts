// npm_info -- handler test. Replays fixtures/<case>.json offline; with
// RECORD=1 it calls the real upstream once and writes the fixture.
//
//   record:  RECORD=1 deno test --allow-env --allow-read=. --allow-write=fixtures --allow-net=registry.npmjs.org handler_test.ts
//   replay:  deno test --allow-env --allow-read=. handler_test.ts
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.
//
// fixtures/basic.json is a recording with one hand edit: maintainer email
// addresses are replaced with maintainer@example.com. Do the same after
// re-recording.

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

Deno.test("npm_info: basic case", async () => {
  const ctx = await context("basic");
  const out = JSON.parse(await handler({ name: "@hessra/hessra-sdk" }, ctx));
  assertEquals(out.name, "@hessra/hessra-sdk");
  assert(out.version.length > 0, "no version");
  assertEquals(out.dist_tags.latest, out.version);
});

Deno.test("npm_info: missing", async () => {
  const ctx = await context("missing");
  await assertRejects(
    () => handler({ name: "@hessra/does-not-exist-zz" }, ctx),
    Error,
    "404",
  );
});

Deno.test("npm_info: a response that is not a package document is refused", async () => {
  await assertRejects(
    () => handler({ name: "lodash" }, answering({ versions: {} })),
    Error,
    "unexpected response",
  );
});

Deno.test("npm_info: a version that is not published is named", async () => {
  const doc = {
    name: "lodash",
    "dist-tags": { latest: "1.0.0" },
    versions: {},
  };
  await assertRejects(
    () => handler({ name: "lodash", version: "9.9.9" }, answering(doc)),
    Error,
    "version 9.9.9 is not published",
  );
  // A key every object inherits is not a published version.
  await assertRejects(
    () => handler({ name: "lodash", version: "constructor" }, answering(doc)),
    Error,
    "is not published",
  );
});

Deno.test("npm_info: a name that is not a package name is refused before any request", async () => {
  await assertRejects(
    () => handler({ name: "../etc/passwd" }, answering({})),
    Error,
    "npm package name",
  );
});
