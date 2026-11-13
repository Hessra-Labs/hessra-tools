# slack_post

> Kept for migration: this tool is one operation of the `slack` package ([slack.md](slack.md)), which replaces the three Slack packages on hessra-agent 0.8.0 and later.

Post one message to a Slack channel the bot is a member of.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `channel` | string | yes | Channel id, like `C0123ABCDE`. Not the `#name` |
| `text` | string | yes | The message, Slack mrkdwn, up to 4000 characters |
| `thread_ts` | string | no | The `ts` of a message in the channel to reply under |

## Output

`{ "posted": true, "channel": "C0123ABCDE", "ts": "1762194400.000100" }`. A Slack refusal (`not_in_channel`, `channel_not_found`, `missing_scope`) is an error naming the code.

## Resource

Fronts the class `slack:channel`; every call designates one channel by id (see [slack-read.md](slack-read.md) for the mechanics, which are the same). For a sink this is the part that matters: a deployment pins `slack_post` to the one or two channels the agent may speak in, and the kernel denies any other id before the tool runs. There is no argument the model can set that reaches a channel the roster did not name.

## Exposure

`sink`. Precluded by `untrusted_input` and `provisional`: a session that has read third-party text (a web page, a channel, an issue) cannot post. That is the lethal-trifecta defense and it is the default. A deployment that pins this tool to a channel where relaying such text is the point, say an `#agent-notes` channel nobody acts on, may drop the preclusion on that one pinned row; the pin is what makes that defensible, and the roster is where the judgment is recorded.

## Example prompt

"Post 'standup moved to 10:30' in C0456FGHIJ."

## Upstream

`slack.com`, `chat.postMessage`, bearer token, JSON body. Needs `chat:write` and membership in the channel. Posts appear as the app's bot user.

## Credentials

`SLACK_BOT_TOKEN`; see [slack-setup.md](slack-setup.md).
