// slack_post -- handler test for the `post` operation. Replays
// ../fixtures/post/<case>.json offline; with RECORD=1 it posts one message to
// the recording channel and writes the fixture.
//
//   record:  RECORD=1 SLACK_BOT_TOKEN=xoxb-... SLACK_RECORD_CHANNEL=C... SLACK_RECORD_OTHER_CHANNEL=C... just record slack post
//   replay:  just test slack
//
// Verification is the SDK's job and is tested there; this exercises the
// handler only. Not shipped: *_test.ts and fixtures/ stay out of the pack.

import {
  assertEquals,
  assertMatch,
  assertRejects,
} from "jsr:@std/assert@^1.0.0";
import { CHANNEL, context, ids } from "./replay_test.ts";
import { handler } from "./post.ts";

const fixtures = new URL("../fixtures/post/", import.meta.url);

const RECORDED_TEXT =
  "Recorded by the hessra-tools slack_post handler test; safe to delete.";

Deno.test("slack_post: basic case", async () => {
  const ctx = await context(fixtures, "basic");
  const out = JSON.parse(
    await handler({ channel: ids.channel, text: RECORDED_TEXT }, ctx),
  );
  assertEquals(out.posted, true);
  assertEquals(out.channel, ids.channel);
  assertMatch(out.ts, /^\d{10}\.\d{6}$/);
});

Deno.test("slack_post: not a member of the channel", async () => {
  const ctx = await context(fixtures, "not_in_channel");
  await assertRejects(
    () => handler({ channel: ids.other, text: "hello" }, ctx),
    Error,
    "invite the bot",
  );
});

Deno.test("slack_post: bad arguments are refused before any request", async () => {
  const ctx = await context(fixtures, "basic");
  await assertRejects(
    () => handler({ channel: "general", text: "x" }, ctx),
    Error,
    "channel id",
  );
  await assertRejects(
    () => handler({ channel: CHANNEL, text: "   " }, ctx),
    Error,
    "non-empty",
  );
  await assertRejects(
    () => handler({ channel: CHANNEL, text: "x".repeat(4001) }, ctx),
    Error,
    "limit is 4000",
  );
  await assertRejects(
    () => handler({ channel: CHANNEL, text: "x", thread_ts: "yesterday" }, ctx),
    Error,
    "thread_ts",
  );
});
