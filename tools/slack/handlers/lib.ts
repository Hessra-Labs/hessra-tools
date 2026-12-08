// slack -- what the handlers share: the upstream, the credential, the id
// shapes, and one call shape over Slack's Web API. Hand-written after
// derivation; `tool new --force` keeps it.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `fetchJson` so a
// test can replay a recorded response. `hessra-agent tool lint` enforces this.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

export const UPSTREAM = "slack.com";
/** Slack conversation ids: channels (C), private groups (G). DMs (D) are not channels. */
export const CHANNEL_ID = /^[CG][A-Z0-9]{8,}$/;
/** Slack's `ts`: epoch seconds with a sequence suffix, like 1700000000.123456. */
export const TS = /^\d{10}\.\d{6}$/;
export const MAX_TEXT = 4000;

/** The channel argument, or a refusal before any request. */
export function requireChannel(channel: unknown): string {
  if (typeof channel !== "string" || !CHANNEL_ID.test(channel)) {
    throw new Error(
      "channel must be a Slack channel id like C0123ABCDE (slack_channels lists them)",
    );
  }
  return channel;
}

/** The request headers, with the bot token the roster adopted for this package. */
export function headers(ctx: ToolContext): Record<string, string> {
  const token = ctx.env("SLACK_BOT_TOKEN");
  if (!token) throw new Error("SLACK_BOT_TOKEN is not set for this tool");
  return { Authorization: `Bearer ${token}`, Accept: "application/json" };
}

interface SlackReply {
  ok: boolean;
  error?: string;
}

/**
 * One Web API call: GET with query parameters, or POST with a JSON body when
 * `body` is given. Slack answers 200 with `ok = false` for its own errors
 * (not_in_channel, channel_not_found, missing_scope), which fetchJson does
 * not see; here they become a thrown error naming the method and, for a
 * channel the bot is not in, the remedy.
 */
export async function slackCall<T extends SlackReply>(
  ctx: ToolContext,
  method: string,
  opts: {
    query?: Record<string, string>;
    body?: Record<string, unknown>;
    about?: string;
  } = {},
): Promise<T> {
  const url = new URL(`https://${UPSTREAM}/api/${method}`);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    url.searchParams.set(k, v);
  }
  const init: RequestInit = { headers: headers(ctx) };
  if (opts.body) {
    init.method = "POST";
    init.headers = {
      ...headers(ctx),
      "Content-Type": "application/json; charset=utf-8",
    };
    init.body = JSON.stringify(opts.body);
  }
  const data = await fetchJson<T>(ctx, url, init);
  // Every Web API reply is an object with `ok`; anything else is not Slack.
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    throw new Error(`Slack returned an unexpected response to ${method}`);
  }
  if (data.ok !== true) {
    throw new Error(
      `Slack refused ${method}${opts.about ? ` for ${opts.about}` : ""}: ${
        typeof data.error === "string" ? data.error : "unknown error"
      }` +
        (data.error === "not_in_channel"
          ? " (invite the bot to the channel)"
          : ""),
    );
  }
  return data;
}
