# crates_info

Metadata for one crate on crates.io.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `name` | string | yes | Crate name |

## Output

`{ name, description, max_version, newest_version, downloads, repository, homepage, documentation, license, keywords, categories, updated_at }`. `license` is the newest version's. An unknown crate is an error naming the 404.

## Exposure

`source`. Descriptions, keywords and links are written by the crate's authors, so the tool confers `untrusted_input` on the session.

## Example prompt

"How many downloads does the hessra-token crate have, and where is its repository?"

## Upstream

`crates.io`, the public API. crates.io requires a `User-Agent` that identifies the caller (the tool sends one naming this repo) and asks for at most one request per second.

## Credentials

None.
