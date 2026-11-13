# slack_channels

> Kept for migration: this tool is one operation of the `slack` package ([slack.md](slack.md)), which replaces the three Slack packages on hessra-agent 0.8.0 and later.

The channels the bot is a member of, with the ids `slack_read` and `slack_post` take.

## Inputs

None.

## Output

```json
{ "count": 2, "channels": [ { "id": "C0123ABCDE", "name": "engineering", "private": false, "topic": "...", "purpose": "..." } ] }
```

Sorted by name; archived channels are left out.

## Resource

A leaf: the bot's channel list is one resource and the tool is its own anchor. It is the third Slack tool for a reason that is about the other two: they take ids, ids are what the roster pins, and the model needs a way to learn them that is not the operator pasting them into the prompt.

The list is the bot's membership and nothing more. The upstream call is `users.conversations` for the bot itself, not `conversations.list`, so the workspace's channel directory is never fetched: a channel the bot was not invited to is not something the model can learn about through this tool, whatever the roster pins. Seeing what there is to pin is an operator's act, in Slack today and in the console once discovery exists.

## Exposure

`source`. Names, topics and purposes are written by workspace members, so the tool confers `untrusted_input`. A deployment that wants the list without the taint can adopt the row inline without the label; the content is short and structural, but it is still other people's words, so the published row labels it.

## Example prompt

"Which Slack channels can you see?"

## Upstream

`slack.com`, `users.conversations` (public and private, archived excluded, up to ten pages of 200), bearer token. Needs `channels:read` and `groups:read`.

## Credentials

`SLACK_BOT_TOKEN`; see [slack-setup.md](slack-setup.md).
