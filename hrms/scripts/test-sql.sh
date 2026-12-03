#!/usr/bin/env bash
# Runs supabase/schema.sql twice against a throw-away local Postgres database
# (with a small stand-in for Supabase's auth schema), then the behaviour tests.
set -euo pipefail
cd "$(dirname "$0")/.."
DB=${TEST_DB:-hrms_schema_test}
export PGOPTIONS="-c client_min_messages=warning"
PSQL="psql -X -q -t -v ON_ERROR_STOP=1"
dropdb --if-exists "$DB" 2>/dev/null || true
createdb "$DB"
$PSQL -d "$DB" -f supabase/tests/00_supabase_stub.sql
$PSQL -d "$DB" -f supabase/schema.sql
echo "schema applied once"
$PSQL -d "$DB" -f supabase/schema.sql
echo "schema applied twice (re-run safe)"
$PSQL -d "$DB" -f supabase/tests/10_tests.sql
dropdb "$DB"
echo "All SQL tests passed."
