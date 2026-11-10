// slack_post -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// A sink over the class `slack:channel`. The roster decides which channels
// this agent may post to (one pinned row each) and what exposure blocks a
// post; both were checked before this runs. Here: Slack's own membership rule
// and the message itself.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.3.0";

export interface Args {
  /** Channel id, like C0123ABCDE (not the #name); the agent's roster pins which ids are allowed */
  channel: string;
  /** The message, in Slack mrkdwn; up to 4000 characters */
  text: string;
  /** The ts of a message in the channel to reply under, for a thread reply */
  thread_ts?: string;
}

const UPSTREAM = "slack.com";
const CHANNEL_ID = /^[CG][A-Z0-9]{8,}$/;
const TS = /^\d{10}\.\d{6}$/;
const MAX_TEXT = 4000;

interface Posted {
  ok: boolean;
  error?: string;
  channel?: string;
  ts?: string;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.channel !== "string" || !CHANNEL_ID.test(args.channel)) {
    throw new Error(
      "channel must be a Slack channel id like C0123ABCDE (slack_channels lists them)",
    );
  }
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
  const token = ctx.env("SLACK_BOT_TOKEN");
  if (!token) throw new Error("SLACK_BOT_TOKEN is not set for this tool");

  const body: Record<string, string> = {
    channel: args.channel,
    text: args.text,
  };
  if (args.thread_ts) body.thread_ts = args.thread_ts;
  const data = await fetchJson<Posted>(
    ctx,
    `https://${UPSTREAM}/api/chat.postMessage`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(body),
    },
  );
  if (!data.ok) {
    throw new Error(
      `Slack refused chat.postMessage to ${args.channel}: ${
        data.error ?? "unknown error"
      }` +
        (data.error === "not_in_channel"
          ? " (invite the bot to the channel)"
          : ""),
    );
  }
  return JSON.stringify(
    {
      posted: true,
      channel: data.channel ?? args.channel,
      ts: data.ts ?? null,
    },
    null,
    2,
  );
}
