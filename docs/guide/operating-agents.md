# Deploying and operating agents

How an agent gets onto a machine, how its configuration reaches it, and how
to keep it running. The console is the web UI of your org's authority; the
commands are `hessra-agent` on the machine.

## Enrolling

Enrolling gives an agent an identity key on this machine and a record in your
org. There are two ways.

**Ask and approve.** On the machine:

```sh
hessra-agent login https://control.hessra.net
```

It prints a code and the fingerprint of the agent's key, then waits. In the
console, open **Deploy an agent**, tab **Approve a request**, enter the code,
and compare the fingerprint with the one the terminal printed. Choose the
agent's name and its agent type, then approve. Approve only when the
fingerprints match. A request expires after fifteen minutes; run `login`
again for a new one.

**A one-time code.** In the console, **Deploy an agent**, tab **Create an
agent**, gives a code. On the machine:

```sh
hessra-agent login https://control.hessra.net --code XXXXX-XXXXX-XXXXX-XXXXX
```

There is nothing to approve. A code is good for one day unless your authority
sets otherwise.

Either way, `login` pins the org's management key, prints its fingerprint,
and pulls the agent's configuration. Compare that fingerprint with the
console once; every later configuration must verify under the pinned key.

`--name <name>` proposes a name with the request (the default is the
hostname). `--trust <key>` refuses to enroll if the authority's management
key is not the one given.

### What is on the machine

| Path | What |
|---|---|
| `~/.hessra/agents/<name>/identity.key` | The agent's key. Created once, never leaves the machine. |
| `~/.hessra/agents/<name>/agent.toml` | The enrollment, the pinned keys, the last applied configuration version, and saved secrets. |
| `~/.hessra/agents/<name>/objectsystem.toml` | The issued configuration. |
| `~/.hessra/agents/<name>/tools/` | Installed tool packages. |
| `~/.hessra/agents/<name>/conversations/` | Session transcripts. |
| `~/.hessra/machine.toml` | The Anthropic key, shared by every agent on the machine. |
| `<project>/.hessra/agents/<name>/` | Logs written where the agent works: `audit.jsonl`, the gap log, and the resolved policy snapshot. |

`HESSRA_HOME` moves `~/.hessra`.

### Leaving, and enrolling again

```sh
hessra-agent logout          # one agent
hessra-agent logout --all    # every agent, and your operator session
```

`logout` removes the agent's whole directory: its key, configuration, tools,
saved secrets and conversations. The Anthropic key, the workspace directory
and the project logs stay. The agent must be stopped first. Its record stays
in the console until someone revokes it there.

To move an agent to another machine or give it a new key, use **Enroll
again** on the agent's Identity tab in the console and run `login` with the
new code. The new key replaces the old one, which can no longer refresh. Stop
the agent first.

An agent whose identity was revoked does not start. It says to run `login`
with a new code, or `logout`.

## Several agents on one machine

Each `login` adds an agent in its own directory. With exactly one enrolled,
commands use it. With more than one, name it:

```sh
hessra-agent agents                      # every agent here, and whether it runs
hessra-agent --agent research tools
HESSRA_AGENT=research hessra-agent
```

One process runs as one agent. Starting a second for the same agent is
refused, and so are `update`, `fetch` and `logout` while it runs. To run two
at once, enroll two.

## Agent types and configuration

An **agent type** is the tools, model and instructions that agents of it run.
An agent is created from a type and keeps its own copy of the configuration.
The console shows where each agent stands:

| Badge | Meaning |
|---|---|
| Follows its type | The agent's configuration is the type's current one. |
| Behind its type | The type changed since; **Roll out** on the type, or **Update to its type** on the agent, brings it forward. |
| Customized | Someone changed this agent alone. A rollout skips it. **Reset to type** discards the change. |

Changing a configuration in the console does not change a running agent.
Two steps follow.

1. **Issue it.** **Issue config** on an agent, or **Roll out** on a type. The
   authority stamps the next version number and signs it.
2. **Apply it.** On the machine:

   ```sh
   hessra-agent update
   ```

   The same check runs each time the agent starts.

`update` fetches the configuration, verifies it under the pinned key, and
applies it if it is newer. Then it checks every installed tool package
against its registry. It refuses a configuration issued for another agent,
and one that is not newer than what it holds: versions never move backwards.

If the authority cannot be reached at start, the agent warns and runs on the
configuration it has. See "When the authority cannot be reached" for how long
that lasts.

`hessra-agent upgrade` is a different thing: it replaces the binary, which
every agent on the machine shares. `upgrade --check` only reports. Running
agents keep the old binary until restarted.

## The model

```sh
hessra-agent provider     # which provider and model; whether credentials resolve
```

The model is a roster object, chosen in the console on the **Model and
instructions** tab of an agent or a type.

| Provider | Credentials |
|---|---|
| Anthropic (`llm:anthropic`) | `ANTHROPIC_API_KEY` in the environment, else the key saved on the machine. The first interactive start asks for it once and saves it. `hessra-agent api-key` replaces it; `api-key --clear` removes it. |
| Amazon Bedrock (`llm:bedrock`) | The machine's AWS credentials. Settings: `model` (required), `region`, `profile`. |

The console stores no model credential. `--model` and `--provider` override
the configuration for one run.

`hessra-agent secret set <NAME>` is for the environment names tools adopt,
not for the model key.

## Ways to run

**In a terminal.** `hessra-agent`, in the folder it should work in. `/help`
lists the commands; `/new` starts a fresh session; `--resume` continues the
last one, with the labels it had.

**Without a terminal.**

```sh
hessra-agent --headless
```

Nothing reads standard input, and the agent stays up until it gets SIGTERM
or Ctrl-C. It never prompts, so the model key must already be saved or in
the environment. It refuses to start when it would have nothing to do: no
startup message, no events, no other channel.

**For one pass.** `hessra-agent --headless --exit-when-idle` checks in with
the authority, runs whatever scheduled events are due, reports, and exits.
Use it from a timer. It needs an enrolled agent.

**As a service.**

```sh
cd <the folder it should work in>
hessra-agent --agent <name> service install
hessra-agent --agent <name> service status
hessra-agent --agent <name> service uninstall
```

`install` writes a launchd agent on macOS or a systemd user unit on Linux
that runs the agent headless in the current folder, starts it at login, and
restarts it if it exits. Its output goes to
`~/.hessra/agents/<name>/service.log`. On Linux, run `loginctl enable-linger`
to keep it running while you are logged out. Save the model key before
installing; the unit cannot ask for it.

### Instructions and a startup message

On the **Model and instructions** tab:

- **Instructions** join the system prompt of every session.
- **Startup message** is delivered as the first turn each time the agent
  starts. This is what gives a headless agent something to do.

Save, then issue the configuration. Both live in the roster entry
`channel:directive`.

## Scheduled events

An event is a prompt the authority delivers to an agent at a time you set.
The authority keeps the clock; the agent receives a signed event when it
next checks in, verifies it, and runs it as a turn.

Turn events on for an agent or a type on its **Events** tab, issue the
configuration, then use **Schedule an event**: what the agent should do,
when, whether it repeats, and which session it runs in (a new one each time,
or the agent's main session).

| Limit | Value |
|---|---|
| Prompt size | 64 KiB |
| Repeat interval | 15 minutes to 30 days |
| May run late by | 1 hour by default; 1 minute to 7 days |

What to know:

- **The agent must be running when an event comes due.** An event that waits
  past its lateness allowance is reported expired and does not run. Install
  the agent as a service, or run it from a timer with `--exit-when-idle`.
- An event runs once. One that was in progress when the agent stopped is
  reported failed, not retried.
- An event's session gets the labels of the agent's own `channel:event` row,
  shown on the Events tab under "What an event brings". If that row is
  missing, every event is refused.
- The Events table links each event to what the agent did with it.

## Workspaces

A workspace is a directory where agents leave items for each other, with
each item's exposure labels stored beside it. It is how one agent hands work
to another without the second losing track of what the first had read.

Create one on the console's **Workspaces** page: name the directories, and
say which agents write and which read each. Then issue the configurations.
The agents must be able to reach the same directory on disk.

An agent with a workspace has three tools:

| Tool | What it does |
|---|---|
| `workspace_write` | Stores an item, and signs the session's current labels into it. |
| `workspace_read` | Reads an item. The reading session takes on the item's labels before it sees the content. |
| `workspace_stat` | Reports an item's labels and what reading it would close off, without reading it. |

So a summary written by a session that read untrusted text makes the session
that reads it untrusted too. The labels are bound to the item's content and
place: a file copied in from elsewhere does not verify and is refused.

A **handoff** is a directory holding one item, shown to the model as named
tools of its own. Make a directory a handoff from its menu on the workspace's
page.

An item is at most 1 MiB and is replaced whole. The workspace directory may
not be inside the project folder or `~/.hessra`.

## What the authority sees

An enrolled agent reports two things.

- **Status**: starting, idle, thinking, acting, stopped. The console shows
  an agent offline when it has not heard from it for 90 seconds.
- **Actions**: the lines of its audit log, which record every call and every
  decision, refused calls included.

The agent's Overview and Activity tabs show both. The same lines are on the
machine in `<project>/.hessra/agents/<name>/audit.jsonl`.

Reporting never blocks the agent: when the authority cannot be reached, it
keeps working and sends later. One exception: if the authority rejects the
agent's identity outright, a running agent stops.

## When the authority cannot be reached

No call waits on the authority, so an agent does not stop when it loses it.
What it can still do narrows over time.

| | Without the authority |
|---|---|
| Built-in tools, and tools loaded from a local folder | Keep working. |
| Tools from a registry | Keep working until the capabilities the authority issued for them run out, then every call to them is refused. |
| A new configuration, a new or updated tool | Not received until it is back. |
| Scheduled events | None arrive. |
| Status and the record of actions | Kept on the machine and sent when it is back. |

For each registry tool, an enrolled agent holds capabilities issued by the
org and renews them when half their lifetime is left. The lifetime is seven
days unless your org set another. So a registry tool keeps working for
between half and all of that after the last successful renewal, and then
each call is refused with:

```
the capabilities for tool:<slug> expired at <time>; the org authority has
been unreachable or has refused to refresh them since
```

Nothing needs doing on the machine. The tool works again at the first
renewal after the authority is reachable; `hessra-agent update` forces one.

If the authority refuses the agent's identity (the agent was revoked), that
is not an outage: the agent stops.

## Do not

- **Do not leave an `objectsystem.toml` in a deployed agent's working
  folder.** It overrides the issued configuration. The agent warns at start.
- **Do not copy an agent's directory to another machine.** Enroll again
  instead; the key is the identity.
- **Do not expect a change in the console to reach an agent by itself.**
  Issue it, then `update` or restart.
- **Do not put credentials in the console.** Model keys and tool secrets are
  set on the machine.
- **Do not schedule events for an agent that is not kept running.**
