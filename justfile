# hessra-tools: specs, handlers, fixtures and docs for the tools on hessra/hessra.
# Needs: hessra-agent (https://control.hessra.net/install.sh), deno 2, just.

hessra_agent := env_var_or_default("HESSRA_AGENT", "hessra-agent")
authority := env_var_or_default("HESSRA_AUTHORITY", "https://control.hessra.net")
# The org and registry the publish recipes use. This repo publishes to
# hessra/hessra; a fork sets both to its own (`hessra-agent registry list`).
registry_org := env_var_or_default("HESSRA_REGISTRY_ORG", "hessra")
registry := env_var_or_default("HESSRA_REGISTRY", "hessra")
# Optional, for SDK development only: a local checkout of the @hessra/tool
# source. When set, tests run against it through an import map instead of the
# published jsr:@hessra/tool. Leave it unset otherwise.
hessra_sdk := env_var_or_default("HESSRA_SDK", "")

default:
    @just --list

# The slugs that have a spec.
list:
    @ls specs | sed 's/\.toml$//'

# Derive tools/<slug>/ from specs/<slug>.toml (refuses to overwrite).
new slug:
    {{hessra_agent}} tool new --spec specs/{{slug}}.toml --out tools

# Re-derive after a spec change; the handlers, their tests and the manifest's version are kept (hessra-agent 0.18.0 and earlier reset the version; check the diff).
regen slug:
    {{hessra_agent}} tool new --spec specs/{{slug}}.toml --out tools --force
    @git diff --stat -- tools/{{slug}}/handler_test.ts || true

# Call the real upstream once and write fixtures/*.json (host read from the manifest).
# The credential and any ids come from the environment; the test file's header names them.
# An app package records one operation at a time: `just record slack read`.
record slug op="":
    #!/usr/bin/env bash
    set -euo pipefail
    cd tools/{{slug}}
    host="$(grep -E '^net = \[' manifest.toml | sed -E 's/.*\["([^"]+)"\].*/\1/')"
    if [ -d handlers ]; then
        files=(handlers/{{ if op == "" { "*" } else { op } }}_test.ts)
    else
        files=(handler_test.ts)
    fi
    RECORD=1 deno test $(just _sdk_flags) --allow-env --allow-read=. --allow-write=fixtures --allow-net="$host" "${files[@]}"

# Replay the recorded fixtures offline, for one tool or all.
test slug="":
    #!/usr/bin/env bash
    set -euo pipefail
    flags="$(just _sdk_flags)"
    for d in tools/{{ if slug == "" { "*" } else { slug } }}/; do
        echo "== test $d"
        if [ -d "$d/handlers" ]; then
            (cd "$d" && deno test $flags --allow-env --allow-read=. handlers/*_test.ts)
        else
            (cd "$d" && deno test $flags --allow-env --allow-read=. handler_test.ts)
        fi
    done

# The deno flags that point the tests at a local SDK checkout, when HESSRA_SDK is set.
_sdk_flags:
    #!/usr/bin/env bash
    set -euo pipefail
    if [ -n "{{hessra_sdk}}" ]; then
        map="$(mktemp -t hessra-sdk-map).json"
        target="file://$(cd "{{hessra_sdk}}" && pwd)/mod.ts"
        # Every pin any package uses, each mapped to the checkout.
        entries="$(grep -rhoE 'jsr:@hessra/tool@[^"]+' tools --include='*.ts' | sort -u | sed "s|.*|\"&\": \"$target\"|" | paste -sd, -)"
        printf '{"imports":{%s}}\n' "$entries" > "$map"
        echo "--import-map=$map"
    fi

# hessra-agent tool lint, for one tool or all.
lint slug="":
    #!/usr/bin/env bash
    set -euo pipefail
    for d in tools/{{ if slug == "" { "*" } else { slug } }}/; do
        {{hessra_agent}} tool lint "$d"
    done

# Format the hand-written files only (derived files are the factory's).
fmt:
    deno fmt tools/*/handler.ts tools/*/handler_test.ts tools/*/handlers/*.ts

fmt-check:
    deno fmt --check tools/*/handler.ts tools/*/handler_test.ts tools/*/handlers/*.ts

# deno lint over the hand-written files and their tests.
deno-lint:
    deno lint tools

# The word "grant" is banned (see the Hessra vocabulary); no emojis in docs.
vocabulary:
    @! grep -rniE '\bgrant' README.md CONTRIBUTING.md docs specs tools --include='*.md' --include='*.toml' --include='*.ts' || (echo "vocabulary: 'grant' is banned; use capability / issue / adopt / authorize" && exit 1)

# Refresh docs/guide/ from the installed hessra-agent (`hessra-agent docs`), so
# the copy on GitHub matches the current release. Generated: do not edit there.
sync-docs:
    {{hessra_agent}} docs --out docs/guide

# Everything CI runs.
check: lint fmt-check deno-lint test vocabulary

# Build dist/<slug>.package.tar.gz (manifest.toml, tool.ts, handler.ts only).
pack slug:
    mkdir -p dist
    {{hessra_agent}} tool pack tools/{{slug}} --out dist/

# Sign in as an operator of your org (an email code). The session lives under $HOME/.hessra for seven days; run once, then publish and bless.
login:
    {{hessra_agent}} operator login {{authority}}

# Publish the pack to the registry's provisional channel; the manifest head is printed before the upload. Needs `just login`.
publish slug: (pack slug)
    {{hessra_agent}} tool publish dist/{{slug}}.package.tar.gz --registry {{registry}}
    @echo "provisional: {{authority}}/r/{{registry_org}}/{{registry}}/provisional/{{slug}}.package.tar.gz"

# Promote provisional to blessed, with the side-by-side review. A reviewer's session, not the author's.
bless slug:
    {{hessra_agent}} tool bless {{slug}} --registry {{registry}}
    @echo "blessed: {{authority}}/r/{{registry_org}}/{{registry}}/blessed/{{slug}}.package.tar.gz"

# Fetch what the registry serves and check it: the tarball against the cap file's package_sha256, and the manifest.toml inside it against tools/<slug>/manifest.toml.
verify-published slug channel="provisional":
    #!/usr/bin/env bash
    set -euo pipefail
    url="{{authority}}/r/{{registry_org}}/{{registry}}/{{channel}}/{{slug}}.package"
    tgz="dist/{{slug}}.{{channel}}.tar.gz"
    cap="dist/{{slug}}.{{channel}}.cap.toml"
    mkdir -p dist
    curl -fsS "$url.tar.gz" -o "$tgz"
    curl -fsS "$url.cap.toml" -o "$cap"
    served="sha256:$(shasum -a 256 "$tgz" | cut -d' ' -f1)"
    grep -q "^package_sha256 = \"$served\"\$" "$cap" || { echo "FAIL: $cap does not designate the served tarball's digest $served"; exit 1; }
    echo "package   $served  (designated by $cap)"
    local_manifest="sha256:$(shasum -a 256 "tools/{{slug}}/manifest.toml" | cut -d' ' -f1)"
    served_manifest="sha256:$(tar -xzOf "$tgz" manifest.toml | shasum -a 256 | cut -d' ' -f1)"
    [ "$local_manifest" = "$served_manifest" ] || { echo "FAIL: manifest.toml inside the served tarball ($served_manifest) is not tools/{{slug}}/manifest.toml ($local_manifest)"; exit 1; }
    tar -xzOf "$tgz" manifest.cap.toml | grep -q "^manifest_sha256 = \"$local_manifest\"\$" || { echo "FAIL: the manifest cap inside the tarball does not designate the local manifest"; exit 1; }
    echo "manifest  $local_manifest  (tools/{{slug}}/manifest.toml; the manifest cap inside the tarball designates it)"
    echo "note: the served tarball carries manifest.cap.toml, so its digest never equals dist/{{slug}}.package.tar.gz"
