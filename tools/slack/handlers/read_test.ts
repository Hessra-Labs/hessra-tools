// slack_read -- handler test for the `read` operation. Replays
// ../fixtures/read/<case>.json offline; with RECORD=1 it calls the real
// upstream once and writes the fixture.
//
//   record:  RECORD=1 SLACK_BOT_TOKEN=xoxb-... SLACK_RECORD_CHANNEL=C... SLACK_RECORD_OTHER_CHANNEL=C... just record slack read
//   replay:  just test slack
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.
//
// The assertions are on shape, not on particular messages, so a recording
// from any workspace with a few messages in the channel passes them.

import {
  assert,
  assertEquals,
  assertMatch,
  assertRejects,
} from "jsr:@std/assert@^1.0.0";
import { CHANNEL, context, ids } from "./replay_test.ts";
import { handler } from "./read.ts";

const fixtures = new URL("../fixtures/read/", import.meta.url);

Deno.test("slack_read: basic case", async () => {
  const ctx = await context(fixtures, "basic");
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
  const ctx = await context(fixtures, "not_in_channel");
  await assertRejects(
    () => handler({ channel: ids.other }, ctx),
    Error,
    "not_in_channel",
  );
});

Deno.test("slack_read: a channel that is not an id is refused before any request", async () => {
  const ctx = await context(fixtures, "basic");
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
