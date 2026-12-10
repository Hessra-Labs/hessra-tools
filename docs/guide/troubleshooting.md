# Troubleshooting

Start with `hessra-agent tools`. It loads the policy and every tool exactly
as a real start does, prints one line per object, and calls no model. Most
problems are visible there before a session ever hits them.

## Reading the `tools` report

```
weather (0.1.0) [tier: provisional, unreviewed] issued: tool:weather/invoke (confers ["provisional"]); deno: net=api.open-meteo.com
```

- `tier` is which publisher tier the tool's signature landed in.
- `issued` lists the capabilities the roster adopted, with their labels.
- `dropped (not adopted)` lists capabilities the manifest asked for and the
  roster did not adopt. Calls to those operations are denied.
- `deno: net=` is the confinement the process runs under.

## The tool does not appear

**`ONBOARDING DENIED (roster): "tool:x" has no [[object]] entry in the ObjectSystem policy; not onboarded`**
The object exists but the policy does not name it. For the built-in
workspace tools on the default policy this is expected: a workspace is not
admitted unless you configure one. For your own tool, add an `[[object]]`
entry with that exact id, or, in an org, add the package to the
agent in the console and run `hessra-agent update`.

**`note: N roster entries have no object in this mode (... tool:x ...)`**
The policy names an object that is not present. Channel entries (`cli:*`,
`channel:*`, `discord:*`) are listed here whenever that channel is not
running, which is normal under `hessra-agent tools`. If one of your tools is
in the list, no tool with that id was loaded. Check that
`id` matches the manifest's `object_id` character for character, and that the
tool's directory is in the tools directory the agent is reading
(`--tools-dir`, or `~/.hessra/agents/<name>/tools/`).

**`WARNING: skipped <name>: its deno modules could not be cached`**
Deno could not fetch or check the tool's imports. Check that `deno` is on
your `PATH` and that the machine can reach `jsr.io` and `registry.npmjs.org`
(the SDK's own dependency comes from npm; this happens once, at install). On hessra-agent 0.18.0
and earlier a relative `--tools-dir` also causes this; pass an absolute
path.

**`registration cap not signed by a configured publisher`**
The package's signature is from a key no publisher tier in the policy lists.
The tool came from a registry this agent's configuration does not trust.
Subscribe the org to that registry in the console, or publish the tool to a
registry the org already uses.

**`loaded manifest hash ... does not match the blessed hash ... (version swap)`**
The `manifest.toml` on disk is not the one that was signed. Someone edited an
installed tool. Reinstall it with `hessra-agent fetch <id> --force`, or
publish the edited version.

## The policy or a manifest will not load

**`unknown field ...`**
Every grammar is closed: a key the agent does not know is refused, never
ignored. Check spelling against `hessra-agent schema manifest`, `schema spec`
or `schema objectsystem`. If the key is real but newer than your binary, run
`hessra-agent upgrade`.

**`unknown adopt mode "..." (expected "manifest", "inline", or "file:<path>")`**
`adopt` takes exactly those three forms.

## A call is denied

**`handout precluded: current exposure includes 'untrusted_input'`**
Working as designed. The session read text written by outsiders, so sinks
are refused for the rest of it. Start a fresh session with `/new`. If the
tool that conferred the label only returns machine data, its exposure is
declared wrong: fix the spec, not the sink.

**`handout precluded: this session used an unreviewed (provisional) tool ...`**
The session used a tool nobody has blessed. Sinks stay refused until the
tool is reviewed and blessed, or a fresh session is started.

**`no issued capability for <resource>/<operation>`**
The roster adopted no capability for that operation. With `adopt = "inline"`
the entry is missing an `[[object.capability]]` row for it. For a class tool,
the call named a member in no class, or in a class with no row for the
operation.

**`denied:argument`**
A class tool was called without its member argument (for example, no
`channel`).

**Verification fails inside the tool**
`objectId` or `operation` in `tool.ts` does not match `object_id` or
`operation` in `manifest.toml`. Both files are derived; re-run
`hessra-agent tool new --spec <spec> --force` and do not edit them by hand.

## `tool lint` findings

**`[tool] type must be "deno"; the harness builds the command line`**
Only Deno tools are within the author contract.

**A finding about `Deno.*` or an import**
Handlers use web-standard APIs and `jsr:@hessra/tool` only. Read environment
through `ctx.env` and fetch through `ctx.fetch` or `fetchJson`.

**A finding about permissions**
`[tool.permissions]` names one `net` host and nothing else. A second host is
a second tool.

## A credential is missing

A startup WARNING names an environment variable a tool adopted that has no
value. Save it for this agent:

```sh
hessra-agent secret set <NAME>     # asks without echo, or reads one line from a pipe
```

The environment wins over a saved value. A running agent reads saved values
at its next start.

## Commands are refused

**A command lists the agents on this machine and stops**
More than one agent is enrolled here. Add `--agent <name>` or set
`HESSRA_AGENT`.

**`update`, `fetch` or `logout` is refused with a pid**
That agent is running. Stop it first.

**`tool publish` or `registry list` says you are not signed in**
Those use an operator session, which is separate from an agent's enrollment:
`hessra-agent operator login <authority>`.

## Where things live

| Path | What |
|---|---|
| `~/.hessra/bin/` | The `hessra-agent` binary |
| `~/.hessra/agents/<name>/` | One enrolled agent: its identity key, `agent.toml` (enrollment and saved secrets), issued `objectsystem.toml`, installed `tools/`, conversations |
| `~/.hessra/machine.toml` | The model provider key every agent on the machine shares |
| `~/.hessra/dev-publisher.key` | The local key that signs tools loaded from a folder, in the provisional tier |
| `~/.hessra/agents/<name>/service.log` | Output of an agent installed with `hessra-agent service install` |
| `~/.hessra/operator.toml` | Your operator session, for the registry commands |
| `<project>/.hessra/agents/<name>/` | Per-project logs of one agent: the audit log (`audit.jsonl`), the gap log, and the resolved policy snapshot (`resolved-objectsystem.toml`). Directly in `<project>/.hessra/` when no agent is enrolled on the machine |
| `<tool>/.deno-cached` | A marker that the tool's modules are cached; safe to delete |

`HESSRA_HOME` moves `~/.hessra` somewhere else, which is how to try
something without touching the agents already on a machine:

```sh
HESSRA_HOME=/tmp/hessra-scratch hessra-agent --tools-dir "$PWD/tools" tools
```

## The model provider refuses

```sh
hessra-agent provider
```

prints which provider and model the configuration selected and whether its
credentials resolve. `hessra-agent api-key` replaces the saved Anthropic key.
