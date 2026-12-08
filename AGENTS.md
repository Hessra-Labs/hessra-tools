# AGENTS.md

Guidance for a coding agent (and the person working with it) in this repo.

## What this repo is

The source of the tools published on the public `hessra/hessra` registry, and
the worked example for building your own. A tool is a small Deno package that
`hessra-agent` runs in a confined process, one call at a time, after checking
a capability.

## Read first

- `docs/guide/overview.md`: the model in one page
- `docs/guide/tool-authoring.md`: the reference. Read it before writing or
  changing a tool.
- `docs/guide/quickstart.md`: install, run, build, test and publish, with the
  expected output of each step
- `docs/guide/troubleshooting.md`: what each error means

`docs/guide/` is generated from the `hessra-agent` binary. Do not edit it.
The installed binary prints the same text for its own version
(`hessra-agent docs <topic>`), and prints the exact grammar of every file as
JSON Schema (`hessra-agent schema manifest|spec|objectsystem`). Prefer those
over guessing: every grammar is closed and an unknown key is refused.

## Which example to copy

| You are building | Copy |
|---|---|
| One read-only call returning machine data | `specs/weather.toml`, `tools/weather/` |
| One call returning text written by other people | `specs/wiki-summary.toml`, `tools/wiki-summary/` |
| A call whose argument becomes part of the URL path | `specs/crates-info.toml`, `tools/crates-info/` |
| A tool that needs a credential, or acts on one of many things (a channel, a repository), or has several operations | `specs/slack.toml`, `tools/slack/` |

## The loop

```sh
$EDITOR specs/<slug>.toml     # the source of truth
just new <slug>               # derive tools/<slug>/
$EDITOR tools/<slug>/handler.ts
just record <slug>            # one real upstream call, written to fixtures/
just check                    # lint, format check, deno lint, offline replay, vocabulary
```

After a spec change: `just regen <slug>` (keeps `handler.ts`).

Copy an example's spec and handler, not its `tool.ts` or test scaffolding:
always derive those with `just new`, so they match the `hessra-agent` you
have installed.

## Rules that are easy to get wrong

- Edit `specs/<slug>.toml` and `handler.ts` (or `handlers/*.ts`). Never edit
  `manifest.toml` or `tool.ts`; they are derived. The exceptions are the
  `description` wording and `version` in the manifest.
- Choose `exposure` honestly, per operation. Text written by anyone outside
  the deployment makes it a `source`. Sending session content anywhere makes
  it a `sink`. Only machine data in and nothing out is `neutral`. A source and
  a sink are never the same operation.
- One upstream host per package. A second host is a second tool.
- Handlers use web-standard APIs and `jsr:@hessra/tool` only: no `Deno.*`, no
  `npm:` imports. Read the credential with `ctx.env`, fetch with `ctx.fetch`
  or `fetchJson`.
- Validate every value from `args` before the first request, and check the
  fields of the response you read before you read them. Return only those
  fields, never the upstream body whole.
- Read a recorded fixture before committing it: nothing private, nothing
  larger than it needs to be.
- Do not publish or bless. `just publish` and `just bless` are a person's
  decision, made from their own operator session.

## Try a tool in a local agent

```sh
mkdir -p dist
hessra-agent docs policy > dist/objectsystem.toml
printf '\n[[object]]\nid = "tool:<slug>"\nadopt = "manifest"\n' >> dist/objectsystem.toml
hessra-agent --policy dist/objectsystem.toml --tools-dir "$PWD/tools" tools
```

The report should show the tool with `[tier: provisional, unreviewed]` and
the capability rows you expect. `provisional` is correct for an unreviewed
tool.

## Vocabulary

`just vocabulary` enforces part of this.

- Say capability, issue, adopt, authorize. Never OAuth's verb for handing out
  access.
- Say the org, the operator, the agent. Not "owner" or "holder".
- Say what is pinned, adopted or precluded. Avoid "scope".
- No emojis in docs, code or commit messages.
