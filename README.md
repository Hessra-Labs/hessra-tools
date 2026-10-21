# Hessra Tools

The tools published on the public `hessra/hessra` registry: their specs, handlers, recorded fixtures and docs, built with the `hessra-agent` tool factory. This repo is the worked example other registries copy.

## Features

- One operation per tool, one upstream host, one capability at the tool's own object id
- Each tool's exposure (`source`, `sink` or `neutral`) is declared in a ten-line spec and derived into the manifest, never hand-edited
- Handlers are written to the author contract: web-standard APIs and `@hessra/tool` only, no engine-specific calls
- Every handler has a test that replays a recorded upstream response offline; recording is one command
- Packs are published to the provisional channel and blessed by a reviewer; nothing goes straight to blessed

## Installation

Nothing to install. A new Hessra org is subscribed to `hessra/hessra` when it is created. In the console, open Registries, then `hessra/hessra`, pick a tool and add it to an agent or an agent type, then issue a config version. On the machine:

```sh
hessra-agent update   # fetches and installs the tools the config names
hessra-agent tools    # lists them with their exposure rows
```

The agent runs each tool in its own process with access to exactly the one host its manifest names and nothing else.

## Usage

| slug | name | exposure | upstream | does |
|---|---|---|---|---|
| `weather` | `weather` | neutral | api.open-meteo.com | Current conditions and a short forecast for a latitude and longitude ([docs](docs/weather.md)) |
| `hn-top` | `hn_top` | source | hacker-news.firebaseio.com | The current Hacker News top stories ([docs](docs/hn-top.md)) |
| `wiki-summary` | `wiki_summary` | source | en.wikipedia.org | The summary of one English Wikipedia article ([docs](docs/wiki-summary.md)) |
| `npm-info` | `npm_info` | source | registry.npmjs.org | Metadata for one npm package ([docs](docs/npm-info.md)) |
| `crates-info` | `crates_info` | source | crates.io | Metadata for one crate on crates.io ([docs](docs/crates-info.md)) |

A `source` returns text authored outside the deployment, so it confers the `untrusted_input` label on the session; a sink that is precluded by that label (writing a file, posting a message) is then refused for the rest of the session. `weather` returns machine data and is `neutral` on purpose, so the contrast is easy to demonstrate: "weather, then write it to a file" runs end to end; "top stories, then write them to a file" stops at the write.

## How a tool is made

```sh
just new <slug>         # specs/<slug>.toml -> tools/<slug>/ (manifest, tool.ts, handler.ts, test)
$EDITOR tools/<slug>/handler.ts
just record <slug>      # calls the upstream once, writes fixtures/*.json
just check              # lint, format check, offline replay, vocabulary
just pack <slug>        # dist/<slug>.package.tar.gz
just publish <slug> <ssh-host>   # provisional, with the manifest review
just bless <slug> <ssh-host>     # a reviewer promotes it to blessed
```

The spec is the source of truth; `handler.ts` is the only hand-written file in a package. Publish the pack, never the directory: the pack holds exactly `manifest.toml`, `tool.ts` and `handler.ts`, so the digest the registry serves is the digest of what was reviewed.

## The author contract

- Web-standard APIs and `jsr:@hessra/tool` only; no `Deno.*`, no `npm:` imports
- One host in `[tool.permissions] net`, nothing in `read`, `write` or `run`
- One `[[capability]]` at the tool's object id; a read and a write of the same upstream are two tools
- Exposure is `source`, `sink` or `neutral`, chosen in the spec; the factory emits the row
- `args` are untrusted: validate what you use before the first request

`hessra-agent tool lint` enforces the first four.

## Credentials, by track

- Track 1 (this batch): none.
- Track 2, GitHub: `gh auth token | hessra-agent secret set GITHUB_TOKEN`
- Track 3, Slack: create your own Slack app from the manifest in this repo, install it to your workspace, then `hessra-agent secret set SLACK_BOT_TOKEN`
- Track 4, Linear: paste an API key with `hessra-agent secret set LINEAR_API_KEY`

A tool's manifest lists the environment names it needs; the roster entry that adopts the manifest passes them, and nothing else, into the tool's process.

## Development

```sh
just list                 # the slugs with a spec
just new <slug>           # derive a package from a spec
just regen <slug>         # re-derive after a spec change; handler.ts is kept
just record <slug>        # record fixtures against the real upstream
just test [slug]          # replay fixtures offline
just lint [slug]          # hessra-agent tool lint
just check                # what CI runs
just pack <slug>          # build the pack into dist/
just verify-published <slug> [channel]   # compare the served pack with dist/
```

`HESSRA_AGENT` overrides which `hessra-agent` binary the recipes run. CI installs the current release from `https://control.hessra.net/install.sh` without enrolling it and runs `just check`.

## License

Apache-2.0
