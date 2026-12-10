# Hessra Tools

The source of the tools on the public `hessra/hessra` registry, and the worked example for building your own. A tool is a small Deno package that `hessra-agent` runs in its own confined process, one call at a time, after checking a capability.

## New here

If you want to know why Hessra has the shape it has, start at https://hessra.net/docs. That is the explanation, written for a person.

What is in this repository is the reference, written to build from:

- [docs/guide/overview.md](docs/guide/overview.md): the model in one page
- [docs/guide/quickstart.md](docs/guide/quickstart.md): install, enroll, run, then build and publish a first tool
- [docs/guide/tool-authoring.md](docs/guide/tool-authoring.md): the reference for building tools
- [docs/guide/writing-policy.md](docs/guide/writing-policy.md): the policy file
- [docs/guide/operating-agents.md](docs/guide/operating-agents.md): enrollment, agent types, running as a service
- [docs/guide/registries.md](docs/guide/registries.md): publish, review, bless, subscribe
- [docs/guide/troubleshooting.md](docs/guide/troubleshooting.md): what each error means
- [AGENTS.md](AGENTS.md): the short version for a coding agent working in this repo

The guide is the output of `hessra-agent docs --out`, so the installed binary prints the same text for its own version, and `docs/guide/llms.txt` indexes it. The same reference for the latest release is served at https://control.hessra.net/llms.txt.

## The tools

| package | model-facing tools | exposure | upstream | does |
|---|---|---|---|---|
| [`weather`](docs/weather.md) | `weather` | neutral | api.open-meteo.com | Current conditions and a short forecast for a latitude and longitude |
| [`hn-top`](docs/hn-top.md) | `hn_top` | source | hacker-news.firebaseio.com | The current Hacker News top stories |
| [`wiki-summary`](docs/wiki-summary.md) | `wiki_summary` | source | en.wikipedia.org | The summary of one English Wikipedia article |
| [`npm-info`](docs/npm-info.md) | `npm_info` | source | registry.npmjs.org | Metadata for one npm package |
| [`crates-info`](docs/crates-info.md) | `crates_info` | source | crates.io | Metadata for one crate on crates.io |
| [`slack`](docs/slack.md) | `slack_channels`, `slack_read`, `slack_post` | source, source, sink | slack.com | A Slack workspace through one bot token: list the bot's channels, read one, post to one |

Each one is here to show something:

- **`weather`** is the smallest complete tool, and the only `neutral` one: it returns machine data, so a sink can still follow it.
- **`wiki-summary`** and **`hn-top`** are sources: they return text written by people outside the deployment. `hn-top` also shows several requests in one call.
- **`npm-info`** and **`crates-info`** show validating an argument that becomes part of a URL path.
- **`slack`** is the full shape: a credential, three operations in one package, a sink, and a class of resources (channels) that the deployment, not the publisher, sorts into what the agent may read and post to.

## Exposure, in one example

A `source` returns text written outside the deployment, so using it confers the `untrusted_input` label on the session. A sink that is precluded by that label (writing a file, posting a message) is then refused for the rest of the session. A `neutral` tool confers nothing.

- "Get the weather for 40.7, -74.0 and write it to a file" runs end to end.
- "Get the top Hacker News stories and write them to a file" stops at the write.

The model does not decide this. The agent's kernel does, before the sink's process starts.

## Use a published tool

A new Hessra org is subscribed to `hessra/hessra` when it is created. In the console, open Registries, then `hessra/hessra`, pick a tool, add it to an agent or an agent type, and issue the configuration. On the machine:

```sh
hessra-agent update   # fetches and installs the tools the configuration names
hessra-agent tools    # lists them with their capability rows
```

`slack` needs a bot token from a Slack app you create in your own workspace; [docs/slack-setup.md](docs/slack-setup.md) walks through it. The other five need no credential.

## Build your own

Fork this repo, or start an empty one and copy the `justfile`. You need `hessra-agent`, [Deno 2](https://deno.com) and [just](https://just.systems).

```sh
$EDITOR specs/<slug>.toml   # about ten lines: the upstream host, the exposure, the inputs
just new <slug>             # derive tools/<slug>/: manifest, entry, a handler to fill in, a test
$EDITOR tools/<slug>/handler.ts
just record <slug>          # call the upstream once and write fixtures/*.json
just check                  # lint, format check, deno lint, offline replay, vocabulary
```

To publish to your own org's registry, set `HESSRA_REGISTRY_ORG` and `HESSRA_REGISTRY` (`hessra-agent registry list` shows yours), then:

```sh
just login                  # once: sign in as an operator of your org (an email code)
just publish <slug>         # to the provisional channel; the manifest head is printed first
just bless <slug>           # a reviewer promotes it to blessed, after reading it
```

[docs/guide/quickstart.md](docs/guide/quickstart.md) covers the same loop step by step, including running a tool in a local agent before anything is published.

## What is in a package

| file | role |
|---|---|
| `specs/<slug>.toml` | The source of truth. Everything derived comes from here. |
| `tools/<slug>/manifest.toml` | Derived. What the tool asks for: capabilities, the one host it may reach, the environment names it needs. |
| `tools/<slug>/tool.ts` | Derived. The entry: the SDK verifies the capability, then calls the handler. |
| `tools/<slug>/handler.ts` | Hand-written. The request and the response mapping. A package with several operations has `handlers/<operation>.ts`. |
| `tools/<slug>/handler_test.ts` | Starts derived, grows by hand. Replays recorded responses offline. |
| `tools/<slug>/fixtures/` | Recorded upstream responses. Never shipped. |
| `docs/<slug>.md` | What the tool does, its inputs and output, its exposure and why, the upstream's terms. |

Publish the pack, never the directory: the pack holds exactly `manifest.toml`, `tool.ts` and the handler modules, so what a reviewer reads is what was packed.

## The author contract

- Web-standard APIs and `jsr:@hessra/tool` only; no `Deno.*`, no `npm:` imports
- One host in `[tool.permissions] net`, nothing in `read`, `write` or `run`
- One `[[capability]]` row per exposed operation; a source and a sink never share a row
- Exposure is `source`, `sink` or `neutral`, chosen in the spec per operation; the factory emits the rows
- A package that fronts a class names the class and the one argument that designates a member; the roster classes members, the package never enumerates them
- `args` and the upstream's response are both untrusted: validate what you use, and return only the fields you read

`hessra-agent tool lint` enforces the first four. [CONTRIBUTING.md](CONTRIBUTING.md) has the reasoning behind each.

## When a tool is signed

Twice, both times by the authority, both times because a person acted. At publish, the registry's provisional key signs the manifest and the package; that records that the org staged these bytes. At bless, the registry's publisher key signs both again; that records a reviewer's decision, and it is the key subscribers trust. Nothing is signed when an agent fetches a package: the agent verifies the stored signature against the publisher keys its own policy names, not against anything the server says.

The registry adds its `manifest.cap.toml` to the pack before signing, so the served tarball's digest is not the local pack's, and bless changes it again. What stays equal across the pack and both channels is `manifest.toml`, byte for byte; `just verify-published <slug>` checks exactly that.

## Development

```sh
just list                 # the slugs with a spec
just new <slug>           # derive a package from a spec
just regen <slug>         # re-derive after a spec change; handlers and the version are kept
just record <slug>        # record fixtures against the real upstream
just test [slug]          # replay fixtures offline
just lint [slug]          # hessra-agent tool lint
just check                # what CI runs
just pack <slug>          # build the pack into dist/
just sync-docs            # refresh docs/guide/ from the installed hessra-agent
just verify-published <slug> [channel]   # check the served pack against its cap file and the local manifest
```

Environment:

- `HESSRA_AGENT`: which `hessra-agent` binary the recipes run
- `HESSRA_AUTHORITY`: the authority the publish recipes talk to (default `https://control.hessra.net`)
- `HESSRA_REGISTRY_ORG`, `HESSRA_REGISTRY`: the registry they publish to (default `hessra/hessra`)

CI installs the current `hessra-agent` release from `https://control.hessra.net/install.sh` without enrolling it and runs `just check`.

## License

Apache-2.0
