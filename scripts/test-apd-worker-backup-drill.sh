#!/usr/bin/env bash
# APD exact Worker source backup drill. No database, no deployment, no upload.
# The caller must supply an authorized private key for persistent use.
set -euo pipefail
umask 077
[[ $# == 1 && -f "$1" ]] || { echo 'Usage: worker-backup-drill.sh <verified-source>'; exit 2; }
source="$1"
expected='a8591683e867542d504c2e91243b036b3b0c886f9bb361fc23c1dd79ebf22c85'
[[ "$(sha256sum "$source" | cut -d' ' -f1)" == "$expected" ]] || { echo 'Unknown Worker source'; exit 3; }
root="$(mktemp -d)"
trap 'rm -rf -- "$root"' EXIT
export GNUPGHOME="$root/gnupg"
mkdir -m 700 "$GNUPGHOME"
# Disposable random key for this drill ONLY. Never upload this ciphertext.
key="$(openssl rand -hex 32)"
wrong="$(openssl rand -hex 32)"
gpg_cmd=(gpg --batch --yes --no-tty --no-symkey-cache --pinentry-mode loopback --passphrase-fd 3)
"${gpg_cmd[@]}" --cipher-algo AES256 --s2k-digest-algo SHA512 --s2k-count 65011712 --compress-algo none --symmetric --output "$root/worker.gpg" "$source" 3<<<"$key" >/dev/null 2>&1
[[ -s "$root/worker.gpg" ]]
"${gpg_cmd[@]}" --decrypt --output "$root/restored.mjs" "$root/worker.gpg" 3<<<"$key" >/dev/null 2>&1
cmp -s "$source" "$root/restored.mjs"
[[ "$(sha256sum "$root/restored.mjs" | cut -d' ' -f1)" == "$expected" ]]
node --check "$root/restored.mjs"
echo 'WORKER_BACKUP_ROUNDTRIP: PASS (exact SHA-256 and syntax)'
if "${gpg_cmd[@]}" --decrypt --output "$root/wrong.mjs" "$root/worker.gpg" 3<<<"$wrong" >/dev/null 2>&1; then
 echo 'Unexpected acceptance of wrong key'; exit 4
fi
echo 'WORKER_BACKUP_WRONG_KEY: PASS'
# Truncation is a reproducible corruption, even if the final byte happens to match.
head -c -32 "$root/worker.gpg" > "$root/damaged.gpg"
if "${gpg_cmd[@]}" --decrypt --output "$root/damaged.mjs" "$root/damaged.gpg" 3<<<"$key" >/dev/null 2>&1; then
 echo 'Unexpected acceptance of truncated ciphertext'; exit 5
fi
echo 'WORKER_BACKUP_TRUNCATED_ARCHIVE: PASS'
unset key wrong
echo 'WORKER_BACKUP_DRILL: ephemeral only; no durable backup or deploy'
