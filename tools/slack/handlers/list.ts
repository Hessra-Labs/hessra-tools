// slack_channels -- the `list` handler of slack. Hand-written; `tool new
// --force` keeps it.
//
// No member: the channels the bot is a member of are the package's own
// resource (its row is at `tool:slack`). Names, topics and purposes are
// written by workspace members, so this is a source. The upstream call is
// users.conversations for the bot itself, not conversations.list: the
// workspace's channel directory is never fetched, so what the model can learn
// about the workspace is bounded by the bot's membership, which the org
// controls in Slack. Pages are followed one after another.

import type { ToolContext } from "jsr:@hessra/tool@^0.4.0";
import { slackCall } from "./lib.ts";

/** No inputs: the list is the bot's own membership. */
export type Args = Record<string, never>;

/** Slack's maximum page; a bot in more channels is paged. */
const PAGE = 200;
const MAX_PAGES = 10;

interface Channel {
  id: string;
  name: string;
  is_private?: boolean;
  is_archived?: boolean;
  topic?: { value?: string };
  purpose?: { value?: string };
}

interface ChannelList {
  ok: boolean;
  error?: string;
  channels?: Channel[];
  response_metadata?: { next_cursor?: string };
}

export async function handler(_args: Args, ctx: ToolContext): Promise<string> {
  const channels: Channel[] = [];
  let cursor = "";
  for (let page = 0; page < MAX_PAGES; page++) {
    // No `user`: the conversations of the authed user, which is the bot.
    const query: Record<string, string> = {
      types: "public_channel,private_channel",
      exclude_archived: "true",
      limit: String(PAGE),
    };
    if (cursor) query.cursor = cursor;
    const data = await slackCall<ChannelList>(ctx, "users.conversations", {
      query,
    });
    channels.push(...(data.channels ?? []));
    cursor = data.response_metadata?.next_cursor ?? "";
    if (!cursor) break;
  }
  const out = channels
    .filter((c) => !c.is_archived)
    .map((c) => ({
      id: c.id,
      name: c.name,
      private: c.is_private ?? false,
      topic: c.topic?.value ?? "",
      purpose: c.purpose?.value ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return JSON.stringify({ count: out.length, channels: out }, null, 2);
}
