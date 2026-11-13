// slack_channels -- handler test for the `list` operation. Replays
// ../fixtures/list/<case>.json offline; with RECORD=1 it calls the real
// upstream once and writes the fixture. `paged` and `missing_scope` are
// hand-written (no small workspace produces them) and are left alone by
// RECORD=1.
//
//   record:  RECORD=1 SLACK_BOT_TOKEN=xoxb-... SLACK_RECORD_CHANNEL=C... SLACK_RECORD_OTHER_CHANNEL=C... just record slack list
//   replay:  just test slack
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.

import {
  assert,
  assertEquals,
  assertMatch,
  assertRejects,
} from "jsr:@std/assert@^1.0.0";
import { context, SLACK_ID } from "./replay_test.ts";
import { handler } from "./list.ts";

const fixtures = new URL("../fixtures/list/", import.meta.url);

Deno.test("slack_channels: basic case", async () => {
  const ctx = await context(fixtures, "basic");
  const out = JSON.parse(await handler({}, ctx));
  assertEquals(out.count, out.channels.length);
  assert(out.count >= 1, "the bot is in no channel; invite it to one first");
  const names = out.channels.map((c: { name: string }) => c.name);
  assertEquals(names, [...names].sort((a, b) => a.localeCompare(b)));
  for (const c of out.channels) {
    assertMatch(c.id, SLACK_ID);
    assertEquals(typeof c.name, "string");
    assertEquals(typeof c.private, "boolean");
    assertEquals(typeof c.topic, "string");
    assertEquals(typeof c.purpose, "string");
  }
});

Deno.test("slack_channels: a bot in more channels than one page", async () => {
  const ctx = await context(fixtures, "paged", { handwritten: true });
  const out = JSON.parse(await handler({}, ctx));
  assertEquals(out.count, 4);
  assert(out.channels.some((c: { private: boolean }) => c.private));
  assertEquals(
    out.channels.map((c: { name: string }) => c.name),
    ["engineering", "incidents", "ops-private", "support"],
  );
});

Deno.test("slack_channels: a token without the scope", async () => {
  const ctx = await context(fixtures, "missing_scope", { handwritten: true });
  await assertRejects(() => handler({}, ctx), Error, "missing_scope");
});
