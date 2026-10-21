# hessra-tools: specs, handlers, fixtures and docs for the tools on hessra/hessra.
# Needs: hessra-agent (https://control.hessra.net/install.sh), deno 2, just.

hessra_agent := env_var_or_default("HESSRA_AGENT", "hessra-agent")
authority := "https://control.hessra.net"
compose := "sudo docker compose -f /opt/hessra/compose.yaml --env-file /opt/hessra/.env"

default:
    @just --list

# The slugs that have a spec.
list:
    @ls specs | sed 's/\.toml$//'

# Derive tools/<slug>/ from specs/<slug>.toml (refuses to overwrite).
new slug:
    {{hessra_agent}} tool new --spec specs/{{slug}}.toml --out tools

# Re-derive after a spec change; handler.ts is kept. Check the diff of handler_test.ts: an older agent re-derives it.
regen slug:
    {{hessra_agent}} tool new --spec specs/{{slug}}.toml --out tools --force
    @git diff --stat -- tools/{{slug}}/handler_test.ts || true

# Call the real upstream once and write fixtures/*.json (host read from the manifest).
record slug:
    #!/usr/bin/env bash
    set -euo pipefail
    cd tools/{{slug}}
    host="$(grep -E '^net = \[' manifest.toml | sed -E 's/.*\["([^"]+)"\].*/\1/')"
    RECORD=1 deno test --allow-env --allow-read=. --allow-write=fixtures --allow-net="$host" handler_test.ts

# Replay the recorded fixtures offline, for one tool or all.
test slug="":
    #!/usr/bin/env bash
    set -euo pipefail
    for d in tools/{{ if slug == "" { "*" } else { slug } }}/; do
        echo "== test $d"
        (cd "$d" && deno test --allow-env --allow-read=. handler_test.ts)
    done

# hessra-agent tool lint, for one tool or all.
lint slug="":
    #!/usr/bin/env bash
    set -euo pipefail
    for d in tools/{{ if slug == "" { "*" } else { slug } }}/; do
        {{hessra_agent}} tool lint "$d"
    done

# Format the hand-written files only (derived files are the factory's).
fmt:
    deno fmt tools/*/handler.ts tools/*/handler_test.ts

fmt-check:
    deno fmt --check tools/*/handler.ts tools/*/handler_test.ts

# The word "grant" is banned (see the Hessra vocabulary); no emojis in docs.
vocabulary:
    @! grep -rniE '\bgrant' README.md CONTRIBUTING.md docs specs tools --include='*.md' --include='*.toml' --include='*.ts' || (echo "vocabulary: 'grant' is banned; use capability / issue / adopt / authorize" && exit 1)

# Everything CI runs.
check: lint fmt-check test vocabulary

# Build dist/<slug>.package.tar.gz (manifest.toml, tool.ts, handler.ts only).
pack slug:
    mkdir -p dist
    {{hessra_agent}} tool pack tools/{{slug}} --out dist/

# Publish the pack to hessra/hessra provisional on the authority host (ssh host), with the manifest review.
publish slug host="": (pack slug)
    #!/usr/bin/env bash
    set -euo pipefail
    pack=dist/{{slug}}.package.tar.gz
    if [ -z "{{host}}" ]; then
        echo "Publish the pack, never the directory. Either:"
        echo "  1. console: {{authority}} -> Registries -> hessra -> Publish tool -> upload $pack (lands provisional)"
        echo "  2. just publish {{slug}} <ssh-host>   (extracts the pack on the host and runs admin publish in the container)"
        exit 0
    fi
    ssh "{{host}}" "rm -rf /tmp/hessra-tools/{{slug}} && mkdir -p /tmp/hessra-tools/{{slug}}"
    scp -q "$pack" "{{host}}:/tmp/hessra-tools/"
    # The admin CLI runs inside the container, which does not see the host's /tmp.
    # compose cp writes as root; the service runs as uid 1000, so hand the files over.
    ssh "{{host}}" "tar -xzf /tmp/hessra-tools/{{slug}}.package.tar.gz -C /tmp/hessra-tools/{{slug}} && \
        {{compose}} cp /tmp/hessra-tools/{{slug}} authority:/tmp/hessra-tools/{{slug}} && \
        {{compose}} exec -T --user root authority chown -R 1000:1000 /tmp/hessra-tools"
    ssh -t "{{host}}" "{{compose}} exec authority hessra-authority admin publish /tmp/hessra-tools/{{slug}} --org hessra --registry hessra --channel provisional"
    ssh "{{host}}" "{{compose}} exec -T --user root authority rm -rf /tmp/hessra-tools/{{slug}}; rm -rf /tmp/hessra-tools/{{slug}}*"
    echo "provisional: {{authority}}/r/hessra/hessra/provisional/{{slug}}.package.tar.gz"

# Promote provisional to blessed on the authority host, with the side-by-side review.
bless slug host:
    ssh -t "{{host}}" "{{compose}} exec authority hessra-authority admin bless {{slug}} --org hessra --registry hessra"
    @echo "blessed: {{authority}}/r/hessra/hessra/blessed/{{slug}}.package.tar.gz"

# Fetch what the registry serves and compare its digest with the local pack.
verify-published slug channel="provisional":
    #!/usr/bin/env bash
    set -euo pipefail
    curl -fsS "{{authority}}/r/hessra/hessra/{{channel}}/{{slug}}.package.tar.gz" -o "dist/{{slug}}.{{channel}}.tar.gz"
    shasum -a 256 "dist/{{slug}}.package.tar.gz" "dist/{{slug}}.{{channel}}.tar.gz"
