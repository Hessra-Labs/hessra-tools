// slack_post -- the `post` handler of slack. Hand-written; `tool new --force`
// keeps it.
//
// A sink over the class `slack:channel`. The roster decides which channels
// this agent may post to (by class) and what exposure blocks a post; both
// were checked before this runs. Here: Slack's own membership rule and the
// message itself.

import type { ToolContext } from "jsr:@hessra/tool@^0.4.0";
import { MAX_TEXT, requireChannel, slackCall, TS } from "./lib.ts";

export interface Args {
  /** Channel id, like C0123ABCDE (not the #name); the agent's roster classes which ids are allowed */
  channel: string;
  /** The message, in Slack mrkdwn; up to 4000 characters */
  text: string;
  /** The ts of a message in the channel to reply under, for a thread reply */
  thread_ts?: string;
}

interface Posted {
  ok: boolean;
  error?: string;
  channel?: string;
  ts?: string;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  const channel = requireChannel(args.channel);
  if (typeof args.text !== "string" || args.text.trim().length === 0) {
    throw new Error("text must be a non-empty string");
  }
  if (args.text.length > MAX_TEXT) {
    throw new Error(
      `text is ${args.text.length} characters; the limit is ${MAX_TEXT}`,
    );
  }
  if (
    args.thread_ts !== undefined &&
    (typeof args.thread_ts !== "string" || !TS.test(args.thread_ts))
  ) {
    throw new Error(
      "thread_ts must be a Slack message ts like 1700000000.123456",
    );
  }
  const body: Record<string, string> = { channel, text: args.text };
  if (args.thread_ts) body.thread_ts = args.thread_ts;
  const data = await slackCall<Posted>(ctx, "chat.postMessage", {
    body,
    about: channel,
  });
  return JSON.stringify(
    {
      posted: true,
      channel: typeof data.channel === "string" ? data.channel : channel,
      ts: typeof data.ts === "string" ? data.ts : null,
    },
    null,
    2,
  );
}
