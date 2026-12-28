#!/bin/sh
set -eu
# Standalone, loopback-only alternative to Compose for the local demo.
export N8N_USER_FOLDER="$PWD/.local/automation"
export GENERIC_TIMEZONE=UTC TZ=UTC N8N_LISTEN_ADDRESS=127.0.0.1
export N8N_DIAGNOSTICS_ENABLED=false N8N_BLOCK_ENV_ACCESS_IN_NODE=false NODE_FUNCTION_ALLOW_BUILTIN=crypto
export EXECUTIONS_DATA_SAVE_ON_SUCCESS=none EXECUTIONS_DATA_SAVE_ON_ERROR=all EXECUTIONS_DATA_MAX_AGE=72
export N8N_VERSION_NOTIFICATIONS_ENABLED=false N8N_TEMPLATES_ENABLED=false
set -a
. ./.env.n8n
set +a
export CONVEX_SITE_URL="$(sed -n 's/^NEXT_PUBLIC_CONVEX_SITE_URL=//p' .env.local)"
export PATH="$PWD/.local/workflow-runtime/node_modules/.bin:$PATH"
n8n import:workflow --separate --input=./workflows/
n8n publish:workflow --id=LendLoopErrors01
n8n publish:workflow --id=LendLoopNotify01
n8n publish:workflow --id=LendLoopDaily001
exec n8n start
