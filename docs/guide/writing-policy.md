# Writing policy

The policy is one file, `objectsystem.toml`. It says which objects an agent
has (the roster), what each may do (capability rows), and which signing keys
it trusts (publisher tiers). In an org the console writes this file and the
authority signs it; this page is for reading what the console wrote, and for
writing one by hand in local development.

`hessra-agent docs policy` prints the built-in default with every section
commented. `hessra-agent schema objectsystem` prints the grammar. This page
explains the parts a policy author decides.

## Which file is in force

The agent uses the first of these that exists. Nothing is merged.

1. The path given with `--policy <path>`. With this flag, it is the only
   candidate.
2. `./objectsystem.toml` in the directory the agent is started from.
3. The agent's issued policy: `~/.hessra/agents/<name>/objectsystem.toml`
   (`~/.hessra/objectsystem.toml` when no agent is enrolled).
4. The built-in default.

A file that exists and does not parse or validate stops the agent with
`Failed to load ObjectSystem policy`. It does not fall through to the next.

A `./objectsystem.toml` in the working directory overrides an enrolled
agent's issued policy, and the agent says so at start ("the issued config is
not in force"). That is what you want while developing a tool and not what
you want on a deployed agent.

To see what the agent actually resolved, run `hessra-agent tools`, or read
the snapshot it writes at every start:
`<project>/.hessra/agents/<name>/resolved-objectsystem.toml`
(`<project>/.hessra/resolved-objectsystem.toml` when no agent is enrolled).
The snapshot lists each object's adopted rows, the rows it dropped, and the
objects it refused, with the reason.

## The shape of the file

```toml
# Publisher tiers: which keys are trusted, and what their tools confer.
[[publisher_tier]]
name = "trusted"
confers = []
keys = ["builtin"]

[[publisher_tier]]
name = "provisional"
confers = ["provisional"]
keys = ["file:dev-publisher.key"]

# The roster: one entry per object the agent has.
[[object]]
id = "tool:web-fetch"
adopt = "manifest"

[[object]]
id = "tool:write-file"
adopt = "inline"

[[object.capability]]
resource = "filesystem:output"
operation = "write"
precluding = ["untrusted_input", "provisional"]
```

| Table | What it holds |
|---|---|
| `[[object]]` | The roster. An object with no entry does not exist for the agent. |
| `[[object.capability]]` | A capability row of an `adopt = "inline"` entry. |
| `[object.settings]` | Settings one object reads, such as a model name. Never a credential. |
| `[object.classify]` | How a tool's members are sorted into classes. See Classes. |
| `[[publisher_tier]]` | Signing keys and the labels their tools confer. |
| `[[compound_exposure]]` | A label that exists only when several others are all present. |
| `[[agent]]` | `id` and `initial_exposure`: labels a session of that agent starts with. |
| `[registry]` | `endpoints`: where `hessra-agent fetch` and `update` look for packages. Listing an endpoint trusts nothing; the signing key decides. |
| `config.*` | The header of a policy issued by an authority (agent, version). Leave it out of a file you write by hand. |

A few timing keys at the top of the file set how long an issued capability
and a session's exposure record stay valid. The defaults suit nearly every
deployment; the commented default policy documents each one.

## Roster entries

```toml
[[object]]
id = "tool:github-issue-read"   # must equal the manifest's object_id
adopt = "manifest"
source = "registry"             # optional: where to fetch the package
```

| Key | Meaning |
|---|---|
| `id` | The object id: `tool:<slug>`, `llm:anthropic`, `channel:discord`, and so on. |
| `adopt` | `"manifest"`, `"inline"` or `"file:<path>"`. Required. See Adoption. |
| `source` | `"registry"` (look the id up through `[registry] endpoints`) or the path or URL of one `.package.tar.gz`. Tools only. Naming a source trusts nothing. |
| `invoker` | `"model"` (the default: the model may call it) or `"harness"` (only the runtime does). |
| `env` | Environment names passed to the tool. Only with `adopt = "inline"`. |

## Adoption

A tool's manifest proposes capability rows and environment names. The roster
entry decides what is taken.

| | `adopt = "manifest"` | `adopt = "inline"` | `adopt = "file:<path>"` |
|---|---|---|---|
| Capability rows | The manifest's, unchanged | The entry's `[[object.capability]]` blocks | The `[[capability]]` blocks of the file at `<path>` |
| Labels on each row | The manifest's | The entry's | The file's |
| Environment names | The manifest's `env` | The entry's `env`; none if it lists none | The file's `env` |

Three things hold in every mode.

- **Permissions come from the manifest.** The hosts a tool may reach and the
  paths it may read or write are the manifest's `[tool.permissions]`. A
  roster entry cannot widen or narrow them. Narrow them by publishing a
  different manifest.
- **The publisher tier's labels are added to every row.** An inline row that
  lists `conferring = []` still confers `provisional` when the package is
  signed by a provisional-tier key.
- **Only rows the entry adopts are issued.** A row the manifest declares and
  the entry leaves out is dropped: calls to it are refused. An inline entry
  with no rows admits the object and refuses every call to it.

An inline row for something the manifest does not declare is issued with a
note when the object is signed locally. For a registry package on an enrolled
agent it is refused: `is adopted by the roster but not declared by the
manifest`. A roster can narrow what a package asked for, not add to it.

Adoption is not stored. The agent reads the manifest again at every start, so
under `adopt = "manifest"` a newly published version's rows and labels take
effect at the next `hessra-agent update`. Under `inline`, the entry keeps its
own rows whatever the manifest becomes. Choose `manifest` to follow the
publisher and `inline` when the deployment's labels must not change without
someone editing the policy.

`[[object.capability]]` or `env` on an entry that is not `adopt = "inline"`
is an error at load.

## Capability rows

```toml
[[object.capability]]
resource = "tool:github-issue-read"
operation = "invoke"
conferring = ["untrusted_input"]
precluding = []
```

| Key | Meaning |
|---|---|
| `resource`, `operation` | What the row authorizes. For a simple tool, its own id and `invoke`. |
| `conferring` | Labels added to the session when the capability is issued. |
| `precluding` | Labels that, if the session already carries one, refuse the call. |
| `class` | Which class of members the row serves. See Classes. |
| `expose` | `{ name, description }`: show one member to the model as its own tool. See Classes. |
| `carry`, `carry_from` | For workspace rows only. See `hessra-agent docs operating-agents`. |

## Labels

There is no table that declares labels. A label exists because a row, a tier
or an `[[agent]]` entry names it. Two have meaning to the runtime:

- `untrusted_input`: by convention, the session has read text written by
  outsiders. Built-in tools that fetch such text confer it.
- `provisional`: the session used a tool no reviewer has blessed.

Anything else is yours: `customer_data`, `credentials:local`, whatever the
deployment needs to keep apart.

A source confers a label and a sink is precluded by it:

```toml
[[object]]
id = "tool:hn-top"
adopt = "inline"

[[object.capability]]
resource = "tool:hn-top"
operation = "invoke"
conferring = ["untrusted_input"]      # a source

[[object]]
id = "tool:post-message"
adopt = "inline"

[[object.capability]]
resource = "tool:post-message"
operation = "invoke"
precluding = ["untrusted_input", "provisional"]   # a sink
```

Labels only accumulate. No key removes one from a session. The only way out
is a new session (`/new` in the terminal).

### A label for a combination

Sometimes neither of two labels is a problem alone and the pair is. Declare
the combination, then preclude on its name, which is the members sorted and
joined with `&`:

```toml
[[compound_exposure]]
labels = ["credentials:local", "untrusted_input"]

[[object.capability]]
resource = "tool:post-message"
operation = "invoke"
precluding = ["credentials:local&untrusted_input"]
```

A row cannot confer a combination; the runtime adds it when the session holds
every member.

The policy loader does not check `precluding` names. A combination written
with its members out of sorted order, or one no `[[compound_exposure]]`
declares, is accepted and never fires. Check the spelling against the
`[[compound_exposure]]` block: members sorted, joined with `&`, no spaces.

## Publisher tiers

A tier is a list of signing keys and the labels their tools confer.

```toml
[[publisher_tier]]
name = "trusted"
confers = []
keys = ["builtin", "<a registry's publisher key>"]

[[publisher_tier]]
name = "provisional"
confers = ["provisional"]
keys = ["file:dev-publisher.key"]
```

| Key form | Meaning |
|---|---|
| `"builtin"` | The tools compiled into the agent. |
| `"file:<path>"` | A local key, created on first use, relative to `~/.hessra`. The first one listed signs tools loaded from a local folder. |
| anything else | A public key, such as a registry's publisher key. |

A tool signed by a key in no tier is refused:
`registration cap not signed by a configured publisher`. A policy with no
tiers loads no tools at all; there is no built-in fallback.

A tier's `confers` is a floor. It is added to every row of every tool the
tier's keys signed, in every adoption mode, and no roster entry can remove
it. The way to stop a tool conferring `provisional` is to have it signed by
a trusted-tier key, which is what blessing a package does. See
`hessra-agent docs registries`.

In an org, the console writes the tiers: the publisher keys of the registries
a configuration holds go in `trusted`, and the org's own provisional keys go
in `provisional`.

## Classes

A package can serve many members of one kind: the channels of a Slack
workspace, the repositories of an account. Its manifest declares the kind
(`[tool.resource]`); the roster sorts the members into classes and gives each
class its own rows.

```toml
[[object]]
id = "tool:slack"
adopt = "inline"

[object.classify]
default = "other"

[[object.classify.member]]
class = "internal"
ids = ["C0123ABCDE", "C0456FGHIJ"]

[[object.classify.member]]
class = "announcements"
ids = ["C0789KLMNO"]

[[object.capability]]
resource = "slack:channel"
operation = "read"
class = "internal"

[[object.capability]]
resource = "slack:channel"
operation = "post"
class = "announcements"
precluding = ["untrusted_input", "provisional"]
expose = { name = "post_announcement", description = "Post to #announcements." }
```

- A row never names a member. Members are named under `[object.classify]`,
  and the model names one per call in the tool's arguments.
- A class with no row for an operation refuses it. The `default` class, where
  every unlisted member lands, refuses everything unless a row names it.
- `expose` on a row whose class has exactly one member shows the model a tool
  of that name, bound to that member.
- Give every member row a class or none of them. Mixing the two is an error
  at load.
- A manifest may not carry `class` or `expose`. Naming members is the
  deployment's decision; a package that tries is refused when it is admitted.

`hessra-agent members` lists the members a package has discovered and the
class the roster gives each.

## Object settings

```toml
[[object]]
id = "llm:anthropic"
adopt = "manifest"

[object.settings]
model = "claude-sonnet-5-5"
```

Each object decides which settings it takes; one that takes none refuses the
table. Settings never hold a credential. The model key comes from the
machine (see `hessra-agent docs operating-agents`), and a tool's credential
from an adopted environment name (see `hessra-agent docs tool-authoring`).

## Do not

- **Do not put a source and a sink in one row.** A row that confers a label
  and is precluded by the same label works once per session. The loader does
  not catch this in a roster; `hessra-agent tool lint` catches it in a
  manifest.
- **Do not preclude `untrusted_input` on an `llm:` entry.** Every session
  that reads anything from outside could then never call the model again. The
  agent warns at start, and refuses to start when the session would begin in
  that state.
- **Do not leave `./objectsystem.toml` in a deployed agent's working
  directory.** It overrides the issued policy.
- **Do not move the local development key into a tier that confers nothing**
  unless you mean every locally built tool to be fully trusted. The agent
  notes it at start.
- **Do not put `conferring` on a `session:router` row.** It is discarded,
  with a warning. A session's starting labels go in `[[agent]]
  initial_exposure`.

## Errors at load

| Message | Cause |
|---|---|
| `duplicate roster entry for "<id>"` | Two `[[object]]` entries with one id. |
| `unknown adopt mode "..."` | `adopt` is not `manifest`, `inline` or `file:<path>`. |
| `[[object.capability]] blocks require adopt = "inline"` | Rows on an entry in another mode. |
| `env requires adopt = "inline"` | `env` on an entry in another mode. |
| `source must be "registry" or the package's .package.tar.gz URL/path` | Another value in `source`. |
| `names class "..." but the entry has no [object.classify]` | A classed row without a classifier. |
| `names class "...", which [object.classify] never produces` | A row for a class no member or rule lands in. |
| `rows mix classed and classless` | See Classes. |
| `unknown field ...` | A key the table does not have. Every table is closed, so a misspelled key stops the load; it is never ignored. |

Errors that name one object, such as `ONBOARDING DENIED`, are covered in
`hessra-agent docs troubleshooting`.
