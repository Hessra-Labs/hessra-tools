// wiki_summary: the summary of one English Wikipedia article.
//
// Exposure: source. Anyone can edit an article, so its text is written
// outside the deployment: using this tool marks the session `untrusted_input`,
// and a sink precluded by that label is refused for the rest of the session.
//
// One host: English Wikipedia only. Another language is another host
// (de.wikipedia.org), and a tool reaches exactly the one its manifest names.
// Wikimedia asks every client for a descriptive User-Agent.
//
// This is the one hand-written file in the package; manifest.toml and tool.ts
// are derived from SPEC.toml. Author contract (`hessra-agent tool lint`
// enforces it): web-standard APIs and the SDK only, no `Deno.*`, no `npm:`,
// and every request through `ctx.fetch` or `fetchJson` so the test can replay
// a recorded response.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

export interface Args {
  /** Article title, as written on Wikipedia (spaces allowed) */
  title: string;
}

const UPSTREAM = "en.wikipedia.org";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (v: unknown) => (typeof v === "string" ? v : undefined);

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.title !== "string" || args.title.trim() === "") {
    throw new Error("title must be a non-empty string");
  }
  // The title becomes one path segment: encoded, so it cannot add a segment
  // or a query of its own.
  const title = args.title.trim().replace(/\s+/g, "_");
  const url = new URL(
    `https://${UPSTREAM}/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
  );

  const data = await fetchJson<unknown>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });
  // Read only the fields returned, each checked: the rest of the response
  // (revision ids, image metadata, HTML) never reaches the model.
  if (!isRecord(data)) {
    throw new Error("Wikipedia returned an unexpected response");
  }
  const pageTitle = text(data.title);
  const extract = text(data.extract);
  if (pageTitle === undefined || extract === undefined) {
    throw new Error("Wikipedia returned a summary without a title or extract");
  }
  const urls = isRecord(data.content_urls) ? data.content_urls.desktop : null;
  const page = isRecord(urls) ? text(urls.page) : undefined;
  const thumbnail = isRecord(data.thumbnail)
    ? text(data.thumbnail.source)
    : undefined;

  const out: Record<string, string> = {
    title: pageTitle,
    description: text(data.description) ?? "",
    extract,
    url: page ?? `https://${UPSTREAM}/wiki/${encodeURIComponent(title)}`,
  };
  if (thumbnail) out.thumbnail = thumbnail;
  return JSON.stringify(out, null, 2);
}
