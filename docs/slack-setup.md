# Slack: bring your own app

The three Slack tools (`slack_channels`, `slack_read`, `slack_post`) share one credential, a bot token from a Slack app that you create in your own workspace. Hessra publishes the app manifest; the app, its scopes and its token stay on your side. Hessra holds nothing.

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

## 4. Pin the agent to channels in the console

`slack_read` and `slack_post` front the class `slack:channel`; each call names one channel by id, and the agent's roster decides which ids are allowed. In the console, open the tool's page under Registries and use **Pin to channels and add**: one row per channel id, each with its own labels. The channel id is in Slack under the channel's details (About, at the bottom), or in `slack_channels`'s output. A call naming any other channel is denied before the tool runs, with the pinned ids in the reason.

Two shapes worth knowing:

- **Read anywhere, post to one place.** Pin `slack_read` to the channels the agent should follow and `slack_post` to a single channel such as `#agent-notes`. The sink's row keeps the manifest's preclusions, so a session that has read third-party text cannot post; drop the preclusion on that one row if the pinned channel is a place where relayed text is the point, which is a judgment the roster records.
- **Add unpinned.** Adopting the manifest as published gives the tool every channel the bot is in. The bot's membership is then the only narrowing, and `slack_channels` tells you what that is.

Issue a config version and the agent installs the tools at its next start or `hessra-agent update`. Pins change the same way: edit the rows on the agent or agent type page and issue again. Nothing about pins touches the Slack app.

## What the tools do not do

- No DMs: a conversation id starting with `D` is refused. Reading a person's direct messages is a different resource and, if it is ever wanted, a different tool.
- No search: `search.messages` needs a user token, which would make the agent act as a person. The tools act as the bot.
- No thread expansion in `slack_read`; it reports `thread_ts` and the reply count, and a thread is one `conversations.replies` call away as a later tool.
- No user name resolution: messages carry user ids. Looking names up is another scope (`users:read`) and another source of third-party text.
