// hn_top: the current Hacker News top stories.
//
// Exposure: source. Titles, links and usernames are written by people outside
// the deployment, so using this tool marks the session `untrusted_input`, and
// a sink precluded by that label (writing a file, posting a message) is
// refused for the rest of the session.
//
// Items are fetched one after another, not with Promise.all: the recording
// fetch in the test writes the fixture after every exchange, and that order
// is the order the fixture replays.
//
// This is the one hand-written file in the package; manifest.toml and tool.ts
// are derived from SPEC.toml. Author contract (`hessra-agent tool lint`
// enforces it): web-standard APIs and the SDK only, no `Deno.*`, no `npm:`,
// and every request through `ctx.fetch` or `fetchJson` so the test can replay
// a recorded response.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

export interface Args {
  /** How many stories, 1 to 30 (default 10) */
  count?: number;
}

const UPSTREAM = "hacker-news.firebaseio.com";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (v: unknown) => (typeof v === "string" ? v : undefined);
const number = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  let count = 10;
  if (args.count !== undefined) {
    if (typeof args.count !== "number" || !Number.isFinite(args.count)) {
      throw new Error("count must be a number between 1 and 30");
    }
    count = Math.min(30, Math.max(1, Math.trunc(args.count)));
  }
  const headers = { Accept: "application/json", "User-Agent": USER_AGENT };

  const ids = await fetchJson<unknown>(
    ctx,
    `https://${UPSTREAM}/v0/topstories.json`,
    { headers },
  );
  // The ids go into request paths below, so they must be what they claim.
  if (!Array.isArray(ids) || !ids.every((id) => Number.isSafeInteger(id))) {
    throw new Error("Hacker News did not return a list of story ids");
  }

  const stories = [];
  for (const id of ids.slice(0, count) as number[]) {
    const item = await fetchJson<unknown>(
      ctx,
      `https://${UPSTREAM}/v0/item/${id}.json`,
      { headers },
    );
    // A deleted or dead story, or one that vanished between the two calls
    // (the API answers `null`), is skipped; the list is then shorter.
    if (!isRecord(item) || item.deleted === true || item.dead === true) {
      continue;
    }
    const title = text(item.title);
    if (!title) continue;
    const time = number(item.time);
    stories.push({
      id,
      title,
      url: text(item.url) ?? `https://news.ycombinator.com/item?id=${id}`,
      score: number(item.score) ?? 0,
      by: text(item.by) ?? "",
      descendants: number(item.descendants) ?? 0,
      time: time ? new Date(time * 1000).toISOString() : null,
    });
  }
  return JSON.stringify(stories, null, 2);
}
