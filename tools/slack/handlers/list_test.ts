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
import { handler, type Member } from "./list.ts";

const fixtures = new URL("../fixtures/list/", import.meta.url);

/** The facts the manifest declares; the harness keeps exactly these. */
const FACTS = ["is_private", "is_ext_shared", "is_shared", "is_general"];

/** The listing contract the harness reads: `members` of `{id, name, facts}`. */
function assertListing(out: { count: number; members: Member[] }) {
  assert(Array.isArray(out.members), "a top-level members array");
  assertEquals(out.count, out.members.length);
  for (const m of out.members) {
    assertMatch(m.id, SLACK_ID);
    assertEquals(typeof m.name, "string");
    const facts: Record<string, unknown> = { ...m.facts };
    assertEquals(Object.keys(facts).sort(), [...FACTS].sort());
    for (const f of FACTS) {
      assertEquals(typeof facts[f], "boolean");
    }
    assertEquals(typeof m.topic, "string");
    assertEquals(typeof m.purpose, "string");
  }
}

Deno.test("slack_channels: basic case", async () => {
  const ctx = await context(fixtures, "basic");
  const out = JSON.parse(await handler({}, ctx));
  assertListing(out);
  assert(out.count >= 1, "the bot is in no channel; invite it to one first");
  const names = out.members.map((c: Member) => c.name);
  assertEquals(names, [...names].sort((a, b) => a.localeCompare(b)));
});

Deno.test("slack_channels: a bot in more channels than one page", async () => {
  const ctx = await context(fixtures, "paged", { handwritten: true });
  const out = JSON.parse(await handler({}, ctx));
  assertListing(out);
  assertEquals(out.count, 4);
  assert(out.members.some((c: Member) => c.facts.is_private));
  assertEquals(
    out.members.map((c: Member) => c.name),
    ["engineering", "incidents", "ops-private", "support"],
  );
});

Deno.test("slack_channels: a token without the scope", async () => {
  const ctx = await context(fixtures, "missing_scope", { handwritten: true });
  await assertRejects(() => handler({}, ctx), Error, "missing_scope");
});
