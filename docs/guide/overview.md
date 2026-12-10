# Hessra in one page

Hessra runs AI agents whose every action is authorized by a capability, and
whose sessions remember what they have been exposed to. It has two parts.

- **hessra-agent** is the runtime. It is one binary on a machine. It runs the
  model loop and starts each tool in its own confined process. Inside it, the
  **kernel** is the one piece every call passes through: it decides, call by
  call, whether a tool may run.
- **The authority** is the control plane. It is where an org enrolls agents,
  writes their configuration, publishes and reviews tools, and reads what the
  agents did. The console is its web UI.

## The pieces

| Term | What it is |
|---|---|
| Object | Anything the agent can act on or through: a tool, a channel, the model provider, a workspace. Each has an id such as `tool:weather`. |
| Tool | An object the model decides to invoke. It ships as a package: a `manifest.toml` and a script. |
| Capability | A signed token that authorizes one operation on one resource. The agent holds none of its own; the kernel hands one out per call and the tool verifies it before doing anything. |
| Roster | The list of objects an agent's configuration admits (`[[object]]` entries in `objectsystem.toml`). An object with no entry does not exist for that agent. |
| Adoption | A tool's manifest proposes capabilities and environment names. The roster entry adopts them as written (`adopt = "manifest"`) or states its own (`adopt = "inline"`). The roster always has the last word. |
| Exposure label | A mark a session picks up from what it has touched, such as `untrusted_input` after reading a web page. Labels only accumulate. |
| Conferring / precluding | A capability confers labels onto the session when used, and is refused when the session already carries a label that precludes it. |
| Registry and channel | Where tool packages are published. A package lands on the `provisional` channel and a reviewer promotes it to `blessed`. |
| Publisher tier | Which signing keys an agent trusts, and what label their tools confer. Unreviewed tools confer `provisional`. |

## What happens on one tool call

1. The model asks to call a tool.
2. The kernel looks up the capability the roster adopted for that tool and
   operation. If the session already carries one of its precluding labels,
   the call is refused and the tool never starts.
3. The kernel adds the capability's conferring labels to the session, narrows
   the capability to this call's arguments, gives it a short expiry, and
   starts the tool's process with the environment the roster adopted and the
   network and file access its manifest declares.
4. The tool verifies the capability against the authority's public key before
   its handler runs, does its work, and returns one result.
5. The call, the decision and the labels are written to the audit log, which
   an enrolled agent uploads to the authority.

## Why this shape

The classic failure of an agent is that text it read tells it to do something
with data it holds. Hessra does not ask the model to resist that. A tool that
returns text written by outsiders is a **source** and confers
`untrusted_input`. A tool that can move data out is a **sink** and is
precluded by `untrusted_input`. Once a session has read untrusted text, its
sinks are refused for the rest of that session, whatever the model decides.

You can see it with two public tools and the built-in file writer:

- "Get the weather for 40.7, -74.0 and write it to a file" runs end to end.
  `weather` returns machine data and is neutral.
- "Get the top Hacker News stories and write them to a file" stops at the
  write. `hn_top` is a source.

## What always holds

These are true of every agent, whatever its policy says.

1. The agent holds no capability of its own. One is issued per call, narrowed
   to that call, and short-lived (five minutes unless the policy says
   otherwise).
2. An object with no roster entry does not exist for the agent. A tool no
   entry names is never shown to the model.
3. Nothing is issued that the roster did not adopt. A manifest proposes; it
   cannot add a capability or an environment name to a deployment.
4. A precluded call is refused before the tool's process starts. What the
   model wants does not enter into it.
5. Labels only accumulate. Nothing a tool or a policy does removes one from a
   session; a new session starts without them.
6. A tool verifies its capability before its handler runs.
7. A manifest cannot lower the label its publisher tier confers. Review is
   the only way an unreviewed tool stops conferring `provisional`.
8. No call waits on the authority. The kernel decides on the machine, from
   what the agent already holds. What it holds for a registry tool runs out
   if the authority stays unreachable: see `hessra-agent docs
   operating-agents`.
9. Every call and every decision is written to the audit log, refused calls
   included.

## What you do with it

1. Install the agent and enroll it with your org (`hessra-agent login`).
2. Add tools to it from a registry, in the console.
3. Build your own tools from a short spec, test them locally, publish them to
   your org's registry, and have a reviewer bless them.

`hessra-agent docs quickstart` walks through all three. After that, by job:

- Build a tool: `hessra-agent docs tool-authoring`
- Write policy: `hessra-agent docs writing-policy`
- Deploy and operate agents: `hessra-agent docs operating-agents`
- Run a registry: `hessra-agent docs registries`
- Read an error: `hessra-agent docs troubleshooting`
