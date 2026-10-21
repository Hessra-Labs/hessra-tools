// wiki_summary -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// English Wikipedia only: another language is another host, and the manifest
// pins exactly one. Wikimedia asks for a descriptive User-Agent.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** Article title, as written on Wikipedia (spaces allowed) */
  title: string;
}

const UPSTREAM = "en.wikipedia.org";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";

interface Summary {
  title: string;
  description?: string;
  extract: string;
  content_urls?: { desktop?: { page?: string } };
  thumbnail?: { source?: string };
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.title !== "string" || args.title.trim() === "") {
    throw new Error("title must be a non-empty string");
  }
  const title = args.title.trim().replace(/\s+/g, "_");
  const url = new URL(
    `https://${UPSTREAM}/api/rest_v1/page/summary/${encodeURIComponent(title)}`,
  );

  const data = await fetchJson<Summary>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });

  const out: Record<string, string> = {
    title: data.title,
    description: data.description ?? "",
    extract: data.extract,
    url: data.content_urls?.desktop?.page ??
      `https://${UPSTREAM}/wiki/${encodeURIComponent(title)}`,
  };
  if (data.thumbnail?.source) out.thumbnail = data.thumbnail.source;
  return JSON.stringify(out, null, 2);
}
