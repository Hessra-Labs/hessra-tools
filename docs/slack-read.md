# slack_read

> Kept for migration: this tool is one operation of the `slack` package ([slack.md](slack.md)), which replaces the three Slack packages on hessra-agent 0.8.0 and later.

Recent messages from one Slack channel the bot is a member of.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `channel` | string | yes | Channel id, like `C0123ABCDE`. Not the `#name`: ids are stable and are what the roster pins |
| `limit` | integer | no | How many messages, 1 to 100 (default 20) |

## Output

```json
{
  "channel": "C0123ABCDE", "count": 3, "has_more": true,
  "messages": [ { "ts": "1762192000.000300", "time": "2026-11-03T17:46:40.000Z", "user": "U02ABCDEF", "bot_id": null, "subtype": null, "text": "...", "thread_ts": null, "replies": 0 } ]
}
```

Newest first. `user` is a Slack user id (names are not resolved); `thread_ts` and `replies` say a message has a thread, which this tool does not expand. Slack API errors arrive as HTTP 200 with `ok = false`; the tool turns them into an error naming Slack's code, and `not_in_channel` says to invite the bot.

## Resource

This tool fronts the class `slack:channel` rather than being its own resource (`[tool.resource]` in the manifest). Every call is about one member of the class, designated by `channel`. The kernel routes the call to the capability row for `slack:channel/read`, attenuates `channel = <id>` onto the activation, and the tool verifies the same pair at its anchor before reading.

What that gives a deployment: the roster can pin rows to channels, one row per channel id with its own labels, and a call naming any other id is denied with the pinned ids in the reason. The console's **Pin to channels and add** writes those rows. Unpinned (the manifest adopted as published), the tool reads any channel the bot has been invited to. See [slack-setup.md](slack-setup.md).

## Exposure

`source`. Messages are written by workspace members, so the tool confers `untrusted_input` on the session; a sink precluded by that label is refused for the rest of the session. "Read #support, then post a summary to #eng" stops at the post unless the deployment's row for the posting channel says otherwise.

## Example prompt

"What was discussed in C0123ABCDE today?"

## Upstream

`slack.com`, `conversations.history`, with the bot token as a bearer. Needs `channels:history` (and `groups:history` for private channels) and membership in the channel.

## Credentials

`SLACK_BOT_TOKEN`, a bot token from an app you create from [the manifest](slack-app-manifest.json): `hessra-agent secret set SLACK_BOT_TOKEN`.
