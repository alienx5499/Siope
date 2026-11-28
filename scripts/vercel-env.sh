#!/bin/sh
# Push production env to the linked Vercel project without printing any value.
# Run from the Siope folder after `vercel link`. Safe to rerun: existing names are replaced.
# usage: sh scripts/vercel-env.sh [public]     ("public" sets only the NEXT_PUBLIC_ values)
set -eu
ENV=.env; KEYS=.keys; ONLY=${1:-all}
val() { grep -E "^$1=" "$ENV" | head -1 | cut -d= -f2-; }
# NEXT_PUBLIC_ values are meant for the browser, so Vercel wants them typed as config.
put() { name=$1; kind=secret; case "$name" in NEXT_PUBLIC_*) kind=config;; esac
        vercel env rm "$name" production --yes >/dev/null 2>&1 || true
        if printf '%s' "$2" | vercel env add "$name" --environment production --type "$kind" >/dev/null 2>&1
        then echo "set $name ($kind)"; else echo "FAILED $name: run it by hand to see why"; exit 1; fi; }
putfile() { vercel env rm "$1" production --yes >/dev/null 2>&1 || true
            if vercel env add "$1" --environment production --type secret < "$2" >/dev/null 2>&1
            then echo "set $1 (secret)"; else echo "FAILED $1"; exit 1; fi; }
each() { for n in "$@"; do v=$(val "$n"); if [ -n "$v" ]; then put "$n" "$v"; else echo "skip $n (empty in .env)"; fi; done; }

if [ "$ONLY" != public ]; then
  put APP_URL "https://siope.vercel.app"
  put SESSION_SECRET "$(openssl rand -hex 32)"
  putfile ATTESTOR_1_KEYPAIR "$KEYS/attestor-1.json"
  putfile ATTESTOR_2_KEYPAIR "$KEYS/attestor-2.json"
  putfile CRANKER_KEYPAIR "$KEYS/cranker.json"      # a fee-only key, not the upgrade authority
  putfile ISSUER_KEYPAIR "$KEYS/issuer.json"
  each POLLAR_SECRET_KEY FIRECRAWL_API_KEY ELEVENLABS_API_KEY SUPABASE_SERVICE_ROLE_KEY \
       ELEVENLABS_VOICE_ID ELEVENLABS_AGENT_ID SUPABASE_URL SUPABASE_ANON_KEY ART_STORE
fi
each NEXT_PUBLIC_POLLAR_KEY NEXT_PUBLIC_ELEVENLABS_AGENT_ID
echo "done. Next: vercel deploy --prod"
