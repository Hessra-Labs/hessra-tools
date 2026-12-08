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
//
// This is also the package's listing (`[tool.resource.discover]` in the
// manifest): the harness runs it itself and reads the result against the
// listing contract, a top-level `members` array of `{id, name, facts}`,
// keeping ids, names and the declared facts for the operator. The flags under
// `facts` are Slack's own (is_private, is_ext_shared, is_shared, is_general),
// reported only when Slack stated them: a flag Slack left out is left out
// here, never filled in, because an absent fact matches no rule while a
// filled-in `false` would put the channel in whatever class `false` names.
// Topic and purpose are for the model only and are never kept by the harness.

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
  is_ext_shared?: boolean;
  is_shared?: boolean;
  is_general?: boolean;
  topic?: { value?: string };
  purpose?: { value?: string };
}

/** The declared facts of the listing, as the manifest names them; each present only when Slack stated it. */
export interface Facts {
  is_private?: boolean;
  is_ext_shared?: boolean;
  is_shared?: boolean;
  is_general?: boolean;
}

const FLAGS = [
  "is_private",
  "is_ext_shared",
  "is_shared",
  "is_general",
] as const;

/** The flags Slack stated for this channel, and only those. */
function factsOf(c: Channel): Facts {
  const facts: Facts = {};
  for (const f of FLAGS) {
    const v = c[f];
    if (typeof v === "boolean") facts[f] = v;
  }
  return facts;
}

/** One member of the listing contract, with the model's extra fields. */
export interface Member {
  id: string;
  name: string;
  facts: Facts;
  topic: string;
  purpose: string;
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
    // An entry without an id and a name cannot be a member of the listing:
    // the id is what a roster classes and what later calls name.
    const pageChannels = Array.isArray(data.channels) ? data.channels : [];
    channels.push(
      ...pageChannels.filter((c) =>
        typeof c?.id === "string" && typeof c?.name === "string"
      ),
    );
    const next = data.response_metadata?.next_cursor;
    cursor = typeof next === "string" ? next : "";
    if (!cursor) break;
  }
  const members: Member[] = channels
    .filter((c) => !c.is_archived)
    .map((c) => ({
      id: c.id,
      name: c.name,
      facts: factsOf(c),
      topic: typeof c.topic?.value === "string" ? c.topic.value : "",
      purpose: typeof c.purpose?.value === "string" ? c.purpose.value : "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return JSON.stringify({ count: members.length, members }, null, 2);
}
