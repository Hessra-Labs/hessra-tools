// npm_info -- the handler. The only hand-written file in this package.
//
// Author contract: web-standard APIs and the SDK only. No `Deno.*`, no `npm:`;
// read adopted environment through `ctx.env`, fetch through `ctx.fetch` or
// `fetchJson` so the test can replay a recorded response. `hessra-agent tool
// lint` enforces this. Treat `args` as untrusted; validate what you use.

import { fetchJson, type ToolContext } from "jsr:@hessra/tool@^0.2.0";

export interface Args {
  /** Package name, scoped names allowed (@scope/name) */
  name: string;
  /** A published version to describe instead of latest */
  version?: string;
}

const UPSTREAM = "registry.npmjs.org";
const USER_AGENT =
  "hessra-tools/0.1 (https://github.com/Hessra-Labs/hessra-tools)";
const NAME = /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

interface Packument {
  name: string;
  description?: string;
  license?: string;
  homepage?: string;
  repository?: { url?: string } | string;
  "dist-tags"?: Record<string, string>;
  time?: Record<string, string>;
  maintainers?: unknown[];
  versions?: Record<string, {
    description?: string;
    license?: string;
    homepage?: string;
    repository?: { url?: string } | string;
  }>;
}

function repositoryUrl(r: Packument["repository"]): string | undefined {
  return typeof r === "string" ? r : r?.url;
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

  const doc = await fetchJson<Packument>(ctx, url, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
  });

  const tags = doc["dist-tags"] ?? {};
  const version = args.version ?? tags.latest;
  if (!version) throw new Error(`${doc.name} has no latest version`);
  const v = doc.versions?.[version];
  if (!v) {
    throw new Error(`version ${version} is not published for ${doc.name}`);
  }

  return JSON.stringify(
    {
      name: doc.name,
      description: v.description ?? doc.description ?? "",
      version,
      license: v.license ?? doc.license ?? null,
      homepage: v.homepage ?? doc.homepage ?? null,
      repository: repositoryUrl(v.repository) ??
        repositoryUrl(doc.repository) ?? null,
      dist_tags: tags,
      published: doc.time?.[version] ?? null,
      modified: doc.time?.modified ?? null,
      maintainers: doc.maintainers?.length ?? 0,
    },
    null,
    2,
  );
}
