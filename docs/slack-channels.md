# slack_channels

The channels in the workspace the bot can see, with the ids `slack_read` and `slack_post` take.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `member_only` | boolean | no | Only channels the bot has been invited to (default true) |

## Output

```json
{ "count": 2, "channels": [ { "id": "C0123ABCDE", "name": "engineering", "private": false, "member": true, "members": 14, "topic": "...", "purpose": "..." } ] }
```

Sorted by name; archived channels are left out. With `member_only = false`, every public channel and every private channel the bot was invited to, whether or not it is a member, so an operator can see what there is to pin.

## Resource

A leaf: the channel list is one resource and the tool is its own anchor. It is the third Slack tool for a reason that is about the other two: they take ids, ids are what the roster pins, and the model needs a way to learn them that is not the operator pasting them into the prompt.

## Exposure

`source`. Names, topics and purposes are written by workspace members, so the tool confers `untrusted_input`. A deployment that wants the list without the taint can adopt the row inline without the label; the content is short and structural, but it is still other people's words, so the published row labels it.

## Example prompt

"Which Slack channels can you see?"

## Upstream

`slack.com`, `conversations.list` (public and private, archived excluded, up to ten pages of 200), bearer token. Needs `channels:read` and `groups:read`.

## Credentials

`SLACK_BOT_TOKEN`; see [slack-setup.md](slack-setup.md).
