// slack_read -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// This tool fronts the class `slack:channel`; the kernel has already matched
// `args.channel` against the rows the roster pinned, and the SDK verified the
// same member at the anchor, before this runs. What remains here is Slack's
// own view of membership: the bot must have been invited to the channel.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.3.0";

export interface Args {
  /** Channel id, like C0123ABCDE (not the #name); the agent's roster pins which ids are allowed */
  channel: string;
  /** How many messages, 1 to 100 (default 20) */
  limit?: number;
}

const UPSTREAM = "slack.com";
/** Slack conversation ids: channels (C), private groups (G). DMs (D) are not channels. */
const CHANNEL_ID = /^[CG][A-Z0-9]{8,}$/;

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
  if (typeof args.channel !== "string" || !CHANNEL_ID.test(args.channel)) {
    throw new Error(
      "channel must be a Slack channel id like C0123ABCDE (slack_channels lists them)",
    );
  }
  let limit = 20;
  if (args.limit !== undefined) {
    if (typeof args.limit !== "number" || !Number.isFinite(args.limit)) {
      throw new Error("limit must be a number between 1 and 100");
    }
    limit = Math.min(100, Math.max(1, Math.trunc(args.limit)));
  }
  const token = ctx.env("SLACK_BOT_TOKEN");
  if (!token) throw new Error("SLACK_BOT_TOKEN is not set for this tool");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };

  const url = new URL(`https://${UPSTREAM}/api/conversations.history`);
  url.searchParams.set("channel", args.channel);
  url.searchParams.set("limit", String(limit));
  // Slack answers 200 with ok = false for API errors (not_in_channel,
  // channel_not_found, missing_scope); fetchJson only sees the status.
  const data = await fetchJson<History>(ctx, url, { headers });
  if (!data.ok) {
    throw new Error(
      `Slack refused conversations.history for ${args.channel}: ${
        data.error ?? "unknown error"
      }` +
        (data.error === "not_in_channel"
          ? " (invite the bot to the channel)"
          : ""),
    );
  }

  const messages = (data.messages ?? [])
    .filter((m) => m.type === "message")
    .map((m) => ({
      ts: m.ts,
      time: isoOf(m.ts),
      user: m.user ?? null,
      bot_id: m.bot_id ?? null,
      subtype: m.subtype ?? null,
      text: m.text ?? "",
      thread_ts: m.thread_ts ?? null,
      replies: m.reply_count ?? 0,
    }));

  return JSON.stringify(
    {
      channel: args.channel,
      count: messages.length,
      has_more: data.has_more ?? false,
      messages,
    },
    null,
    2,
  );
}
