# Hessra Tools

The tools published on the public `hessra/hessra` registry: their specs, handlers, recorded fixtures and docs, built with the `hessra-agent` tool factory. This repo is the worked example other registries copy.

## New here

- [docs/guide/overview.md](docs/guide/overview.md): the model in one page
- [docs/guide/quickstart.md](docs/guide/quickstart.md): install, enroll, run, then build and publish a first tool
- [docs/guide/tool-authoring.md](docs/guide/tool-authoring.md): the reference for building tools
- [docs/guide/troubleshooting.md](docs/guide/troubleshooting.md): what each error means
- [AGENTS.md](AGENTS.md): the short version for a coding agent working in this repo

The guide is the output of `hessra-agent docs`, so the installed binary prints the same text for its own version.

## Features

- One package per upstream instance, one `[[capability]]` row per exposed operation, one upstream host; a source and a sink never share a row
- Each tool's exposure (`source`, `sink` or `neutral`) is declared in a ten-line spec and derived into the manifest, never hand-edited
- Handlers are written to the author contract: web-standard APIs and `@hessra/tool` only, no engine-specific calls
- Every handler has a test that replays a recorded upstream response offline; recording is one command
- Packs are published from the author's machine with `hessra-agent` to the provisional channel and blessed by a reviewer; nothing goes straight to blessed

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
| `slack` | `slack_channels`, `slack_read`, `slack_post` | source, source, sink | slack.com | A Slack workspace as one package: list the bot's channels, read one, post to one; fronts `slack:channel`, lists its members for the console and proposes starter classes; hessra-agent 0.11.0 ([docs](docs/slack.md)) |
| `slack-channels` | `slack_channels` | source | slack.com | One-class example, kept for migration: the channels the bot is a member of ([docs](docs/slack-channels.md)) |
| `slack-read` | `slack_read` | source | slack.com | One-class example, kept for migration: recent messages from one channel; fronts `slack:channel` ([docs](docs/slack-read.md)) |
| `slack-post` | `slack_post` | sink | slack.com | One-class example, kept for migration: post a message to one channel; fronts `slack:channel` ([docs](docs/slack-post.md)) |

A `source` returns text authored outside the deployment, so it confers the `untrusted_input` label on the session; a sink that is precluded by that label (writing a file, posting a message) is then refused for the rest of the session. `weather` returns machine data and is `neutral` on purpose, so the contrast is easy to demonstrate: "weather, then write it to a file" runs end to end; "top stories, then write them to a file" stops at the write.

`slack` is the first app package: one object id, one credential, three model-facing tools (`[[tool.expose]]` in the manifest, one `[[capability]]` row per operation). `slack_read` and `slack_post` serve members of the class `slack:channel` (`[tool.resource]`) and every call names one channel by id; `slack_channels` has no member and its row is at the package itself. The manifest is published once, knowing no channel; an org classes its channels when it adds the package to an agent (`[object.classify]` in the roster, with one row per class and operation when a class has its own labels), and the kernel denies a call naming a channel in no class. The console's package page does this with **Choose channels by class and add**; [docs/slack-setup.md](docs/slack-setup.md) walks through the whole ceremony, Slack app included. The three single-tool Slack packages predate it and stay listed until orgs have migrated.

## How a tool is made

```sh
just new <slug>         # specs/<slug>.toml -> tools/<slug>/ (manifest, tool.ts, handler.ts, test)
$EDITOR tools/<slug>/handler.ts
just record <slug>      # calls the upstream once, writes fixtures/*.json
just check              # lint, format check, offline replay, vocabulary
just pack <slug>        # dist/<slug>.package.tar.gz
just login              # once: sign in as an operator of the hessra org (an email code)
just publish <slug>     # provisional; the manifest head is printed before the upload
just bless <slug>       # a reviewer promotes it to blessed, with the side-by-side review
```

The spec is the source of truth; the handler (`handler.ts`, or `handlers/*.ts` for a package with several operations) is the hand-written part of a package. Publish the pack, never the directory: the pack holds exactly `manifest.toml`, `tool.ts` and the handler modules (tests and fixtures stay out), so what the reviewer reads is what was packed. The registry serves the pack with the authority's `manifest.cap.toml` added inside, so the served tarball's digest is not the pack's digest, and bless changes it again. What stays equal across the pack and both channels is `manifest.toml`, byte for byte, and its `manifest_sha256`; that is what `just verify-published` checks.

## When a tool is signed

Twice, both times by the authority, both times because a person acted. At publish, the registry's provisional key signs the manifest (the cap file inside the package) and the package tarball; that records that the org staged these bytes. At bless, the registry's publisher key signs both again; that records a reviewer's decision, and it is the key subscribers trust. Nothing is signed at pull. A fetch serves stored bytes and a stored cap, and the agent verifies them against the publisher keys its policy names, not against anything the server says. Signing on fetch would make every download a signing event and an audit row, put a human attestation on a machine schedule, make a cap's expiry meaningless, and rule out `file://` and static registries, which have no signer. The cost is two follow-ups: a rotated key and an expired cap both call for re-signing by the same primitive, not for signing on demand.

## The author contract

- Web-standard APIs and `jsr:@hessra/tool` only; no `Deno.*`, no `npm:` imports
- One host in `[tool.permissions] net`, nothing in `read`, `write` or `run`
- One `[[capability]]` row per exposed operation: at the object id for a leaf or an operation with no member, at the class for an operation that takes one; a source and a sink never share a row
- Exposure is `source`, `sink` or `neutral`, chosen in the spec per operation; the factory emits the rows
- A `[resource]` package names its class and the one argument that designates a member; the roster classes members, the package never enumerates them
- `args` are untrusted: validate what you use before the first request

`hessra-agent tool lint` enforces the first four.

## Credentials, by track

- Track 1: none.
- Track 2, GitHub (planned, no tools here yet): `gh auth token | hessra-agent secret set GITHUB_TOKEN`
- Track 3, Slack: create your own Slack app from [docs/slack-app-manifest.json](docs/slack-app-manifest.json), install it to your workspace, invite the bot to channels, then `hessra-agent secret set SLACK_BOT_TOKEN`; [docs/slack-setup.md](docs/slack-setup.md)
- Track 4, Linear (planned, no tools here yet): paste an API key with `hessra-agent secret set LINEAR_API_KEY`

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
just login                # sign in as an operator (an email code); once per machine
just publish <slug>       # pack and publish to provisional
just bless <slug>         # promote to blessed after the review
just verify-published <slug> [channel]   # check the served pack against its cap file and the local manifest
```

`HESSRA_AGENT` overrides which `hessra-agent` binary the recipes run; `HESSRA_AUTHORITY` overrides the authority the publish recipes talk to; `HESSRA_REGISTRY_ORG` and `HESSRA_REGISTRY` name the registry they publish to (default `hessra/hessra`), which is what a fork of this repo changes to publish to its own org. CI installs the current release from `https://control.hessra.net/install.sh` without enrolling it and runs `just check`.

## License

Apache-2.0
