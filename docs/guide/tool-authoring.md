# Building tools

The reference for writing a tool that runs under hessra-agent. Read
`hessra-agent docs overview` first if the terms are new. Worked examples live
at https://github.com/Hessra-Labs/hessra-tools.

## The model in five sentences

A tool is a directory with a `manifest.toml` and a single Deno entry script.
The agent holds no capabilities of its own: for each call, the kernel checks
the session's exposure, hands the tool a short-lived capability narrowed to
that call, and the tool verifies it before its handler runs. The manifest
only **proposes** capabilities and environment names; the agent's roster
adopts them or states its own. Its permissions (which host it may reach, which
paths it may read) are not negotiable by the roster: they are what a reviewer
reads and what the process is started with. Your tool code never reads or
reasons about exposure: the decision was made before your handler was called.
So the design work is the declarations, and the mechanics are generated.

## The loop

```sh
hessra-agent tool new --spec <spec.toml> --out tools   # derive the package
$EDITOR tools/<slug>/handler.ts                        # the one hand-written file
hessra-agent tool lint tools/<slug>                    # check the author contract
hessra-agent tool pack tools/<slug>                    # build <slug>.package.tar.gz
hessra-agent tool publish tools/<slug> --registry <name>
```

`tool new --force` re-derives everything except `handler.ts` after a spec
change. The spec is the source of truth; `manifest.toml` and `tool.ts` are
derived and are not edited by hand, except `description` wording and
`version` in the manifest.

## Decide the exposure first

For each operation, answer two questions.

1. **Can it return text written by someone outside your org?** Fetched pages,
   messages from third parties, issue bodies, package descriptions. The line
   is authorship, not transport. If yes, it is a `source`: it confers
   `untrusted_input` on the session.
2. **Can it move session content out?** Posting a message, writing a record,
   sending a request whose body the model chose. If yes, it is a `sink`: it
   is precluded by `untrusted_input` and `provisional`.

Neither is `neutral` (machine data in, nothing out: a weather reading, a
status code). Be honest about sources. A tool marked `neutral` that returns
outsider text removes the protection for every session that uses it.

A source and a sink never share a capability row. A service you both read
and write is one package with two operations (see "Several tools in one
package"), each with its own exposure.

Exposure only accumulates. A session that used a source keeps
`untrusted_input` until the user starts a new session.

## The spec

```toml
[spec]
slug = "github-issue-read"       # object id becomes tool:<slug>; the model-facing name is the slug with _
description = "Read one GitHub issue by owner/repo/number."
upstream = "api.github.com"      # host only, no scheme or path; the one host the process may reach
secrets = ["GITHUB_TOKEN"]       # at most one environment name
exposure = "source"              # source | sink | neutral
auth = "bearer"                  # bearer | header | query; required when secrets is set
# auth_name = "X-Api-Key"        # header: the header name; query: the parameter name

[hints]                          # shown to the operator when the name is unset
GITHUB_TOKEN = "Run `gh auth token`, or create a fine-grained token."

[input]                          # the arguments; each is required unless optional = true
owner = { type = "string", description = "Repository owner" }
repo = { type = "string" }
number = { type = "integer", minimum = 1 }
```

The factory refuses: more than one secret, a generic secret name (`TOKEN`,
`API_KEY`; values are stored by name per agent), `secrets` without `auth`,
and an `upstream` with a scheme or path. `hessra-agent schema spec` prints
every field.

## What `tool new` writes

| File | Role |
|---|---|
| `manifest.toml` | Derived. Name, description, version, `object_id`, `env`, `[tool.permissions]`, `input_schema`, `[[capability]]` rows. |
| `tool.ts` | Derived entry. Calls the SDK's `runTool` with the object id and your handler. |
| `handler.ts` | Yours. `handler(args, ctx)` returns a string. |
| `handler_test.ts` | Starts derived, grows by hand. Replays `fixtures/<case>.json`; `RECORD=1` calls the upstream once and writes the fixture. |
| `.hessraignore` | What `tool pack` leaves out. Tests and `fixtures/` never ship. |
| `SPEC.toml` | A copy of the spec. |

## The author contract

`hessra-agent tool lint` enforces these and exits 1 on a finding.

- `type = "deno"`. The agent builds the command line, not you.
- Web-standard APIs and `jsr:@hessra/tool` only. No `Deno.*`, no `npm:`
  imports, no imports beyond relative files.
- One host in `[tool.permissions] net`, nothing in `read`, `write` or `run`.
  A second host is a second tool.
- At most one specific `env` name.
- One `[[capability]]` row per operation, at the tool's own object id (or at
  its class, below).
- `introduces_foreign_content` agrees with whether the row confers
  `untrusted_input`.

In the handler:

- Read the credential with `ctx.env("NAME")` and make requests with
  `ctx.fetch` or the SDK's `fetchJson(ctx, url, init)`. That is what lets the
  test replay a recorded response.
- Treat `args` as untrusted. Validate every value you use before the first
  request.
- Treat the response as untrusted too. Check that the fields you use are
  present and of the type you expect, and return only those. Do not pass an
  upstream body through whole.
- Return a string. For structured data, `JSON.stringify(value, null, 2)` of
  an object you built field by field. A field the upstream documents as
  nullable can be returned as `null`. Throw an `Error` with a plain message
  on failure; the model sees the message.
- Log with `console.error`. Standard output belongs to the protocol.

The SDK surface a handler uses is small:

```ts
interface ToolContext {
  token: string;                               // the verified capability, rarely needed
  env: (name: string) => string | undefined;   // an environment name the roster adopted
  fetch: typeof fetch;                         // the platform fetch; a test replays a recording
}

fetchJson<T>(ctx, url, init?): Promise<T>
```

`fetchJson` decodes a JSON body. On a non-2xx status it throws an `Error`
whose message is the status, method and URL (query string dropped) and the
first 200 bytes of the body. That excerpt reaches the model, which is fine
for a `source` and worth catching and rewording in a `neutral` tool.

## What the process can see

The agent starts the tool with `deno run`, flags built from
`[tool.permissions]`, and a cleared environment containing only:

- `PATH`, `HOME`, `TMPDIR`, `LANG`, `LC_ALL`
- `HESSRA_PUBLIC_KEY` and `DENO_DIR`
- the names in the manifest's `env` that the roster entry adopted

Nothing else is inherited. The process may read its own directory and reach
the one host in `net`. It is killed after 60 seconds. Modules are cached at
install, so a tool runs offline afterwards and cannot fetch new code at run
time.

## Credentials

A tool names the environment variable it needs; it never contains the value.
The operator saves the value on the machine:

```sh
gh auth token | hessra-agent secret set GITHUB_TOKEN
hessra-agent secret list        # names only, never values
```

The value reaches the tool only when the roster entry adopts the name. It
never appears in the model's context or in `args`.

## The wire protocol

The SDK handles this; you need it only to debug. The agent writes one JSON
line to the tool's standard input and closes it:

```json
{"capability_token": "<base64>", "operation": "invoke", "args": { }}
```

The tool writes one JSON line to standard output:

```json
{"result": "<string>"}
```

or `{"error": "<string>"}`. `runTool` verifies the capability against
`HESSRA_PUBLIC_KEY` for this object id and operation before your handler
runs. If verification fails the handler is never called. Do not remove,
reorder or bypass `runTool`, and keep `objectId` and `operation` in `tool.ts`
identical to `object_id` and `operation` in the manifest.

## One of many: class tools

When a tool acts on one of many things (a Slack channel, a repository) and
the deployment, not the publisher, should choose which, add a `[resource]`:

```toml
[resource]
class = "slack:channel"
member = { label = "channel", argument = "channel" }   # the [input] key naming the member
```

The capability row is then at the class. Every call names one member, and the
agent denies a call that names a member the roster has not classed. The
manifest never lists members. The member argument must be a required string
input. One class and one member argument per package.

Use a class when access to one member should not imply access to the rest:
channels of a workspace, mailboxes, private repositories. Do not use one for
a public lookup where every member is equally open (any Wikipedia article,
any public repository's metadata); plain arguments are enough. A member named
by two arguments (`owner` and `repo`) does not fit a class as it stands: take
one argument such as `owner/repo`, or leave the class out.

A class package may also list its members for the operator's console
(`discover`) and propose starter classes (`[resource.starter]`). The `slack`
package in hessra-tools is the worked example.

## Several tools in one package

`[[expose]]` blocks make one package serve several model-facing tools over
one object id and one credential, each with its own operation, description,
input and exposure:

```toml
[[expose]]
operation = "read"
description = "Recent messages from one channel."
exposure = "source"
[expose.input]
channel = { type = "string" }

[[expose]]
operation = "post"
description = "Post one message to one channel."
exposure = "sink"
[expose.input]
channel = { type = "string" }
text = { type = "string" }
```

With `[[expose]]`, `exposure` and the inputs move from `[spec]` and `[input]`
onto each block. Each tool is named `<slug with _>_<operation>`
(`github_repo_info` for slug `github-repo`, operation `info`) unless the
block sets `name`. An operation that takes no member sets `member = false`.

The derived layout differs from a single tool's:

| File | Role |
|---|---|
| `handlers/<operation>.ts` | Yours. One handler per operation. |
| `handlers/lib.ts` | Yours. What the handlers share: the upstream host and the request headers. |
| `handlers/<operation>_test.ts` | Starts derived, grows by hand. |
| `handlers/replay_test.ts` | The record and replay harness the tests share. Add shared test helpers here. |
| `fixtures/<operation>/` | Recorded responses, per operation. |

In the `hessra-agent tools` report each tool has its own line, marked
`one of N tools on tool:<slug>`.

## How a deployment admits your tool

A tool that no roster entry names is not shown to the model at all.

```toml
[[object]]
id = "tool:github-issue-read"   # must match the manifest's object_id exactly
adopt = "manifest"              # take the manifest's capabilities and env as proposed
```

`adopt = "inline"` makes the deployment the label authority. It writes its
own rows, and only what it lists is issued or passed:

```toml
[[object]]
id = "tool:github-issue-read"
adopt = "inline"
env = ["GITHUB_TOKEN"]

[[object.capability]]
resource = "tool:github-issue-read"
operation = "invoke"
conferring = ["untrusted_input"]
precluding = []
```

In an org, the console writes these entries when an operator adds a package
to an agent. For local development you write them yourself; see the
quickstart. `hessra-agent schema objectsystem` prints the full grammar.

## Review and trust

A tool published to a registry lands on the `provisional` channel. A tool
loaded from a local folder is signed with a local development key in the
provisional tier. Either way it confers `provisional` on any session that
uses it, on top of its own labels, and sinks refuse afterwards. A manifest
cannot lower that floor.

The floor is removed when a reviewer blesses the package
(`hessra-agent tool bless <slug>`), which signs it onto the registry's
`blessed` channel. The signature covers the manifest, so the reviewer also
reads the code. Plan for review; do not try to make an unreviewed tool look
trusted.

## Checklist

1. One upstream host, one credential at most.
2. Exposure chosen per operation: outsider text means `source`; moving data
   out means `sink`.
3. `args` validated before the first request.
4. Fixture recorded, read (nothing private in it), and replayed offline.
5. `hessra-agent tool lint` passes.
6. `hessra-agent tools` shows the tool with the rows you expect before you
   first use it.
7. `version` bumped before each publish.
