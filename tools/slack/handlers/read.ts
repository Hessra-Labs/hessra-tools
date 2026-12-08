// slack_read -- the `read` handler of slack. Hand-written; `tool new --force`
// keeps it.
//
// This operation serves members of the class `slack:channel`: the kernel has
// already selected the row for the channel's class, and the SDK verified the
// same member at the anchor, before this runs. What remains here is Slack's
// own view of membership: the bot must have been invited to the channel.

import type { ToolContext } from "jsr:@hessra/tool@^0.4.0";
import { requireChannel, slackCall } from "./lib.ts";

export interface Args {
  /** Channel id, like C0123ABCDE (not the #name); the agent's roster classes which ids are allowed */
  channel: string;
  /** How many messages, 1 to 100 (default 20) */
  limit?: number;
}

interface SlackMessage {
  type: string;
  subtype?: string;
  user?: string;
  bot_id?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  reply_count?: number;
}

interface History {
  ok: boolean;
  error?: string;
  messages?: SlackMessage[];
  has_more?: boolean;
}

/** Slack's `ts` is epoch seconds with a sequence suffix, like 1700000000.123456. */
function isoOf(ts: string): string | null {
  const secs = Number(ts.split(".")[0]);
  return Number.isFinite(secs) ? new Date(secs * 1000).toISOString() : null;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  const channel = requireChannel(args.channel);
  let limit = 20;
  if (args.limit !== undefined) {
    if (typeof args.limit !== "number" || !Number.isFinite(args.limit)) {
      throw new Error("limit must be a number between 1 and 100");
    }
    limit = Math.min(100, Math.max(1, Math.trunc(args.limit)));
  }
  const data = await slackCall<History>(ctx, "conversations.history", {
    query: { channel, limit: String(limit) },
    about: channel,
  });
  // A message without a string `ts` cannot be cited or replied under; skip it.
  const messages = (Array.isArray(data.messages) ? data.messages : [])
    .filter((m) => m?.type === "message" && typeof m.ts === "string")
    .map((m) => ({
      ts: m.ts,
      time: isoOf(m.ts),
      user: m.user ?? null,
      bot_id: m.bot_id ?? null,
      subtype: m.subtype ?? null,
      text: typeof m.text === "string" ? m.text : "",
      thread_ts: m.thread_ts ?? null,
      replies: m.reply_count ?? 0,
    }));
  return JSON.stringify(
    {
      channel,
      count: messages.length,
      has_more: data.has_more === true,
      messages,
    },
    null,
    2,
  );
}
