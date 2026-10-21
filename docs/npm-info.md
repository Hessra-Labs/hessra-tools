# npm_info

Metadata for one npm package.

## Inputs

| name | type | required | meaning |
|---|---|---|---|
| `name` | string | yes | Package name; scoped names allowed (`@scope/name`) |
| `version` | string | no | A published version to describe instead of latest |

## Output

`{ name, description, version, license, homepage, repository, dist_tags, published, modified, maintainers }`. `version` is the one described (the `latest` tag unless asked); `published` is its publish time; `modified` is the package's last change; `maintainers` is a count. An unknown package is an error naming the 404; an unpublished version is an error naming it.

## Exposure

`source`. Descriptions and links are written by the package's authors, so the tool confers `untrusted_input` on the session.

## Example prompt

"What is the latest version of @hessra/hessra-sdk and what license is it under?"

## Upstream

`registry.npmjs.org`, the public registry, no key. The tool fetches the full package document.

## Credentials

None.
