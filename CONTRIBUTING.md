# Contributing

## Shape

- **One operation per leaf.** A tool does one thing against one upstream. A read and a write of the same service are two packages, two manifests, two roster entries.
- **A source and a sink never share an object.** The tool is the attenuator while it holds the credential: with one exposure row per object, the precluding check cannot tell the halves apart. A `source` returns text authored elsewhere and confers `untrusted_input`; a `sink` acts on the world and is precluded by `untrusted_input` and `provisional`; `neutral` returns machine data and carries one bare row. Choose in the spec; the factory emits the row.
- **One host.** `[tool.permissions] net` names one upstream and the agent pins the process to it. That is why `weather` takes coordinates instead of a place name (geocoding is a second host) and why `wiki_summary` is English only (another language is another host).

## Files

- `specs/<slug>.toml` is the source of truth. `just new <slug>` derives `tools/<slug>/`; `just regen <slug>` re-derives after a spec change and keeps `handler.ts`.
- `tools/<slug>/handler.ts` is the only hand-written file in a package. `tool.ts` and `manifest.toml` are derived; do not edit them.
- `tools/<slug>/handler_test.ts` starts derived and grows by hand: add a `Deno.test` per case, each with its own `context("<case>")` and fixture. Keep the hand-added cases in git; an older agent's `regen` re-derives this file.
- `tools/<slug>/fixtures/*.json` are recorded upstream responses. Pick small subjects so they stay small, and read them before committing: nothing private, nothing larger than it needs to be.
- `docs/<slug>.md` says what the tool does, its inputs, its exposure and why, an example prompt, and the upstream's terms.

## Before a pull request

```sh
just check
```

runs `hessra-agent tool lint` on every package, the format check, every fixture replay offline, and the vocabulary check.

## Vocabulary

- Never OAuth's verb for handing out access (the word `just vocabulary` greps for); say capability, issue, adopt, authorize.
- Never "owner" or "holder" for a principal; say the org, the operator, the agent.
- Avoid "scope"; say what is pinned, adopted or precluded.
- No emojis in docs, code or commit messages.
