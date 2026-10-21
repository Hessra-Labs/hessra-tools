# wiki_summary

The summary of one English Wikipedia article by title.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `title` | string | yes | Article title, as written on Wikipedia (spaces allowed) |

English only. Another language is another host (`de.wikipedia.org`), and a tool reaches exactly one.

## Output

`{ title, description, extract, url, thumbnail? }`. `extract` is the lead section as plain text; `thumbnail` is present when the article has one. A title that does not exist is an error naming the 404.

## Exposure

`source`. Article text is authored by other people, so the tool confers `untrusted_input` on the session and a sink precluded by that label is refused afterwards.

## Example prompt

"Summarize the Wikipedia article on capability-based security."

## Upstream

`en.wikipedia.org`, the REST summary endpoint. Wikimedia asks for a descriptive `User-Agent`, which the tool sends, and for a modest request rate.

## Credentials

None.
