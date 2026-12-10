# Running a registry

A registry is where an org publishes tool packages and where its agents
fetch them. This page covers the whole path: create a registry, publish,
review, bless, put a tool on an agent, and take one back.

## What a registry is

A registry belongs to one org and has a name, a visibility (private or
public), and two channels:

| Channel | Holds | Signed by |
|---|---|---|
| `provisional` | What was just published. Not reviewed. | The registry's provisional key |
| `blessed` | What a reviewer approved. | The registry's publisher key |

The author of a tool holds no signing key. The authority signs each package
when it is published and again when it is blessed, and the key that signed
it is how an agent knows which it has.

Every org is subscribed to the public registry `hessra/hessra` when it is
created by invite. An org has no registry of its own until someone creates
one.

**Create one** on the console's **Registries** page, **Create registry**:
a name (letters, digits, `-` and `_`; it appears in the address agents fetch
from), a display name, and private or public. There is no command for this.

Packages are served at:

```
<authority>/r/<org>/<registry>/<channel>/<slug>.package.tar.gz
<authority>/r/<org>/<registry>/<channel>/<slug>.package.cap.toml
```

A public registry is readable by anyone. A private one answers only the
owning org's enrolled agents; to anyone else it is a 404, so a stranger
cannot tell it exists.

## Signing in as an operator

Publishing is done as a person, not as an agent:

```sh
hessra-agent operator login https://control.hessra.net
hessra-agent operator whoami
hessra-agent operator logout
```

`operator login` sends a code to your email. The session lasts seven days
and is kept in `~/.hessra/operator.toml`. It is separate from `hessra-agent
login`, which enrolls a machine as an agent.

## Publishing

```sh
hessra-agent registry list                                  # your org's registries
hessra-agent tool publish tools/dad-joke --registry <name>
```

`tool publish` takes a tool directory or a `.package.tar.gz`. It prints the
head of the manifest (the tool, its version, the hosts it may reach, its
environment names and its capability rows), uploads the package, and reports
what the authority signed. `--registry` may be left out when the org has
exactly one.

- **A publish always lands on `provisional`.** Nothing is published straight
  to `blessed`.
- **Publishing again replaces** the package on that channel. The earlier one
  is kept as history, marked superseded.
- **Versions are not enforced.** The authority does not compare `version`
  with the one before, and an agent decides whether it has the current
  package by its digest. Bump `version` anyway, every time: it is what a
  reviewer and the console show, and what an agent prints when it updates.
- The package holds `manifest.toml`, the entry script and what it imports.
  Tests, `.git` and `node_modules` are left out; a `.hessraignore` file
  leaves out more. `hessra-agent tool pack <dir>` writes the same package to
  a file if you want to look at it or upload it in the console (**Publish a
  tool** on the registry's page).

A manifest that tries to decide what belongs to the deployment is refused at
publish. A row may not carry `class`, `expose` or `invoker`; those are the
roster's to write. See `hessra-agent docs writing-policy`.

## Review and bless

A provisional package works, with a cost: any session that uses it picks up
the label `provisional`, and every sink that precludes `provisional` is
refused for the rest of that session. Blessing removes the label.

In the console, open the package from the registry's **Tools** tab and
choose **Review and bless**. The review shows what changed against the
current blessed version, the two manifests side by side, and a summary: what
it runs as, the environment names it wants, the hosts it may reach, and each
capability row with the labels it adds and the labels it is refused under.

From a terminal:

```sh
hessra-agent tool bless dad-joke --registry <name>
```

It prints the provisional manifest beside the blessed one and asks before
signing. `--yes` skips the question.

What blessing does and does not say:

- **The signature covers the manifest, not the code.** The manifest fixes
  the hosts the tool may reach, the paths it may touch and the environment
  names it sees, and the runtime enforces those. What the code does inside
  those limits is for the reviewer to read. Both the console and the command
  say so before you sign.
- **Any operator of the org may bless**, including the one who published.
  Having a second person review is a practice the org keeps, not something
  the authority enforces.
- **Blessing copies, it does not move.** The provisional package stays where
  it is.

After a bless, agents whose roster names the tool pick up the blessed copy
at their next `hessra-agent update`, and it stops conferring `provisional`.

## How an agent tells the two apart

By the key that signed the package, not by where it came from. A
configuration issued by the authority carries two publisher tiers:

| Tier | Keys | Confers |
|---|---|---|
| `trusted` | The built-in tools, and the publisher keys of the registries the configuration holds | nothing |
| `provisional` | The provisional keys of the org's own registries | `provisional` |

A package signed by a key in neither tier is refused:
`registration cap not signed by a configured publisher`.

An org's own agents hold both channels of its registries and look in
`blessed` first. An agent of an org that subscribed to someone else's
registry holds only its blessed channel and its publisher key: unreviewed
packages of another org cannot be loaded at all.

## Putting a tool on an agent

1. **Make the registry available.** An org's own registries always are.
   For another org's public registry, **Browse public registries** on the
   Registries page, then **Subscribe**. Subscribing changes no agent.
2. **Add the tool.** On the package's page, under **Use it**, choose an
   agent type or one agent. This writes a roster entry and, if the
   configuration did not already hold the registry, adds the registry's
   address and key to it.
3. **Issue the configuration**: **Roll out** on a type, **Issue config** on
   an agent.
4. **Apply it** on the machine: `hessra-agent update`.

The roster entry the console writes is:

```toml
[[object]]
id = "tool:dad-joke"
adopt = "manifest"
source = "registry"
```

`source = "registry"` says to look the tool up in the registries the
configuration lists. It trusts nothing by itself.

`hessra-agent fetch tool:<slug>` fetches one package by hand. The roster
must already name it.

## Looking

```sh
hessra-agent registry list
hessra-agent registry packages <name>
hessra-agent registry packages <name> --channel blessed
```

`packages` shows every row with its channel, status (active, superseded,
delisted), version and when it was published. The console's Registries page
shows the same, with who uses each registry.

## Taking a tool back

**Delist** removes a package from one channel:

```sh
hessra-agent tool delist dad-joke --channel blessed --registry <name>
```

Agents keep what they have installed until their next `update`, which finds
the package gone, moves the installed copy aside, and leaves the roster
entry naming a tool that is not there. The tool then no longer loads.

Delisting `blessed` while a provisional package of the same tool is still
active does not remove the tool from your own agents. They fall back to the
provisional copy, which confers `provisional`. To withdraw a tool entirely,
delist both channels or archive it.

**Archive** stops a tool on every channel and removes it from the lists. It
is done in the console, and asks for a code sent to your email. An archived
tool can be restored; publishing to it while archived is refused.

**Rotating a key** (the registry's **Keys** tab) reissues configurations
with the new key. A package signed by the old key stops validating once an
agent applies the new configuration, so publish or bless again afterwards.

## Do not

- **Do not rely on the provisional channel being private** in a public
  registry. Its address is fetchable by anyone who knows it. Other orgs'
  agents cannot load what is there, but they can read it.
- **Do not bless on the strength of the manifest alone.** Read the code.
- **Do not reuse a version number.** Nothing refuses it, and nobody can then
  tell two packages apart by looking.
- **Do not delist one channel and assume the tool is gone.** See above.
- **Do not unsubscribe from or archive a registry agents still hold.** It is
  refused, naming each agent type and agent; remove it from those first.

## Errors

| Message | Cause |
|---|---|
| `no operator session; run hessra-agent operator login <authority-url> first` | Not signed in, or the session ran out. |
| `org <org> has no registries; create one on the console's Registries page` | Publish with no registry to publish to. |
| `--registry is required; org <org> has N` | More than one registry and none named. |
| `publish lands on the provisional channel; bless promotes it` | A publish that named another channel. |
| `nothing is on the provisional channel for <slug>` | Bless with nothing published. |
| `<slug> is archived in <registry>; restore it before publishing to it` | Publish to an archived tool. |
| `only tool: objects can be packaged` | The manifest's object id is not `tool:<slug>`. |
| `registration cap not signed by a configured publisher` | On the agent: the package's signing key is in no tier of its configuration. |
