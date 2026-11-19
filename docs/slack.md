# slack

A Slack workspace as one package: the channels the agent's bot is a member of (`slack_channels`), recent messages from one channel (`slack_read`) and posting to one channel (`slack_post`), through one bot token. Object id `tool:slack`; it needs hessra-agent 0.8.0 or later, and 0.10.0 from version 0.2.0, which declares its listing (see [Discovery](#discovery)). The three earlier packages (`slack-channels`, `slack-read`, `slack-post`) are the same handlers as three roster entries; they stay listed as the one-class examples until orgs have migrated, and [how to migrate](#migrating-from-the-three-packages) is below.

## The exposed tools

| tool | operation | row | exposure | takes a channel |
|---|---|---|---|---|
| `slack_channels` | `list` | `tool:slack` | source | no |
| `slack_read` | `read` | `slack:channel` | source | yes |
| `slack_post` | `post` | `slack:channel` | sink | yes |

One `[[capability]]` row per operation. `slack_read` and `slack_post` serve members of the class `slack:channel` (`[tool.resource]` in the manifest): every call names one channel by id, the kernel selects the row for that channel's class, attenuates `channel = <id>` onto the activation, and the SDK verifies the same pair at the anchor before the handler runs. `slack_channels` has no member: its row is at the package itself, so the roster's classifier does not apply to it and it runs as published.

### slack_channels

No inputs. Output:

```json
{ "count": 2, "members": [ { "id": "C0123ABCDE", "name": "engineering", "facts": { "is_private": false, "is_ext_shared": false, "is_shared": false, "is_general": false }, "topic": "...", "purpose": "..." } ] }
```

Sorted by name; archived channels are left out. The shape is the listing contract the harness reads (`members` of `{id, name, facts}`); `topic` and `purpose` are for the model and the harness never keeps them. The upstream call is `users.conversations` for the bot itself, not `conversations.list`, so the workspace's channel directory is never fetched: what the model can learn about the workspace is bounded by the bot's membership, which the org controls in Slack.

### slack_read

| name | type | required | meaning |
|---|---|---|---|
| `channel` | string | yes | Channel id, like `C0123ABCDE`. Not the `#name`: ids are stable and are what the roster classes |
| `limit` | integer | no | How many messages, 1 to 100 (default 20) |

```json
{
  "channel": "C0123ABCDE", "count": 3, "has_more": true,
  "messages": [ { "ts": "1762192000.000300", "time": "2026-11-03T17:46:40.000Z", "user": "U02ABCDEF", "bot_id": null, "subtype": null, "text": "...", "thread_ts": null, "replies": 0 } ]
}
```

Newest first. `user` is a Slack user id (names are not resolved); `thread_ts` and `replies` say a message has a thread, which this tool does not expand.

### slack_post

| name | type | required | meaning |
|---|---|---|---|
| `channel` | string | yes | Channel id, like `C0123ABCDE`. Not the `#name` |
| `text` | string | yes | The message, Slack mrkdwn, up to 4000 characters |
| `thread_ts` | string | no | The `ts` of a message in the channel to reply under |

Output: `{ "posted": true, "channel": "C0123ABCDE", "ts": "1762194400.000100" }`. Posts appear as the app's bot user.

Slack API errors arrive as HTTP 200 with `ok = false`; every operation turns them into an error naming Slack's code, and `not_in_channel` says to invite the bot.

## Exposure

`slack_read` and `slack_channels` are sources: messages, names, topics and purposes are written by workspace members, so each confers `untrusted_input` on the session. `slack_post` is a sink, precluded by `untrusted_input` and `provisional`: a session that has read third-party text (a web page, a channel, an issue) cannot post. That is the lethal-trifecta defense and it is the default. "Read #support, then post a summary to #eng" stops at the post unless the roster says otherwise for that channel's class.

## Classes in the roster

An org adds the package to an agent by class in the console (**Choose channels by class and add** on the package page): each class names the channel ids in it, picked from the channels the agent listed once it has run, or typed. Under the publisher's labels the entry stays on the manifest, and a channel in no class is denied by name. A class with its own labels takes the entry inline, one row per class and operation: a `customer` class whose `read` row confers `customer_data` and has no `post` row is channels the agent may read and never post to; an `agent-notes` class whose `post` row drops the `untrusted_input` preclusion is the one place relayed text may land, and the roster is where that judgment is recorded. `list` is not per class: it has one entry-level choice. See [slack-setup.md](slack-setup.md).

## Discovery

The manifest declares `[tool.resource.discover]`: `list` is the package's listing, and `is_private`, `is_ext_shared`, `is_shared` and `is_general` are the facts it reports per channel. The agent runs `slack_channels` itself, at start and every fifteen minutes, and within a minute of a call that names a channel it has not seen, and keeps each channel's id, name and those four flags in `~/.hessra/discovered/tool-slack.toml`. Nothing else from the result is kept, and nothing kept reaches the model: the tool descriptions name the classifier's ids, the rules' conditions and no listed name. On an enrolled agent the listing also goes to the org authority, where the agent's page shows the channels by name with a class picker and lists the ones no class names, with how often the model was denied for naming each. Offline, `hessra-agent members tool:slack` prints the same table. The listing is designations only: classes, rows and labels still change by issuing config.

## Rules and starter classes

A class may be a table of channel ids, or a rule over the facts the listing reports (`[[object.classify.rule]] class = "shared", when = { is_shared = true }`), or a name prefix (`name_prefix = "vendor-"`). Table entries are read first, then rules top to bottom, then the default. A rule delegates classification: `is_shared` is set by whoever can share a channel, a name prefix by anyone who can rename one. A fact the listing did not report never matches (the handler reports a flag only when Slack stated it, never a filled-in `false`), so a channel created since the last listing is listed in the call that first names it. Every rule is bounded by the listing interval: a decision from facts older than fifteen minutes lists again before the call is served, and the call is refused (`denied:stale`) if it cannot be. A rule may set its own bound (`fresh = "2m"`, 1m to 24h), and a call is held to the tightest bound among the rules consulted. Put `fresh` on a rule that leads to a class with a `post` row; a read of a channel whose sharing changed in the last fifteen minutes still carries `untrusted_input`.

The package proposes starter classes (`[tool.resource.starter]`, from `[resource.starter]` in the spec): `shared` (`is_shared = true`), then `private` (`is_private = true`), then `internal` (neither), each with the `read` row under the publisher's labels, and `unclassified` as the default, which no row serves. All three read under the same labels (`untrusted_input`), so a Slack Connect channel taints a session exactly as an internal one does; give a class its own labels (a `shared` read conferring `customer_data`, say) when the difference should reach other tools' rows. Reads by class, posts by naming: posting is a destination (below) or a class the operator fills by id with a `post` row of its own. The console offers the proposal in the class editor (**Start from the package's proposal**) and writes it into the agent's own `[object.classify]`; the agent never reads the proposal itself, and the org edits the result like any classifier.

## Adding Slack, and destinations

Adding the package from the console is construction only: the entry holds the `list` row, marked `invoker = "harness"`, and nothing about channels. The agent lists the channels the bot is in through that row, the console shows them as unclassified, and nothing is read, posted or listed by the model until the operator constructs it: reads as classes (one click from the proposal), posts as destinations, and the listing itself as its own act (the class editor's choice for `tool:slack/list`), which classes by rule need, since the model learns rule members through `slack_channels`. A tool no row the model may use serves is not offered to it at all, so after Add the model sees no Slack tool.

A destination is a bound tool: a row over a class of one, exposed under the org's own name and description with the channel argument removed and set by the agent (hessra-agent 0.12.0 and later):

```toml
[[object.classify.member]]
class = "agent-out"
ids = ["C0777NOTES"]

[[object.capability]]
resource = "slack:channel"
operation = "post"
class = "agent-out"
precluding = ["untrusted_input", "provisional"]
expose = { name = "post_agent_notes", description = "Leave a note for the ops team." }
```

The model sees `post_agent_notes(text, thread_ts?)` with exactly that description and nothing about the channel; every call goes to `C0777NOTES`, whatever the model sent. The row serves that tool alone, so `slack_post` is not offered unless another, unbound `post` row exists, and `slack_post` naming that channel is denied. The console's **Add a destination** on the entry writes the class of one and the row; the audit records the call under the bound name with `class_via = bound`.

## Example prompts

"Which Slack channels can you see?" "What was discussed in C0123ABCDE today?" "Post 'standup moved to 10:30' in C0456FGHIJ."

## Upstream

`slack.com`: `users.conversations` (public and private, archived excluded, up to ten pages of 200), `conversations.history`, `chat.postMessage`, all with the bot token as a bearer. Scopes: `channels:read` and `groups:read` for the list, `channels:history` and `groups:history` for reading, `chat:write` for posting, plus membership in each channel.

## Credentials

`SLACK_BOT_TOKEN`, a bot token from an app you create from [the manifest](slack-app-manifest.json): `hessra-agent secret set SLACK_BOT_TOKEN`. One credential for the whole package.

## Migrating from the three packages

1. Every agent that will hold the package runs hessra-agent 0.8.0 or later (0.11.0 for version 0.3.0 and later, which declare the listing and starter classes); `tool:slack` is published and blessed.
2. On each agent or agent type: add `tool:slack` by class with the channel ids the `slack-read` and `slack-post` entries listed (the console's **Migrate to classes** on a pinned entry shows the classes those pins amount to). `list` keeps the publisher's labels.
3. Remove `tool:slack-read`, `tool:slack-post` and `tool:slack-channels` from the roster; issue a config version; `hessra-agent update` on the machine.
4. Later, the three packages are delisted from both channels and their specs and directories leave this repo.

## What the package does not do

- No DMs: a conversation id starting with `D` is refused. Reading a person's direct messages is a different resource and, if it is ever wanted, a different operation.
- No search: `search.messages` needs a user token, which would make the agent act as a person. The tools act as the bot.
- No thread expansion; `slack_read` reports `thread_ts` and the reply count, and a thread is one `conversations.replies` call away as a later operation.
- No user name resolution: messages carry user ids. Looking names up is another scope (`users:read`) and another source of third-party text.
