# Contributing

## Shape

- **One package per upstream instance.** A leaf does one thing against one upstream. An app (`[[expose]]` in the spec) is several model-facing tools over one object id and one credential, each its own operation with its own `[[capability]]` row; a read and a write of the same service are two operations of one package. Needs hessra-agent 0.8.0.
- **A source and a sink never share a row.** The exposure check is per row, so a row that confers `untrusted_input` and one precluded by it are two rows, never one. A `source` returns text authored elsewhere and confers `untrusted_input`; a `sink` acts on the world and is precluded by `untrusted_input` and `provisional`; `neutral` returns machine data and carries one bare row. Choose in the spec, per operation; the factory emits the rows.
- **One host.** `[tool.permissions] net` names one upstream and the agent pins the process to it. That is why `weather` takes coordinates instead of a place name (geocoding is a second host) and why `wiki_summary` is English only (another language is another host).
- **A package that fronts a class names the class, not its members.** When the thing a tool acts on is one of many (a Slack channel, a repository, a mailbox) and the deployment should choose which, give the spec a `[resource]`: the class (`slack:channel`) and the argument that designates the member (`channel`). The factory emits that operation's row at the class and tells the SDK to verify the class and the member; an operation with `member = false` has its row at the object id and takes none. The roster classes members (`[object.classify]`). The manifest never lists a member, because the publisher cannot know them. One class per package and one member argument; a tool that must sort its arguments into several classes is written in Rust against the harness traits.
- **A package that fronts a class may list its members.** `[resource] discover = { operation = "list", facts = [...] }` names the `member = false` operation whose result lists the members and the facts it reports per member. The handler returns JSON with a top-level `members` array of `{ "id", "name"?, "facts"?: { fact: bool | string } }`; other keys are the model's. The agent runs that operation itself and keeps ids, names and the declared facts for the operator's console; nothing listed reaches the model. Declare only facts the upstream states (Slack's `is_private`), never text members write (a topic), and report a fact only when the upstream stated it for that member: never fill one in. An absent fact matches no rule, which is the safe answer; a filled-in `false` puts the member in whatever class `false` names. Needs hessra-agent 0.11.0.
- **A package that lists its members may propose starter classes.** `[resource.starter]` names classes keyed on the declared facts (`when = { is_shared = true }`) or on a name prefix, each with the member operations it should have rows for, and an optional default. It is a proposal the console offers when an org adds the package; the agent never reads it, and labels stay the manifest's rows. Propose reads by class and leave posting to a class the operator names: a publisher knows which facts the upstream states, not which channels an org trusts as a sink. Needs hessra-agent 0.11.0.
- **The three single-tool Slack packages stay as the one-class examples** until orgs have moved their rosters to `slack`; [docs/slack.md](docs/slack.md) has the steps. They leave the repo when they are delisted.

## Files

- `specs/<slug>.toml` is the source of truth. `just new <slug>` derives `tools/<slug>/`; `just regen <slug>` re-derives after a spec change and keeps `handler.ts`.
- `tools/<slug>/handler.ts` is the hand-written file of a leaf. An app has `tools/<slug>/handlers/<operation>.ts` per operation, `handlers/lib.ts` for what they share (the upstream, the credential) and `handlers/replay_test.ts` for the record/replay harness; `regen` keeps everything under `handlers/`. `tool.ts` and `manifest.toml` are derived; do not edit them.
- `tools/<slug>/handler_test.ts` (or `handlers/<operation>_test.ts`) starts derived and grows by hand: add a `Deno.test` per case, each with its own `context(...)` and fixture. Keep the hand-added cases in git.
- `tools/<slug>/fixtures/*.json` (or `fixtures/<operation>/*.json` for an app) are recorded upstream responses. Pick small subjects so they stay small, and read them before committing: nothing private, nothing larger than it needs to be. A fixture written by hand (because the upstream needs a credential nobody had at the time) says so at the top of the test file; replace it with a recording when one is possible. A test's header names any variables recording needs beyond the credential (the Slack tests take `SLACK_RECORD_CHANNEL` and `SLACK_RECORD_OTHER_CHANNEL`, and rewrite the workspace's ids to placeholders before the fixture is written); a case no single workspace can produce (a second page, a missing scope) is marked hand-written in the test and is left alone by `RECORD=1`.
- `docs/<slug>.md` says what the tool does, its inputs, its exposure and why, an example prompt, and the upstream's terms.

## Before a pull request

```sh
just check
```

runs `hessra-agent tool lint` on every package, the format check, every fixture replay offline, and the vocabulary check.

## Publishing

- `just login` once per machine: an email code to an operator address of the `hessra` org; the session lasts seven days and lives under `$HOME/.hessra`.
- The author runs `just publish <slug>`. It packs, prints the manifest head, and uploads to the provisional channel.
- A reviewer, in their own session, runs `just bless <slug>` and reads the incoming manifest beside the current blessed one before answering; the signature says a person read it.
- `just verify-published <slug> blessed` checks what the registry serves against its cap file and the local `manifest.toml`.

Nobody uses the authority host or the `admin` CLI for this.

## Vocabulary

- Never OAuth's verb for handing out access (the word `just vocabulary` greps for); say capability, issue, adopt, authorize.
- Never "owner" or "holder" for a principal; say the org, the operator, the agent.
- Avoid "scope"; say what is pinned, adopted or precluded.
- No emojis in docs, code or commit messages.
