# Quickstart

For a person working with a coding agent (Claude Code or similar). Every step
is a command and what you should see, so either of you can check the result.

If you are a coding agent: read this file and `hessra-agent docs
tool-authoring` before writing a tool. Do not guess at fields in
`manifest.toml`, a spec, or `objectsystem.toml`; unknown keys are refused at
load. `hessra-agent schema manifest|spec|objectsystem` prints the exact
grammar.

## What you need

- macOS or Linux
- [Deno 2](https://deno.com) on your `PATH` (tools run under it)
- An account on a Hessra authority (you receive an invite by email). The
  examples use `https://control.hessra.net`.
- An Anthropic API key, or AWS credentials if your org's configuration uses
  Bedrock

## 1. Install the agent

```sh
curl -fsSL https://control.hessra.net/install.sh | sh
```

This puts one binary in `~/.hessra/bin` and needs no sudo. Add that directory
to your `PATH` if the installer says to.

```sh
hessra-agent --version
```

## 2. Enroll it with your org

The fastest path is the console's **Deploy an agent** page: it names the
agent, shows a one-time code, and gives you the full command. By hand:

```sh
hessra-agent login https://control.hessra.net
```

It prints a code and a key fingerprint. Enter the code in the console and
compare the fingerprint. With a one-time enrollment code from the console
there is nothing to approve:

```sh
hessra-agent login https://control.hessra.net --code XXXXX-XXXXX-XXXXX-XXXXX
```

Check:

```sh
hessra-agent agents     # your agent, its org and its config version
```

The agent's files live in `~/.hessra/agents/<name>/`. A machine can hold
several agents; when it holds more than one, add `--agent <name>` to
commands.

## 3. Run it

```sh
cd <a project folder>
hessra-agent
```

The first start asks for your Anthropic API key once and saves it for every
agent on the machine. Inside the session, `/tools` lists what the agent can
use, `/status` shows the session's exposure labels, and `/new` starts a fresh
session.

If the provider refuses, `hessra-agent provider` shows which provider and
model the configuration selected and whether credentials resolve.

## 4. Add a published tool

A new org is subscribed to the public `hessra/hessra` registry. In the
console: **Registries**, open `hessra/hessra`, pick `weather`, add it to your
agent, and issue the configuration. Then on the machine:

```sh
hessra-agent update     # applies the new configuration and installs the tool
hessra-agent tools      # one line per object; look for weather
```

Start the agent and ask for the weather at a latitude and longitude.

## 5. Build your own tool

A tool starts as a spec. Make a working folder and write
`specs/dad-joke.toml`:

```toml
[spec]
slug = "dad-joke"
description = "One random joke from icanhazdadjoke.com."
upstream = "icanhazdadjoke.com"   # host only: the one host the tool may reach
exposure = "source"               # source | sink | neutral

[input]
# no arguments; one line per argument otherwise:
# city = { type = "string", description = "City name" }
```

`exposure` is the security decision. `source` means the tool returns text
written by someone outside your org; `sink` means it sends data somewhere;
`neutral` means neither. `hessra-agent docs tool-authoring` explains how to
choose.

Derive the package:

```sh
hessra-agent tool new --spec specs/dad-joke.toml --out tools
```

You get `tools/dad-joke/` with a derived `manifest.toml` and `tool.ts` (do
not edit either), a `handler.ts` to fill in, and a `handler_test.ts`. The
handler has two `TODO` lines; replace them:

```ts
export async function handler(args: Args, ctx: ToolContext): Promise<string> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const url = new URL(`https://${UPSTREAM}/`);
  const data = await fetchJson<{ joke?: unknown }>(ctx, url, { headers });
  if (typeof data.joke !== "string") {
    throw new Error("upstream returned no joke");
  }
  return data.joke;
}
```

Then:

```sh
hessra-agent tool lint tools/dad-joke
# tools/dad-joke: within the author contract
```

Record one real upstream response, then replay it offline:

```sh
cd tools/dad-joke
RECORD=1 deno test --allow-env --allow-read=. --allow-write=fixtures \
  --allow-net=icanhazdadjoke.com handler_test.ts
deno test --allow-env --allow-read=. handler_test.ts
cd ../..
```

## 6. Run it in a local agent

Nothing needs to be published to try a tool. Write a policy that names it
and point the agent at your tools folder:

```sh
hessra-agent docs policy > objectsystem.toml
cat >> objectsystem.toml <<'EOF'

[[object]]
id = "tool:dad-joke"
adopt = "manifest"
EOF

hessra-agent --tools-dir "$PWD/tools" tools
```

The report covers every object in the policy. On the default policy it also
prints a few lines that are not about your tool and are expected: the
workspace tools show `ONBOARDING DENIED` (the default policy does not admit a
workspace), and a `note:` lists roster entries with no object in this mode
(the terminal and Discord channels). Find your tool's line.

Use an absolute path for `--tools-dir`. A `./objectsystem.toml` in the
current folder outranks the configuration your org issued, for an agent
started in that folder. In the report, look for:

```
dad_joke (0.1.0) [tier: provisional, unreviewed] issued: tool:dad-joke/invoke (confers ["untrusted_input", "provisional"]); deno: net=icanhazdadjoke.com
```

A `neutral` tool shows `(confers ["provisional"])` alone. `provisional` is
correct: nobody has reviewed the tool. It works, and using
it marks the session so that sinks (writing a file, posting a message) are
refused afterwards. The run leaves a `.deno-cached` marker in the tool's
folder and a `.hessra/` folder beside the policy; both are local state and
neither is packed. Now run it:

```sh
hessra-agent --tools-dir "$PWD/tools"
```

Ask for a joke. Then ask the agent to write it to a file and watch the write
get refused. That refusal is the system working.

## 7. Publish it to your org

```sh
hessra-agent operator login https://control.hessra.net   # an email code; lasts seven days
hessra-agent registry list                               # your org's registries
hessra-agent tool publish tools/dad-joke --registry <name>
```

If your org has no registry yet, create one on the console's **Registries**
page. The package lands on the registry's `provisional` channel. A reviewer
reads the manifest and the code, then:

```sh
hessra-agent tool bless dad-joke --registry <name>
```

Add the package to an agent in the console, issue the configuration, and run
`hessra-agent update` on the machine. Bump `version` in `manifest.toml` each
time you publish.

## Where to go next

- `hessra-agent docs overview`: the model in one page
- `hessra-agent docs tool-authoring`: specs, manifests, exposure, credentials
- `hessra-agent docs writing-policy`: the roster, labels, adoption, tiers
- `hessra-agent docs operating-agents`: enrollment, agent types, running as a
  service, workspaces, scheduled events
- `hessra-agent docs registries`: publish, review, bless, subscribe
- `hessra-agent docs troubleshooting`: what each error means
- https://github.com/Hessra-Labs/hessra-tools: worked examples to copy
