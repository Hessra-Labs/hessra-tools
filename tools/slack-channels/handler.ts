// slack_channels -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// A leaf: the workspace's channel list is one resource. Names, topics and
// purposes are written by workspace members, so this is a source. Pages are
// followed one after another (the recording fetch rewrites the fixture after
// each exchange, so the order is the order the fixture replays).

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** Only channels the bot has been invited to (default true) */
  member_only?: boolean;
}

const UPSTREAM = "slack.com";
/** Slack's maximum page; a workspace with more channels is paged. */
const PAGE = 200;
const MAX_PAGES = 10;

interface Channel {
  id: string;
  name: string;
  is_private?: boolean;
  is_member?: boolean;
  is_archived?: boolean;
  num_members?: number;
  topic?: { value?: string };
  purpose?: { value?: string };
}

interface ChannelList {
  ok: boolean;
  error?: string;
  channels?: Channel[];
  response_metadata?: { next_cursor?: string };
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (
    args.member_only !== undefined && typeof args.member_only !== "boolean"
  ) {
    throw new Error("member_only must be a boolean");
  }
  const memberOnly = args.member_only ?? true;
  const token = ctx.env("SLACK_BOT_TOKEN");
  if (!token) throw new Error("SLACK_BOT_TOKEN is not set for this tool");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };

  const channels: Channel[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(`https://${UPSTREAM}/api/conversations.list`);
    url.searchParams.set("types", "public_channel,private_channel");
    url.searchParams.set("exclude_archived", "true");
    url.searchParams.set("limit", String(PAGE));
    if (cursor) url.searchParams.set("cursor", cursor);
    const data = await fetchJson<ChannelList>(ctx, url, { headers });
    if (!data.ok) {
      throw new Error(
        `Slack refused conversations.list: ${data.error ?? "unknown error"}`,
      );
    }
    channels.push(...(data.channels ?? []));
    cursor = data.response_metadata?.next_cursor ?? "";
    if (!cursor) break;
  }

  const out = channels
    .filter((c) => !c.is_archived && (!memberOnly || c.is_member))
    .map((c) => ({
      id: c.id,
      name: c.name,
      private: c.is_private ?? false,
      member: c.is_member ?? false,
      members: c.num_members ?? null,
      topic: c.topic?.value ?? "",
      purpose: c.purpose?.value ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return JSON.stringify({ count: out.length, channels: out }, null, 2);
}
