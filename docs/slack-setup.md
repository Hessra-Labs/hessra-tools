# Slack: bring your own app

The Slack package (`tool:slack`, exposing `slack_channels`, `slack_read` and `slack_post`; see [slack.md](slack.md)) uses one credential, a bot token from a Slack app that you create in your own workspace. Hessra publishes the app manifest; the app, its scopes and its token stay on your side. Hessra holds nothing. The three earlier single-tool packages take the same token.

## 1. Create the app from the manifest

1. Open https://api.slack.com/apps and choose **Create New App**, then **From a manifest**.
2. Pick the workspace the agent should work in.
3. Paste the contents of [`slack-app-manifest.json`](slack-app-manifest.json) and create the app. Rename it if you like; the name is what members see on the bot's posts.

The manifest asks for exactly the bot scopes the three tools use:

| scope | used by | for |
|---|---|---|
| `channels:read`, `groups:read` | `slack_channels` | listing the public and private channels the bot is a member of |
| `channels:history`, `groups:history` | `slack_read` | reading messages in channels the bot is a member of |
| `chat:write` | `slack_post` | posting as the bot |

No user scopes, no events, no socket mode, no interactivity. Nothing here lets Slack call back into the agent.

## 2. Install it and copy the bot token

**Install to Workspace** under OAuth and Permissions, approve the scopes, and copy the **Bot User OAuth Token** (it starts with `xoxb-`). On the machine the agent runs on:

```sh
hessra-agent secret set SLACK_BOT_TOKEN
```

It prompts without echo; or pipe the token in. The value lives in `~/.hessra/agent.toml` under `[secrets]`, mode 0600, and reaches a tool's process only when the roster entry for that tool adopts the name. The agent prints a warning naming this command, and this page, if a tool that needs the token starts without it.

## 3. Invite the bot to the channels

A bot reads and posts only in channels it is a member of. In each channel the agent should see or speak in: `/invite @<your app name>`. `slack_channels` shows which channels the bot has been invited to.

## 4. Class the agent's channels in the console

`slack_read` and `slack_post` serve members of the class `slack:channel`; each call names one channel by id, and the agent's roster decides which ids are allowed and as what. In the console, open the package's page under Registries and use **Choose channels by class and add**: each class names its channel ids, and for each operation keeps the publisher's labels, sets its own, or is denied. The channel id is in Slack under the channel's details (About, at the bottom), or in `slack_channels`'s output. A call naming a channel in no class is denied before the tool runs, and the denial says so. `slack_channels` takes no channel, so it is one entry-level choice rather than one per class.

Two shapes worth knowing:

- **Read anywhere, post to one place.** An `internal` class with the channels the agent should follow (read under the publisher's labels, post denied) and an `agent-notes` class with the one channel it may speak in (post allowed). The sink's row keeps the manifest's preclusions, so a session that has read third-party text cannot post; drop the preclusion on the `agent-notes` post row if relayed text is the point there, which is a judgment the roster records.
- **Add unclassified.** Adopting the manifest as published gives every operation every channel the bot is in. The bot's membership is then the only narrowing, and `slack_channels` tells you what that is.

Issue a config version and the agent installs the package at its next start or `hessra-agent update`. Classes change the same way: **Edit classes** on the agent or agent type page and issue again. Nothing about classes touches the Slack app. An entry on the earlier single-tool packages, pinned to channels, has **Migrate to classes** on the same page.

## What the tools do not do

- No DMs: a conversation id starting with `D` is refused. Reading a person's direct messages is a different resource and, if it is ever wanted, a different tool.
- No search: `search.messages` needs a user token, which would make the agent act as a person. The tools act as the bot.
- No thread expansion in `slack_read`; it reports `thread_ts` and the reply count, and a thread is one `conversations.replies` call away as a later operation.
- No user name resolution: messages carry user ids. Looking names up is another scope (`users:read`) and another source of third-party text.
