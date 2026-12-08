// npm_info: metadata for one npm package, latest or a named version.
//
// Exposure: source. A package's description, homepage and repository are
// whatever its publisher typed, so using this tool marks the session
// `untrusted_input`, and a sink precluded by that label is refused for the
// rest of the session.
//
// This is the one hand-written file in the package; manifest.toml and tool.ts
// are derived from SPEC.toml. Author contract (`hessra-agent tool lint`
// enforces it): web-standard APIs and the SDK only, no `Deno.*`, no `npm:`,
// and every request through `ctx.fetch` or `fetchJson` so the test can replay
// a recorded response.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.4.0";

export interface Args {
  /** Package name, scoped names allowed (@scope/name) */
  name: string;
  /** A published version to describe instead of latest */
  version?: string;
}

const UPSTREAM = "registry.npmjs.org";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";
/** npm's own rule for a package name, so the argument is safe in a path. */
const NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (v: unknown) => (typeof v === "string" ? v : undefined);

/** `repository` is a URL string or `{ url }`, depending on the package. */
function repositoryUrl(r: unknown): string | undefined {
  return typeof r === "string" ? r : isRecord(r) ? text(r.url) : undefined;
}

/** A map whose values are all strings (`dist-tags`, `time`); others dropped. */
function stringMap(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((e): e is [string, string] =>
      typeof e[1] === "string"
    ),
  );
}

export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  if (typeof args.name !== "string" || !NAME.test(args.name)) {
    throw new Error(
      "name must be an npm package name, like lodash or @scope/name",
    );
  }
  if (args.version !== undefined && typeof args.version !== "string") {
    throw new Error("version must be a string");
  }
  // A scoped name keeps its @ and encodes the slash: @scope%2Fname.
  const path = args.name.replace("/", "%2F");
  const url = new URL(`https://${UPSTREAM}/${path}`);

  const doc = await fetchJson<unknown>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });
  const name = isRecord(doc) ? text(doc.name) : undefined;
  if (!isRecord(doc) || name === undefined) {
    throw new Error("npm returned an unexpected response");
  }

  const tags = stringMap(doc["dist-tags"]);
  const times = stringMap(doc.time);
  const version = args.version ?? tags.latest;
  if (!version) throw new Error(`${name} has no latest version`);
  // The version is only ever a key into the document already fetched, never
  // part of a request, so any string is safe to look up.
  const versions = isRecord(doc.versions) ? doc.versions : {};
  const v = Object.hasOwn(versions, version) ? versions[version] : undefined;
  if (!isRecord(v)) {
    throw new Error(`version ${version} is not published for ${name}`);
  }

  return JSON.stringify(
    {
      name,
      description: text(v.description) ?? text(doc.description) ?? "",
      version,
      license: text(v.license) ?? text(doc.license) ?? null,
      homepage: text(v.homepage) ?? text(doc.homepage) ?? null,
      repository: repositoryUrl(v.repository) ??
        repositoryUrl(doc.repository) ?? null,
      dist_tags: tags,
      published: times[version] ?? null,
      modified: times.modified ?? null,
      // A count, not the list: maintainer names and emails stay upstream.
      maintainers: Array.isArray(doc.maintainers) ? doc.maintainers.length : 0,
    },
    null,
    2,
  );
}
