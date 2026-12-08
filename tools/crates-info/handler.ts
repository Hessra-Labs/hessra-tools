// crates_info: metadata for one crate on crates.io.
//
// Exposure: source. A crate's description, keywords and links are whatever
// its publisher typed, so using this tool marks the session
// `untrusted_input`, and a sink precluded by that label is refused for the
// rest of the session.
//
// crates.io requires a User-Agent that identifies the caller and asks for no
// more than one request per second; this tool makes one request per call.
//
// This is the one hand-written file in the package; manifest.toml and tool.ts
// are derived from SPEC.toml. Author contract (`hessra-agent tool lint`
// enforces it): web-standard APIs and the SDK only, no `Deno.*`, no `npm:`,
// and every request through `ctx.fetch` or `fetchJson` so the test can replay
// a recorded response.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

export interface Args {
  /** Crate name */
  name: string;
}

const UPSTREAM = "crates.io";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";
/** crates.io's own rule for a crate name, so the argument is safe in a path. */
const NAME = /^[a-zA-Z0-9_-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (v: unknown) => (typeof v === "string" ? v : undefined);

/** A list's string entries; anything else in it is dropped. */
function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.name !== "string" || !NAME.test(args.name)) {
    throw new Error("name must be a crate name: letters, digits, - and _");
  }
  const url = new URL(`https://${UPSTREAM}/api/v1/crates/${args.name}`);

  const data = await fetchJson<unknown>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });
  const c = isRecord(data) ? data.crate : undefined;
  if (!isRecord(data) || !isRecord(c)) {
    throw new Error("crates.io returned an unexpected response");
  }
  const name = text(c.name);
  const maxVersion = text(c.max_version);
  const newestVersion = text(c.newest_version);
  const updatedAt = text(c.updated_at);
  if (
    name === undefined || maxVersion === undefined ||
    newestVersion === undefined || updatedAt === undefined ||
    typeof c.downloads !== "number"
  ) {
    throw new Error("crates.io returned a crate without its required fields");
  }
  // The license is per version; report the newest version's.
  const versions = Array.isArray(data.versions) ? data.versions : [];
  const newest = versions.find((v) => isRecord(v) && v.num === newestVersion);

  return JSON.stringify(
    {
      name,
      description: text(c.description) ?? "",
      max_version: maxVersion,
      newest_version: newestVersion,
      downloads: c.downloads,
      repository: text(c.repository) ?? null,
      homepage: text(c.homepage) ?? null,
      documentation: text(c.documentation) ?? null,
      license: isRecord(newest) ? text(newest.license) ?? null : null,
      keywords: strings(c.keywords),
      categories: strings(c.categories),
      updated_at: updatedAt,
    },
    null,
    2,
  );
}
