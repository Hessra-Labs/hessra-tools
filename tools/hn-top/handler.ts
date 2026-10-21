// hn_top -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// Items are fetched one after another, not with Promise.all: the recording
// fetch rewrites the fixture after every exchange, and the order is then the
// order the fixture replays.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** How many stories, 1 to 30 (default 10) */
  count?: number;
}

const UPSTREAM = "hacker-news.firebaseio.com";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";

interface Item {
  id: number;
  title?: string;
  url?: string;
  score?: number;
  by?: string;
  descendants?: number;
  time?: number;
  deleted?: boolean;
  dead?: boolean;
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  let count = 10;
  if (args.count !== undefined) {
    if (typeof args.count !== "number" || !Number.isFinite(args.count)) {
      throw new Error("count must be a number between 1 and 30");
    }
    count = Math.min(30, Math.max(1, Math.trunc(args.count)));
  }
  const headers = { Accept: "application/json", "User-Agent": USER_AGENT };

  const ids = await fetchJson<number[]>(
    ctx,
    `https://${UPSTREAM}/v0/topstories.json`,
    { headers },
  );
  if (!Array.isArray(ids)) throw new Error("topstories did not return a list");

  const stories = [];
  for (const id of ids.slice(0, count)) {
    const item = await fetchJson<Item | null>(
      ctx,
      `https://${UPSTREAM}/v0/item/${id}.json`,
      { headers },
    );
    if (!item || item.deleted || item.dead || !item.title) continue;
    stories.push({
      id: item.id,
      title: item.title,
      url: item.url ?? `https://news.ycombinator.com/item?id=${item.id}`,
      score: item.score ?? 0,
      by: item.by ?? "",
      descendants: item.descendants ?? 0,
      time: item.time ? new Date(item.time * 1000).toISOString() : null,
    });
  }
  return JSON.stringify(stories, null, 2);
}
