// crates_info -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.
//
// crates.io requires a User-Agent that identifies the caller and asks for no
// more than one request per second.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** Crate name */
  name: string;
}

const UPSTREAM = "crates.io";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";
const NAME = /^[a-zA-Z0-9_-]{1,64}$/;

interface CrateResponse {
  crate: {
    name: string;
    description?: string;
    max_version: string;
    newest_version: string;
    downloads: number;
    repository?: string;
    homepage?: string;
    documentation?: string;
    keywords?: string[];
    categories?: string[];
    updated_at: string;
  };
  versions?: { num: string; license?: string }[];
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.name !== "string" || !NAME.test(args.name)) {
    throw new Error("name must be a crate name: letters, digits, - and _");
  }
  const url = new URL(`https://${UPSTREAM}/api/v1/crates/${args.name}`);

  const data = await fetchJson<CrateResponse>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });
  const c = data.crate;
  const newest = data.versions?.find((v) => v.num === c.newest_version);

  return JSON.stringify(
    {
      name: c.name,
      description: c.description ?? "",
      max_version: c.max_version,
      newest_version: c.newest_version,
      downloads: c.downloads,
      repository: c.repository ?? null,
      homepage: c.homepage ?? null,
      documentation: c.documentation ?? null,
      license: newest?.license ?? null,
      keywords: c.keywords ?? [],
      categories: c.categories ?? [],
      updated_at: c.updated_at,
    },
    null,
    2,
  );
}
