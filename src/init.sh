# Sourced by PostgreSQL only when creating the dedicated cluster.
(
  set -eu
  export APP_PASS="$(cat /pg-auth/db)"
  export ANALYTICS_PASS="$(cat /pg-auth/analytics)"
  test -n "$APP_PASS" && test -n "$ANALYTICS_PASS" || exit 1
  psql -v ON_ERROR_STOP=1 --username postgres --dbname dataagent <<'SQL'
\getenv app_pass APP_PASS
\getenv analytics_pass ANALYTICS_PASS
BEGIN;
CREATE ROLE dataagent_app LOGIN PASSWORD :'app_pass';
CREATE ROLE dataagent_analytics LOGIN PASSWORD :'analytics_pass';
REVOKE ALL ON DATABASE dataagent FROM PUBLIC;
GRANT CONNECT ON DATABASE dataagent TO dataagent_app, dataagent_analytics;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO dataagent_app;
CREATE SCHEMA analytics AUTHORIZATION dataagent_analytics;
ALTER ROLE dataagent_app IN DATABASE dataagent SET search_path = public;
ALTER ROLE dataagent_analytics IN DATABASE dataagent SET search_path = analytics;
CREATE EXTENSION vector WITH SCHEMA public;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
COMMIT;
SQL
)
