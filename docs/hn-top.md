# hn_top

The current top stories on Hacker News.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `count` | integer | no | How many stories, 1 to 30 (default 10) |

## Output

A list of stories, each `{ id, title, url, score, by, descendants, time }`. `url` falls back to the Hacker News item page for stories without a link; `descendants` is the comment count; `time` is ISO 8601. Deleted and dead items are skipped, so a list can be shorter than `count`.

## Exposure

`source`. Titles are written by other people, so the tool confers `untrusted_input` on the session; a sink precluded by that label (write a file, post a message) is refused for the rest of the session. "Fetch the top five stories, then write them to hn.txt" runs the fetch and stops at the write.

## Example prompt

"What are the top three stories on Hacker News right now?"

## Upstream

`hacker-news.firebaseio.com`, the official Firebase API, no key, no documented rate limit. The tool makes one request for the id list and one per story, in sequence.

## Credentials

None.
