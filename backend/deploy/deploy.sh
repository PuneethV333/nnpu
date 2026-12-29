# # #!/usr/bin/env bash
# # set -euo pipefail

# # # --- Configuration ----------------------------------------------------------
# # PROJECT_ID="${PROJECT_ID:-your-gcp-project-id}"
# # REGION="${REGION:-asia-south1}"
# # SERVICE="${SERVICE:-nnpu-backend}"

# # RUNTIME_SA_NAME="nnpu-backend-runtime"
# # SCHEDULER_SA_NAME="scheduler-invoker"
# # RUNTIME_SA="${RUNTIME_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
# # SCHEDULER_SA="${SCHEDULER_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# # # Redis-backed throttling is deployed, so multiple instances are safe.
# # # Set MAX_INSTANCES=1 if running with in-memory throttling only.
# # MAX_INSTANCES="${MAX_INSTANCES:-3}"
# # # Each instance opens at most this many Postgres connections; total demand is
# # # DB_POOL_MAX * MAX_INSTANCES (default 5 * 3 = 15). Section 4 checks the
# # # database's max_connections against that product before deploying.
# # DB_POOL_MAX="${DB_POOL_MAX:-5}"

# # SECRET_NAMES=(
# #   DATABASE_URL
# #   JWT_SECRET
# #   REDIS_URL
# #   FIREBASE_PRIVATE_KEY
# #   RAZORPAY_KEY_SECRET
# #   RAZORPAY_WEBHOOK_SECRET
# #   SMTP_PASS
# #   FIREBASE_PROJECT_ID
# #   FIREBASE_CLIENT_EMAIL
# #   RAZORPAY_KEY_ID
# #   SMTP_USER
# #   SMTP_FROM
# #   CORS_ORIGINS
# #   DIRECT_URL
# #   SCHEDULER_SA_EMAIL
# # )

# # # Non-secret runtime values. Override by exporting them before running.
# # JWT_ACCESS_EXPIRES_IN="${JWT_ACCESS_EXPIRES_IN:-15m}"
# # CORS_ORIGINS="${CORS_ORIGINS:-}"
# # SMTP_HOST="${SMTP_HOST:-smtp.gmail.com}"
# # SMTP_PORT="587"
# # SMTP_SECURE="false"
# # SMTP_USER="${SMTP_USER:-}"
# # SMTP_FROM="${SMTP_FROM:-}"
# # FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-}"
# # FIREBASE_CLIENT_EMAIL="${FIREBASE_CLIENT_EMAIL:-}"
# # RAZORPAY_KEY_ID="${RAZORPAY_KEY_ID:-}"
# # SCHEDULER_SA_EMAIL="${SCHEDULER_SA_EMAIL:-}"

# # SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# # BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# # # --- Helpers ----------------------------------------------------------------
# # # All helpers must be defined before the first call below. `read_secret_value`
# # # used to sit after the "Read all secrets" loop that calls it, so the script
# # # aborted immediately on line 62 with `read_secret_value: command not found`
# # # (`set -e` turned exit 127 into a failed deploy).
# # if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "your-gcp-project-id" ]]; then
# #   echo "ERROR: Set PROJECT_ID at the top of this script or export PROJECT_ID." >&2
# #   exit 1
# # fi

# # join_with() {
# #   local delimiter="$1"
# #   shift
# #   local first=1
# #   local out=""
# #   local item
# #   for item in "$@"; do
# #     if (( first )); then
# #       out="${item}"
# #       first=0
# #     else
# #       out+="${delimiter}${item}"
# #     fi
# #   done
# #   printf '%s' "${out}"
# # }

# # ensure_service_account() {
# #   local name="$1"
# #   local display_name="$2"
# #   local email="${name}@${PROJECT_ID}.iam.gserviceaccount.com"
# #   if ! gcloud iam service-accounts describe "${email}" \
# #     --project="${PROJECT_ID}" >/dev/null 2>&1; then
# #     gcloud iam service-accounts create "${name}" \
# #       --display-name="${display_name}" \
# #       --project="${PROJECT_ID}" \
# #       --quiet
# #   fi
# # }

# # # Read a secret from an environment variable or an interactive prompt. The
# # # value is never echoed, passed as a command-line argument, or written to disk.
# # read_secret_value() {
# #   local name="$1"
# #   if [[ -n "${!name:-}" ]]; then
# #     SECRET_VALUE="${!name}"
# #   else
# #     if [[ ! -t 0 ]]; then
# #       echo "ERROR: ${name} is not set and stdin is not a TTY for prompting." >&2
# #       exit 1
# #     fi
# #     read -rsp "Enter value for ${name}: " SECRET_VALUE
# #     printf '\n' >&2
# #   fi
# #   if [[ -z "${SECRET_VALUE:-}" ]]; then
# #     echo "ERROR: value for ${name} is empty." >&2
# #     exit 1
# #   fi
# # }

# # upsert_scheduler_job() {
# #   local job_name="$1"
# #   local schedule="$2"
# #   local path="$3"
# #   local uri="${URL}${path}"
# #   local common_args=(
# #     --location="${REGION}"
# #     --project="${PROJECT_ID}"
# #     --schedule="${schedule}"
# #     --time-zone="Asia/Kolkata"
# #     --uri="${uri}"
# #     --http-method=POST
# #     --oidc-service-account-email="${SCHEDULER_SA}"
# #     --oidc-token-audience="${URL}"
# #     --max-retry-attempts=3
# #     --attempt-deadline=180s
# #     --quiet
# #   )

# #   if gcloud scheduler jobs describe "${job_name}" \
# #     --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
# #     gcloud scheduler jobs update http "${job_name}" "${common_args[@]}"
# #   else
# #     gcloud scheduler jobs create http "${job_name}" "${common_args[@]}"
# #   fi
# # }

# # # --- Read the secret values from env / prompt --------------------------------
# # # This must happen before validation so secrets are available as env vars
# # for secret in "${SECRET_NAMES[@]}"; do
# #   read_secret_value "${secret}"
# #   # Export the secret value as an environment variable for the rest of the script
# #   export "${secret}=${SECRET_VALUE}"
# #   unset SECRET_VALUE
# # done

# # # Validate required secrets are now available as env vars
# # for var in FIREBASE_PROJECT_ID FIREBASE_CLIENT_EMAIL RAZORPAY_KEY_ID SMTP_USER SMTP_FROM SCHEDULER_SA_EMAIL; do
# #   if [[ -z "${!var:-}" ]]; then
# #     echo "ERROR: ${var} must be set (via Secret Manager or environment) before running this script." >&2
# #     exit 1
# #   fi
# # done

# # for var in MAX_INSTANCES DB_POOL_MAX; do
# #   if ! [[ "${!var}" =~ ^[1-9][0-9]*$ ]]; then
# #     echo "ERROR: ${var} must be a positive integer." >&2
# #     exit 1
# #   fi
# # done

# # # --- 1. Enable APIs ---------------------------------------------------------
# # gcloud services enable \
# #   run.googleapis.com \
# #   cloudbuild.googleapis.com \
# #   artifactregistry.googleapis.com \
# #   secretmanager.googleapis.com \
# #   cloudscheduler.googleapis.com \
# #   --project="${PROJECT_ID}"

# # # --- 2. Service accounts ----------------------------------------------------
# # ensure_service_account "${RUNTIME_SA_NAME}" "NNPU backend runtime"
# # ensure_service_account "${SCHEDULER_SA_NAME}" "Cloud Scheduler invoker"

# # PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"

# # # Allow Cloud Scheduler's service agent to mint OIDC tokens for scheduler-invoker.
# # gcloud iam service-accounts add-iam-policy-binding "${SCHEDULER_SA}" \
# #   --member="serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-cloudscheduler.iam.gserviceaccount.com" \
# #   --role="roles/iam.serviceAccountTokenCreator" \
# #   --project="${PROJECT_ID}" \
# #   --quiet >/dev/null

# # # --- 3. Secret Manager ------------------------------------------------------
# # MIGRATION_DATABASE_URL=""
# # for secret in "${SECRET_NAMES[@]}"; do
# #   read_secret_value "${secret}"

# #   if [[ "${secret}" == "DATABASE_URL" ]]; then
# #     MIGRATION_DATABASE_URL="${SECRET_VALUE}"
# #   fi

# #   if gcloud secrets describe "${secret}" \
# #     --project="${PROJECT_ID}" >/dev/null 2>&1; then
# #     printf '%s' "${SECRET_VALUE}" | gcloud secrets versions add "${secret}" \
# #       --data-file=- \
# #       --project="${PROJECT_ID}" >/dev/null
# #   else
# #     printf '%s' "${SECRET_VALUE}" | gcloud secrets create "${secret}" \
# #       --data-file=- \
# #       --replication-policy="automatic" \
# #       --project="${PROJECT_ID}" >/dev/null
# #   fi
# #   unset SECRET_VALUE

# #   gcloud secrets add-iam-policy-binding "${secret}" \
# #     --member="serviceAccount:${RUNTIME_SA}" \
# #     --role="roles/secretmanager.secretAccessor" \
# #     --project="${PROJECT_ID}" \
# #     --quiet >/dev/null
# # done

# # SECRET_MAPPINGS=()
# # for secret in "${SECRET_NAMES[@]}"; do
# #   SECRET_MAPPINGS+=("${secret}=${secret}:latest")
# # done
# # SECRETS_FLAG="$(join_with ',' "${SECRET_MAPPINGS[@]}")"

# # # --- 4. Database migrations ------------------------------------------------
# # # Apply pending migrations before Cloud Run starts serving the new revision:
# # # new code that expects a column must never reach traffic before the column
# # # exists. Prefer DIRECT_URL (Neon direct/non-pooled) when exported; otherwise
# # # fall back to the DATABASE_URL read above for Secret Manager.
# # MIGRATION_URL="${DIRECT_URL:-${MIGRATION_DATABASE_URL}}"
# # if [[ -z "${MIGRATION_URL}" ]]; then
# #   echo "ERROR: DIRECT_URL (or DATABASE_URL) is required to run prisma migrate deploy." >&2
# #   exit 1
# # fi
# # if [[ ! -x "${BACKEND_DIR}/node_modules/.bin/prisma" ]]; then
# #   echo "ERROR: backend dependencies are not installed; run 'npm ci' in backend/ first." >&2
# #   exit 1
# # fi
# # (
# #   cd "${BACKEND_DIR}"
# #   DIRECT_URL="${MIGRATION_URL}" npx prisma migrate deploy
# # )

# # # Each Cloud Run instance can open up to DB_POOL_MAX connections, so
# # # MAX_INSTANCES copies need DB_POOL_MAX * MAX_INSTANCES on the database.
# # REQUIRED_DB_CONNECTIONS=$((DB_POOL_MAX * MAX_INSTANCES))
# # echo "Checking database connection limit: ${REQUIRED_DB_CONNECTIONS} required (${DB_POOL_MAX} pool x ${MAX_INSTANCES} instances)..."
# # (
# #   cd "${BACKEND_DIR}"
# #   DB_CHECK_URL="${MIGRATION_URL}" \
# #   REQUIRED_DB_CONNECTIONS="${REQUIRED_DB_CONNECTIONS}" \
# #   DB_POOL_MAX="${DB_POOL_MAX}" \
# #   MAX_INSTANCES="${MAX_INSTANCES}" \
# #   node - <<'NODE'
# # const { Client } = require('pg');

# # const required = Number(process.env.REQUIRED_DB_CONNECTIONS);
# # const client = new Client({ connectionString: process.env.DB_CHECK_URL });

# # (async () => {
# #   await client.connect();
# #   try {
# #     const { rows } = await client.query(
# #       "SELECT current_setting('max_connections') AS max_connections",
# #     );
# #     const maxConnections = Number(rows[0]?.max_connections);
# #     if (!Number.isFinite(maxConnections) || maxConnections < required) {
# #       console.error(
# #         `ERROR: database max_connections (${maxConnections}) is below required ${required} (${process.env.DB_POOL_MAX} pool x ${process.env.MAX_INSTANCES} instances).`,
# #       );
# #       process.exitCode = 1;
# #       return;
# #     }
# #     console.log(
# #       `Database max_connections=${maxConnections} (required ${required}).`,
# #     );
# #   } finally {
# #     await client.end();
# #   }
# # })().catch((err) => {
# #   console.error(`ERROR: could not check database connection limit: ${err.message}`);
# #   process.exitCode = 1;
# # });
# # NODE
# # )
# # unset MIGRATION_URL MIGRATION_DATABASE_URL

# # # --- 5. Cloud Run deploy ----------------------------------------------------
# # # Build the non-secret environment list. Optional vars are omitted when empty
# # # because empty strings fail Joi's string validation at boot.
# # # FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, RAZORPAY_KEY_ID, and
# # # SCHEDULER_SA_EMAIL are already set via --set-secrets (they're in SECRET_NAMES),
# # # so we must NOT also set them as env vars. Cloud Run doesn't allow a variable
# # # to be both a secret and an env var simultaneously.
# # ENV_VARS=(
# #   "NODE_ENV=production"
# #   "JWT_ACCESS_EXPIRES_IN=${JWT_ACCESS_EXPIRES_IN}"
# #   "SMTP_HOST=${SMTP_HOST}"
# #   "SMTP_PORT=${SMTP_PORT}"
# #   "SMTP_SECURE=${SMTP_SECURE}"
# #   "SCHOOL_TIMEZONE=Asia/Kolkata"
# #   "DB_POOL_MAX=${DB_POOL_MAX}"
# # )
# # # if [[ -n "${CORS_ORIGINS}" ]]; then
# # #   ENV_VARS+=("CORS_ORIGINS=${CORS_ORIGINS}")
# # # fi
# # # if [[ -n "${SMTP_USER}" ]]; then
# # #   ENV_VARS+=("SMTP_USER=${SMTP_USER}")
# # # fi
# # # if [[ -n "${SMTP_FROM}" ]]; then
# # #   ENV_VARS+=("SMTP_FROM=${SMTP_FROM}")
# # # fi

# # # Always set CRON_AUDIENCE during the deploy: keep the existing URL on re-runs
# # # so the new revision doesn't briefly lose scheduler authentication, and use a
# # # placeholder on the first deploy until the real URL is resolved below.
# # EXISTING_URL="$(gcloud run services describe "${SERVICE}" \
# #   --region="${REGION}" \
# #   --project="${PROJECT_ID}" \
# #   --format='value(status.url)' 2>/dev/null || true)"
# # ENV_VARS+=("CRON_AUDIENCE=${EXISTING_URL:-https://placeholder.invalid}")

# # # Use a delimiter that cannot appear in values like FIREBASE_CLIENT_EMAIL
# # # (which contains '@'); gcloud lets us choose the list delimiter with ^~^.
# # # --no-cpu-throttling keeps CPU available after the request completes so
# # # background work (emails, push notifications) is not stalled by Cloud Run's
# # # default post-request throttling. This changes billing from request-duration
# # # to instance-duration.
# # gcloud run deploy "${SERVICE}" \
# #   --source="${BACKEND_DIR}" \
# #   --project="${PROJECT_ID}" \
# #   --region="${REGION}" \
# #   --platform=managed \
# #   --service-account="${RUNTIME_SA}" \
# #   --allow-unauthenticated \
# #   --timeout=600 \
# #   --min-instances=0 \
# #   --max-instances="${MAX_INSTANCES}" \
# #   --no-cpu-throttling \
# #   --set-secrets="${SECRETS_FLAG}" \
# #   --set-env-vars="^~^$(join_with '~' "${ENV_VARS[@]}")" \
# #   --quiet

# # URL="$(gcloud run services describe "${SERVICE}" \
# #   --region="${REGION}" \
# #   --project="${PROJECT_ID}" \
# #   --format='value(status.url)')"
# # if [[ -z "${URL}" ]]; then
# #   echo "ERROR: could not resolve Cloud Run service URL for ${SERVICE}." >&2
# #   exit 1
# # fi

# # # The service URL only exists after the first deploy; now set CRON_AUDIENCE to
# # # the exact URL Cloud Scheduler will put in the OIDC token audience.
# # gcloud run services update "${SERVICE}" \
# #   --region="${REGION}" \
# #   --project="${PROJECT_ID}" \
# #   --update-env-vars="CRON_AUDIENCE=${URL}" \
# #   --quiet

# # # --- 6. Cloud Scheduler -----------------------------------------------------
# # gcloud run services add-iam-policy-binding "${SERVICE}" \
# #   --member="serviceAccount:${SCHEDULER_SA}" \
# #   --role="roles/run.invoker" \
# #   --region="${REGION}" \
# #   --project="${PROJECT_ID}" \
# #   --quiet >/dev/null

# # upsert_scheduler_job \
# #   "${SERVICE}-attendance-seed" \
# #   "0 6 * * *" \
# #   "/v1/internal/attendance/seed"

# # upsert_scheduler_job \
# #   "${SERVICE}-attendance-remind" \
# #   "30 9 * * 1-6" \
# #   "/v1/internal/attendance/remind"

# # upsert_scheduler_job \
# #   "${SERVICE}-announcements-unpin-expired" \
# #   "15 * * * *" \
# #   "/v1/internal/announcements/unpin-expired"

# # upsert_scheduler_job \
# #   "${SERVICE}-fees-expire-pending" \
# #   "0 * * * *" \
# #   "/v1/internal/fees/expire-pending"



# #!/usr/bin/env bash
# set -euo pipefail

# # --- Configuration ----------------------------------------------------------
# PROJECT_ID="${PROJECT_ID:-your-gcp-project-id}"
# REGION="${REGION:-asia-south1}"
# SERVICE="${SERVICE:-nnpu-backend}"

# RUNTIME_SA_NAME="nnpu-backend-runtime"
# SCHEDULER_SA_NAME="scheduler-invoker"
# RUNTIME_SA="${RUNTIME_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
# SCHEDULER_SA="${SCHEDULER_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# # Redis-backed throttling is deployed, so multiple instances are safe.
# # Set MAX_INSTANCES=1 if running with in-memory throttling only.
# MAX_INSTANCES="${MAX_INSTANCES:-3}"
# # Each instance opens at most this many Postgres connections; total demand is
# # DB_POOL_MAX * MAX_INSTANCES (default 5 * 3 = 15). Section 4 checks the
# # database's max_connections against that product before deploying.
# DB_POOL_MAX="${DB_POOL_MAX:-5}"

# SECRET_NAMES=(
#   DATABASE_URL
#   JWT_SECRET
#   REDIS_URL
#   FIREBASE_PRIVATE_KEY
#   RAZORPAY_KEY_SECRET
#   RAZORPAY_WEBHOOK_SECRET
#   SMTP_PASS
#   FIREBASE_PROJECT_ID
#   FIREBASE_CLIENT_EMAIL
#   RAZORPAY_KEY_ID
#   SMTP_USER
#   SMTP_FROM
#   CORS_ORIGINS
#   DIRECT_URL
#   SCHEDULER_SA_EMAIL
# )

# # Non-secret runtime values. Override by exporting them before running.
# JWT_ACCESS_EXPIRES_IN="${JWT_ACCESS_EXPIRES_IN:-15m}"
# CORS_ORIGINS="${CORS_ORIGINS:-}"
# SMTP_HOST="${SMTP_HOST:-smtp.gmail.com}"
# SMTP_PORT="587"
# SMTP_SECURE="false"
# SMTP_USER="${SMTP_USER:-}"
# SMTP_FROM="${SMTP_FROM:-}"
# FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-}"
# FIREBASE_CLIENT_EMAIL="${FIREBASE_CLIENT_EMAIL:-}"
# RAZORPAY_KEY_ID="${RAZORPAY_KEY_ID:-}"
# SCHEDULER_SA_EMAIL="${SCHEDULER_SA_EMAIL:-}"

# SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# # --- Helpers ----------------------------------------------------------------
# # All helpers must be defined before the first call below. `read_secret_value`
# # used to sit after the "Read all secrets" loop that calls it, so the script
# # aborted immediately on line 62 with `read_secret_value: command not found`
# # (`set -e` turned exit 127 into a failed deploy).
# if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "your-gcp-project-id" ]]; then
#   echo "ERROR: Set PROJECT_ID at the top of this script or export PROJECT_ID." >&2
#   exit 1
# fi

# join_with() {
#   local delimiter="$1"
#   shift
#   local first=1
#   local out=""
#   local item
#   for item in "$@"; do
#     if (( first )); then
#       out="${item}"
#       first=0
#     else
#       out+="${delimiter}${item}"
#     fi
#   done
#   printf '%s' "${out}"
# }

# ensure_service_account() {
#   local name="$1"
#   local display_name="$2"
#   local email="${name}@${PROJECT_ID}.iam.gserviceaccount.com"
#   if ! gcloud iam service-accounts describe "${email}" \
#     --project="${PROJECT_ID}" >/dev/null 2>&1; then
#     gcloud iam service-accounts create "${name}" \
#       --display-name="${display_name}" \
#       --project="${PROJECT_ID}" \
#       --quiet
#   fi
# }

# # Read a secret from an environment variable or an interactive prompt. The
# # value is never echoed, passed as a command-line argument, or written to disk.
# read_secret_value() {
#   local name="$1"
#   if [[ -n "${!name:-}" ]]; then
#     SECRET_VALUE="${!name}"
#   else
#     if [[ ! -t 0 ]]; then
#       echo "ERROR: ${name} is not set and stdin is not a TTY for prompting." >&2
#       exit 1
#     fi
#     read -rsp "Enter value for ${name}: " SECRET_VALUE
#     printf '\n' >&2
#   fi
#   if [[ -z "${SECRET_VALUE:-}" ]]; then
#     echo "ERROR: value for ${name} is empty." >&2
#     exit 1
#   fi
# }

# upsert_scheduler_job() {
#   local job_name="$1"
#   local schedule="$2"
#   local path="$3"
#   local uri="${URL}${path}"
#   local common_args=(
#     --location="${REGION}"
#     --project="${PROJECT_ID}"
#     --schedule="${schedule}"
#     --time-zone="Asia/Kolkata"
#     --uri="${uri}"
#     --http-method=POST
#     --oidc-service-account-email="${SCHEDULER_SA}"
#     --oidc-token-audience="${URL}"
#     --max-retry-attempts=3
#     --attempt-deadline=180s
#     --quiet
#   )

#   if gcloud scheduler jobs describe "${job_name}" \
#     --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
#     gcloud scheduler jobs update http "${job_name}" "${common_args[@]}"
#   else
#     gcloud scheduler jobs create http "${job_name}" "${common_args[@]}"
#   fi
# }

# # --- Drop unset optional secrets --------------------------------------------
# # Optional values are left out entirely when empty: Secret Manager rejects empty
# # payloads, and empty strings fail Joi's string validation at boot.
# ACTIVE_SECRETS=()
# for secret in "${SECRET_NAMES[@]}"; do
#   case "${secret}" in
#     CORS_ORIGINS|DIRECT_URL)
#       if [[ -z "${!secret:-}" ]]; then
#         echo "Skipping optional ${secret} (not set)."
#         continue
#       fi
#       ;;
#   esac
#   ACTIVE_SECRETS+=("${secret}")
# done
# SECRET_NAMES=("${ACTIVE_SECRETS[@]}")

# # --- Read the secret values from env / prompt --------------------------------
# # This must happen before validation so secrets are available as env vars
# for secret in "${SECRET_NAMES[@]}"; do
#   read_secret_value "${secret}"
#   # Export the secret value as an environment variable for the rest of the script
#   export "${secret}=${SECRET_VALUE}"
#   unset SECRET_VALUE
# done

# # Validate required secrets are now available as env vars
# for var in FIREBASE_PROJECT_ID FIREBASE_CLIENT_EMAIL RAZORPAY_KEY_ID SMTP_USER SMTP_FROM SCHEDULER_SA_EMAIL; do
#   if [[ -z "${!var:-}" ]]; then
#     echo "ERROR: ${var} must be set (via Secret Manager or environment) before running this script." >&2
#     exit 1
#   fi
# done

# for var in MAX_INSTANCES DB_POOL_MAX; do
#   if ! [[ "${!var}" =~ ^[1-9][0-9]*$ ]]; then
#     echo "ERROR: ${var} must be a positive integer." >&2
#     exit 1
#   fi
# done

# # --- 1. Enable APIs ---------------------------------------------------------
# gcloud services enable \
#   run.googleapis.com \
#   cloudbuild.googleapis.com \
#   artifactregistry.googleapis.com \
#   secretmanager.googleapis.com \
#   cloudscheduler.googleapis.com \
#   --project="${PROJECT_ID}"

# # --- 2. Service accounts ----------------------------------------------------
# ensure_service_account "${RUNTIME_SA_NAME}" "NNPU backend runtime"
# ensure_service_account "${SCHEDULER_SA_NAME}" "Cloud Scheduler invoker"

# PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"

# # Allow Cloud Scheduler's service agent to mint OIDC tokens for scheduler-invoker.
# gcloud iam service-accounts add-iam-policy-binding "${SCHEDULER_SA}" \
#   --member="serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-cloudscheduler.iam.gserviceaccount.com" \
#   --role="roles/iam.serviceAccountTokenCreator" \
#   --project="${PROJECT_ID}" \
#   --quiet >/dev/null

# # --- 3. Secret Manager ------------------------------------------------------
# MIGRATION_DATABASE_URL=""
# for secret in "${SECRET_NAMES[@]}"; do
#   read_secret_value "${secret}"

#   if [[ "${secret}" == "DATABASE_URL" ]]; then
#     MIGRATION_DATABASE_URL="${SECRET_VALUE}"
#   fi

#   if gcloud secrets describe "${secret}" \
#     --project="${PROJECT_ID}" >/dev/null 2>&1; then
#     printf '%s' "${SECRET_VALUE}" | gcloud secrets versions add "${secret}" \
#       --data-file=- \
#       --project="${PROJECT_ID}" >/dev/null
#   else
#     printf '%s' "${SECRET_VALUE}" | gcloud secrets create "${secret}" \
#       --data-file=- \
#       --replication-policy="automatic" \
#       --project="${PROJECT_ID}" >/dev/null
#   fi
#   unset SECRET_VALUE

#   gcloud secrets add-iam-policy-binding "${secret}" \
#     --member="serviceAccount:${RUNTIME_SA}" \
#     --role="roles/secretmanager.secretAccessor" \
#     --project="${PROJECT_ID}" \
#     --quiet >/dev/null
# done

# SECRET_MAPPINGS=()
# for secret in "${SECRET_NAMES[@]}"; do
#   SECRET_MAPPINGS+=("${secret}=${secret}:latest")
# done
# SECRETS_FLAG="$(join_with ',' "${SECRET_MAPPINGS[@]}")"

# # --- 4. Database migrations ------------------------------------------------
# # Apply pending migrations before Cloud Run starts serving the new revision:
# # new code that expects a column must never reach traffic before the column
# # exists. Prefer DIRECT_URL (Neon direct/non-pooled) when exported; otherwise
# # fall back to the DATABASE_URL read above for Secret Manager.
# MIGRATION_URL="${DIRECT_URL:-${MIGRATION_DATABASE_URL}}"
# if [[ -z "${MIGRATION_URL}" ]]; then
#   echo "ERROR: DIRECT_URL (or DATABASE_URL) is required to run prisma migrate deploy." >&2
#   exit 1
# fi
# if [[ ! -x "${BACKEND_DIR}/node_modules/.bin/prisma" ]]; then
#   echo "ERROR: backend dependencies are not installed; run 'npm ci' in backend/ first." >&2
#   exit 1
# fi
# (
#   cd "${BACKEND_DIR}"
#   DIRECT_URL="${MIGRATION_URL}" npx prisma migrate deploy
# )

# # Each Cloud Run instance can open up to DB_POOL_MAX connections, so
# # MAX_INSTANCES copies need DB_POOL_MAX * MAX_INSTANCES on the database.
# REQUIRED_DB_CONNECTIONS=$((DB_POOL_MAX * MAX_INSTANCES))
# echo "Checking database connection limit: ${REQUIRED_DB_CONNECTIONS} required (${DB_POOL_MAX} pool x ${MAX_INSTANCES} instances)..."
# (
#   cd "${BACKEND_DIR}"
#   DB_CHECK_URL="${MIGRATION_URL}" \
#   REQUIRED_DB_CONNECTIONS="${REQUIRED_DB_CONNECTIONS}" \
#   DB_POOL_MAX="${DB_POOL_MAX}" \
#   MAX_INSTANCES="${MAX_INSTANCES}" \
#   node - <<'NODE'
# const { Client } = require('pg');

# const required = Number(process.env.REQUIRED_DB_CONNECTIONS);
# const client = new Client({ connectionString: process.env.DB_CHECK_URL });

# (async () => {
#   await client.connect();
#   try {
#     const { rows } = await client.query(
#       "SELECT current_setting('max_connections') AS max_connections",
#     );
#     const maxConnections = Number(rows[0]?.max_connections);
#     if (!Number.isFinite(maxConnections) || maxConnections < required) {
#       console.error(
#         `ERROR: database max_connections (${maxConnections}) is below required ${required} (${process.env.DB_POOL_MAX} pool x ${process.env.MAX_INSTANCES} instances).`,
#       );
#       process.exitCode = 1;
#       return;
#     }
#     console.log(
#       `Database max_connections=${maxConnections} (required ${required}).`,
#     );
#   } finally {
#     await client.end();
#   }
# })().catch((err) => {
#   console.error(`ERROR: could not check database connection limit: ${err.message}`);
#   process.exitCode = 1;
# });
# NODE
# )
# unset MIGRATION_URL MIGRATION_DATABASE_URL

# # --- 5. Cloud Run deploy ----------------------------------------------------
# # Build the non-secret environment list.
# # Every name in SECRET_NAMES reaches the app through --set-secrets, so it must
# # NOT also be listed here. Cloud Run doesn't allow a variable to be both a
# # secret and an env var.
# ENV_VARS=(
#   "NODE_ENV=production"
#   "JWT_ACCESS_EXPIRES_IN=${JWT_ACCESS_EXPIRES_IN}"
#   "SMTP_HOST=${SMTP_HOST}"
#   "SMTP_PORT=${SMTP_PORT}"
#   "SMTP_SECURE=${SMTP_SECURE}"
#   "SCHOOL_TIMEZONE=Asia/Kolkata"
#   "DB_POOL_MAX=${DB_POOL_MAX}"
# )
# # CRON_AUDIENCE may have been previously set as a secret in older versions.
# # Always try to remove any existing secret reference first (harmless if absent),
# # then set as env var.
# EXISTING_URL="$(gcloud run services describe "${SERVICE}" \
#   --region="${REGION}" \
#   --project="${PROJECT_ID}" \
#   --format='value(status.url)' 2>/dev/null || true)"
# # Remove CRON_AUDIENCE secret reference if it exists (no-op if not present)
# gcloud run services update "${SERVICE}" \
#   --region="${REGION}" \
#   --project="${PROJECT_ID}" \
#   --remove-secrets="CRON_AUDIENCE" \
#   --quiet 2>/dev/null || true
# ENV_VARS+=("CRON_AUDIENCE=${EXISTING_URL:-https://placeholder.invalid}")

# # Use a delimiter that cannot appear in values like FIREBASE_CLIENT_EMAIL
# # (which contains '@'); gcloud lets us choose the list delimiter with ^~^.
# # --no-cpu-throttling keeps CPU available after the request completes so
# # background work (emails, push notifications) is not stalled by Cloud Run's
# # default post-request throttling. This changes billing from request-duration
# # to instance-duration.
# gcloud run deploy "${SERVICE}" \
#   --source="${BACKEND_DIR}" \
#   --project="${PROJECT_ID}" \
#   --region="${REGION}" \
#   --platform=managed \
#   --service-account="${RUNTIME_SA}" \
#   --allow-unauthenticated \
#   --timeout=600 \
#   --min-instances=0 \
#   --max-instances="${MAX_INSTANCES}" \
#   --no-cpu-throttling \
#   --set-secrets="${SECRETS_FLAG}" \
#   --set-env-vars="^~^$(join_with '~' "${ENV_VARS[@]}")" \
#   --quiet

# URL="$(gcloud run services describe "${SERVICE}" \
#   --region="${REGION}" \
#   --project="${PROJECT_ID}" \
#   --format='value(status.url)')"
# if [[ -z "${URL}" ]]; then
#   echo "ERROR: could not resolve Cloud Run service URL for ${SERVICE}." >&2
#   exit 1
# fi

# # The service URL only exists after the first deploy; now set CRON_AUDIENCE to
# # the exact URL Cloud Scheduler will put in the OIDC token audience.
# gcloud run services update "${SERVICE}" \
#   --region="${REGION}" \
#   --project="${PROJECT_ID}" \
#   --update-env-vars="CRON_AUDIENCE=${URL}" \
#   --quiet

# # --- 6. Cloud Scheduler -----------------------------------------------------
# gcloud run services add-iam-policy-binding "${SERVICE}" \
#   --member="serviceAccount:${SCHEDULER_SA}" \
#   --role="roles/run.invoker" \
#   --region="${REGION}" \
#   --project="${PROJECT_ID}" \
#   --quiet >/dev/null

# upsert_scheduler_job \
#   "${SERVICE}-attendance-seed" \
#   "0 6 * * *" \
#   "/v1/internal/attendance/seed"

# upsert_scheduler_job \
#   "${SERVICE}-attendance-remind" \
#   "30 9 * * 1-6" \
#   "/v1/internal/attendance/remind"

# upsert_scheduler_job \
#   "${SERVICE}-announcements-unpin-expired" \
#   "15 * * * *" \
#   "/v1/internal/announcements/unpin-expired"

# upsert_scheduler_job \
#   "${SERVICE}-fees-expire-pending" \
#   "0 * * * *" \
#   "/v1/internal/fees/expire-pending"





#!/usr/bin/env bash
set -euo pipefail

# --- Configuration ----------------------------------------------------------
PROJECT_ID="${PROJECT_ID:-your-gcp-project-id}"
REGION="${REGION:-asia-south1}"
SERVICE="${SERVICE:-nnpu-backend}"

RUNTIME_SA_NAME="nnpu-backend-runtime"
SCHEDULER_SA_NAME="scheduler-invoker"
RUNTIME_SA="${RUNTIME_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
SCHEDULER_SA="${SCHEDULER_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

# Redis-backed throttling is deployed, so multiple instances are safe.
# Set MAX_INSTANCES=1 if running with in-memory throttling only.
MAX_INSTANCES="${MAX_INSTANCES:-3}"
# Each instance opens at most this many Postgres connections; total demand is
# DB_POOL_MAX * MAX_INSTANCES (default 15 * 3 = 45). Section 4 checks the
# database's max_connections against that product before deploying.
DB_POOL_MAX="${DB_POOL_MAX:-15}"
SLOW_REQUEST_MS="${SLOW_REQUEST_MS:-1000}"
SLOW_QUERY_MS="${SLOW_QUERY_MS:-200}"

SECRET_NAMES=(
  DATABASE_URL
  JWT_SECRET
  # Optional shared fallback Redis URL; skipped when unset. Per-module URLs
  # below are preferred, and each module falls back to REDIS_URL if omitted.
  REDIS_URL
  REDIS_AUTH_URL
  REDIS_PROFILE_URL
  REDIS_TIMETABLE_URL
  REDIS_ATTENDANCE_URL
  REDIS_CALENDAR_URL
  REDIS_ANNOUNCEMENT_URL
  REDIS_SECTIONS_URL
  REDIS_THROTTLE_URL
  FIREBASE_PRIVATE_KEY
  RAZORPAY_KEY_SECRET
  RAZORPAY_WEBHOOK_SECRET
  SMTP_PASS
  FIREBASE_PROJECT_ID
  FIREBASE_CLIENT_EMAIL
  RAZORPAY_KEY_ID
  SMTP_USER
  SMTP_FROM
  CORS_ORIGINS
  DIRECT_URL
  SCHEDULER_SA_EMAIL
  SMS_NNPU_API_KEY
)

# Non-secret runtime values. Override by exporting them before running.
JWT_ACCESS_EXPIRES_IN="${JWT_ACCESS_EXPIRES_IN:-15m}"
CORS_ORIGINS="${CORS_ORIGINS:-}"
SMTP_HOST="${SMTP_HOST:-smtp.gmail.com}"
SMTP_PORT="587"
SMTP_SECURE="false"
SMTP_USER="${SMTP_USER:-}"
SMTP_FROM="${SMTP_FROM:-}"
FIREBASE_PROJECT_ID="${FIREBASE_PROJECT_ID:-}"
FIREBASE_CLIENT_EMAIL="${FIREBASE_CLIENT_EMAIL:-}"
RAZORPAY_KEY_ID="${RAZORPAY_KEY_ID:-}"
SCHEDULER_SA_EMAIL="${SCHEDULER_SA_EMAIL:-}"
SMS_SERVER_URL="${SMS_SERVER_URL:-}"
SMS_CRON_SCHEDULE="${SMS_CRON_SCHEDULE:-0 10 * * 1-6}"
SMS_ALERT_AFTER_MINUTES="${SMS_ALERT_AFTER_MINUTES:-15}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

# --- Helpers ----------------------------------------------------------------
# All helpers must be defined before the first call below. `read_secret_value`
# used to sit after the "Read all secrets" loop that calls it, so the script
# aborted immediately on line 62 with `read_secret_value: command not found`
# (`set -e` turned exit 127 into a failed deploy).
if [[ -z "${PROJECT_ID}" || "${PROJECT_ID}" == "your-gcp-project-id" ]]; then
  echo "ERROR: Set PROJECT_ID at the top of this script or export PROJECT_ID." >&2
  exit 1
fi

join_with() {
  local delimiter="$1"
  shift
  local first=1
  local out=""
  local item
  for item in "$@"; do
    if (( first )); then
      out="${item}"
      first=0
    else
      out+="${delimiter}${item}"
    fi
  done
  printf '%s' "${out}"
}

ensure_service_account() {
  local name="$1"
  local display_name="$2"
  local email="${name}@${PROJECT_ID}.iam.gserviceaccount.com"
  if ! gcloud iam service-accounts describe "${email}" \
    --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud iam service-accounts create "${name}" \
      --display-name="${display_name}" \
      --project="${PROJECT_ID}" \
      --quiet
  fi
}

# Read a secret from an environment variable or an interactive prompt. The
# value is never echoed, passed as a command-line argument, or written to disk.
read_secret_value() {
  local name="$1"
  if [[ -n "${!name:-}" ]]; then
    SECRET_VALUE="${!name}"
  else
    if [[ ! -t 0 ]]; then
      echo "ERROR: ${name} is not set and stdin is not a TTY for prompting." >&2
      exit 1
    fi
    read -rsp "Enter value for ${name}: " SECRET_VALUE
    printf '\n' >&2
  fi
  if [[ -z "${SECRET_VALUE:-}" ]]; then
    echo "ERROR: value for ${name} is empty." >&2
    exit 1
  fi
}

upsert_scheduler_job() {
  local job_name="$1"
  local schedule="$2"
  local path="$3"
  local uri="${URL}${path}"
  local common_args=(
    --location="${REGION}"
    --project="${PROJECT_ID}"
    --schedule="${schedule}"
    --time-zone="Asia/Kolkata"
    --uri="${uri}"
    --http-method=POST
    --oidc-service-account-email="${SCHEDULER_SA}"
    --oidc-token-audience="${URL}"
    --max-retry-attempts=3
    --attempt-deadline=180s
    --quiet
  )

  if gcloud scheduler jobs describe "${job_name}" \
    --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud scheduler jobs update http "${job_name}" "${common_args[@]}"
  else
    gcloud scheduler jobs create http "${job_name}" "${common_args[@]}"
  fi
}

# --- Drop unset optional secrets --------------------------------------------
# Optional values are left out entirely when empty: Secret Manager rejects empty
# payloads, and empty strings fail Joi's string validation at boot.
ACTIVE_SECRETS=()
for secret in "${SECRET_NAMES[@]}"; do
  case "${secret}" in
    CORS_ORIGINS|DIRECT_URL|REDIS_URL|REDIS_AUTH_URL|REDIS_PROFILE_URL|REDIS_TIMETABLE_URL|REDIS_ATTENDANCE_URL|REDIS_CALENDAR_URL|REDIS_ANNOUNCEMENT_URL|REDIS_SECTIONS_URL|REDIS_THROTTLE_URL)
      if [[ -z "${!secret:-}" ]]; then
        echo "Skipping optional ${secret} (not set)."
        continue
      fi
      ;;
  esac
  ACTIVE_SECRETS+=("${secret}")
done
SECRET_NAMES=("${ACTIVE_SECRETS[@]}")

# --- Read the secret values from env / prompt --------------------------------
# This must happen before validation so secrets are available as env vars
for secret in "${SECRET_NAMES[@]}"; do
  read_secret_value "${secret}"
  # Export the secret value as an environment variable for the rest of the script
  export "${secret}=${SECRET_VALUE}"
  unset SECRET_VALUE
done

# Validate required secrets are now available as env vars
for var in FIREBASE_PROJECT_ID FIREBASE_CLIENT_EMAIL RAZORPAY_KEY_ID SMTP_USER SMTP_FROM SCHEDULER_SA_EMAIL; do
  if [[ -z "${!var:-}" ]]; then
    echo "ERROR: ${var} must be set (via Secret Manager or environment) before running this script." >&2
    exit 1
  fi
done

if [[ -z "${SMS_SERVER_URL:-}" || ! "${SMS_SERVER_URL}" =~ ^https:// ]]; then
  echo "ERROR: SMS_SERVER_URL must be set to the VimaSMS server HTTPS URL (e.g. https://vimasms.example.com)." >&2
  exit 1
fi
if ! [[ "${SMS_ALERT_AFTER_MINUTES}" =~ ^[1-9][0-9]*$ ]]; then
  echo "ERROR: SMS_ALERT_AFTER_MINUTES must be a positive integer." >&2
  exit 1
fi

for var in MAX_INSTANCES DB_POOL_MAX SLOW_REQUEST_MS SLOW_QUERY_MS; do
  if ! [[ "${!var}" =~ ^[1-9][0-9]*$ ]]; then
    echo "ERROR: ${var} must be a positive integer." >&2
    exit 1
  fi
done

for redis_db_var in \
  REDIS_AUTH_DB REDIS_PROFILE_DB REDIS_TIMETABLE_DB REDIS_ATTENDANCE_DB \
  REDIS_CALENDAR_DB REDIS_ANNOUNCEMENT_DB REDIS_SECTIONS_DB REDIS_THROTTLE_DB; do
  if [[ -n "${!redis_db_var:-}" ]] && ! [[ "${!redis_db_var}" =~ ^([0-9]|1[0-5])$ ]]; then
    echo "ERROR: ${redis_db_var} must be an integer between 0 and 15." >&2
    exit 1
  fi
done

# Every module client must have a URL: either its own REDIS_<MODULE>_URL or
# the optional shared REDIS_URL fallback.
for redis_url_var in \
  REDIS_AUTH_URL REDIS_PROFILE_URL REDIS_TIMETABLE_URL REDIS_ATTENDANCE_URL \
  REDIS_CALENDAR_URL REDIS_ANNOUNCEMENT_URL REDIS_SECTIONS_URL REDIS_THROTTLE_URL; do
  if [[ -z "${!redis_url_var:-}" && -z "${REDIS_URL:-}" ]]; then
    echo "ERROR: ${redis_url_var} or REDIS_URL must be set." >&2
    exit 1
  fi
done

# --- 1. Enable APIs ---------------------------------------------------------
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  cloudscheduler.googleapis.com \
  --project="${PROJECT_ID}"

# --- 2. Service accounts ----------------------------------------------------
ensure_service_account "${RUNTIME_SA_NAME}" "NNPU backend runtime"
ensure_service_account "${SCHEDULER_SA_NAME}" "Cloud Scheduler invoker"

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"

# Allow Cloud Scheduler's service agent to mint OIDC tokens for scheduler-invoker.
gcloud iam service-accounts add-iam-policy-binding "${SCHEDULER_SA}" \
  --member="serviceAccount:service-${PROJECT_NUMBER}@gcp-sa-cloudscheduler.iam.gserviceaccount.com" \
  --role="roles/iam.serviceAccountTokenCreator" \
  --project="${PROJECT_ID}" \
  --quiet >/dev/null

# --- 3. Secret Manager ------------------------------------------------------
MIGRATION_DATABASE_URL=""
for secret in "${SECRET_NAMES[@]}"; do
  read_secret_value "${secret}"

  if [[ "${secret}" == "DATABASE_URL" ]]; then
    MIGRATION_DATABASE_URL="${SECRET_VALUE}"
  fi

  # Add a version only when the value changed, so versions don't pile up.
  if gcloud secrets describe "${secret}" \
    --project="${PROJECT_ID}" >/dev/null 2>&1; then
    CURRENT_VALUE="$(gcloud secrets versions access latest --secret="${secret}" \
      --project="${PROJECT_ID}" 2>/dev/null || true)"
    [[ "${CURRENT_VALUE}" == "${SECRET_VALUE}" ]] || printf '%s' "${SECRET_VALUE}" | gcloud secrets versions add "${secret}" \
      --data-file=- \
      --project="${PROJECT_ID}" >/dev/null
  else
    printf '%s' "${SECRET_VALUE}" | gcloud secrets create "${secret}" \
      --data-file=- \
      --replication-policy="automatic" \
      --project="${PROJECT_ID}" >/dev/null
  fi
  unset SECRET_VALUE CURRENT_VALUE

  gcloud secrets add-iam-policy-binding "${secret}" \
    --member="serviceAccount:${RUNTIME_SA}" \
    --role="roles/secretmanager.secretAccessor" \
    --project="${PROJECT_ID}" \
    --quiet >/dev/null
done

SECRET_MAPPINGS=()
for secret in "${SECRET_NAMES[@]}"; do
  # DIRECT_URL is only for local `prisma migrate deploy`; keep it out of the
  # runtime container so the app never receives a non-pooled DB URL.
  if [[ "${secret}" == "DIRECT_URL" ]]; then
    continue
  fi
  SECRET_MAPPINGS+=("${secret}=${secret}:latest")
done
SECRETS_FLAG="$(join_with ',' "${SECRET_MAPPINGS[@]}")"

# --- 4. Database migrations ------------------------------------------------
# Apply pending migrations before Cloud Run starts serving the new revision:
# new code that expects a column must never reach traffic before the column
# exists. Prefer DIRECT_URL (Neon direct/non-pooled) when exported; otherwise
# fall back to the DATABASE_URL read above for Secret Manager.
MIGRATION_URL="${DIRECT_URL:-${MIGRATION_DATABASE_URL}}"
if [[ -z "${MIGRATION_URL}" ]]; then
  echo "ERROR: DIRECT_URL (or DATABASE_URL) is required to run prisma migrate deploy." >&2
  exit 1
fi
if [[ ! -x "${BACKEND_DIR}/node_modules/.bin/prisma" ]]; then
  echo "ERROR: backend dependencies are not installed; run 'npm ci' in backend/ first." >&2
  exit 1
fi
(
  cd "${BACKEND_DIR}"
  DIRECT_URL="${MIGRATION_URL}" npx prisma migrate deploy
)

# Each Cloud Run instance can open up to DB_POOL_MAX connections, so
# MAX_INSTANCES copies need DB_POOL_MAX * MAX_INSTANCES on the database.
REQUIRED_DB_CONNECTIONS=$((DB_POOL_MAX * MAX_INSTANCES))
echo "Checking database connection limit: ${REQUIRED_DB_CONNECTIONS} required (${DB_POOL_MAX} pool x ${MAX_INSTANCES} instances)..."
(
  cd "${BACKEND_DIR}"
  DB_CHECK_URL="${MIGRATION_URL}" \
  REQUIRED_DB_CONNECTIONS="${REQUIRED_DB_CONNECTIONS}" \
  DB_POOL_MAX="${DB_POOL_MAX}" \
  MAX_INSTANCES="${MAX_INSTANCES}" \
  node - <<'NODE'
const { Client } = require('pg');

const required = Number(process.env.REQUIRED_DB_CONNECTIONS);
const client = new Client({ connectionString: process.env.DB_CHECK_URL });

(async () => {
  await client.connect();
  try {
    const { rows } = await client.query(
      "SELECT current_setting('max_connections') AS max_connections",
    );
    const maxConnections = Number(rows[0]?.max_connections);
    if (!Number.isFinite(maxConnections) || maxConnections < required) {
      console.error(
        `ERROR: database max_connections (${maxConnections}) is below required ${required} (${process.env.DB_POOL_MAX} pool x ${process.env.MAX_INSTANCES} instances).`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(
      `Database max_connections=${maxConnections} (required ${required}).`,
    );
  } finally {
    await client.end();
  }
})().catch((err) => {
  console.error(`ERROR: could not check database connection limit: ${err.message}`);
  process.exitCode = 1;
});
NODE
)
unset MIGRATION_URL MIGRATION_DATABASE_URL

# --- 5. Cloud Run deploy ----------------------------------------------------
# Build the non-secret environment list.
# Every name in SECRET_NAMES (except DIRECT_URL, which is intentionally not
# mounted) reaches the app through --set-secrets, so it must NOT also be listed
# here. Cloud Run doesn't allow a variable to be both a secret and an env var.
ENV_VARS=(
  "NODE_ENV=production"
  "JWT_ACCESS_EXPIRES_IN=${JWT_ACCESS_EXPIRES_IN}"
  "SMTP_HOST=${SMTP_HOST}"
  "SMTP_PORT=${SMTP_PORT}"
  "SMTP_SECURE=${SMTP_SECURE}"
  "SCHOOL_TIMEZONE=Asia/Kolkata"
  "DB_POOL_MAX=${DB_POOL_MAX}"
  "SLOW_REQUEST_MS=${SLOW_REQUEST_MS}"
  "SLOW_QUERY_MS=${SLOW_QUERY_MS}"
  "SMS_SERVER_URL=${SMS_SERVER_URL}"
  "SMS_ALERT_AFTER_MINUTES=${SMS_ALERT_AFTER_MINUTES}"
)
for redis_db_var in \
  REDIS_AUTH_DB REDIS_PROFILE_DB REDIS_TIMETABLE_DB REDIS_ATTENDANCE_DB \
  REDIS_CALENDAR_DB REDIS_ANNOUNCEMENT_DB REDIS_SECTIONS_DB REDIS_THROTTLE_DB; do
  if [[ -n "${!redis_db_var:-}" ]]; then
    ENV_VARS+=("${redis_db_var}=${!redis_db_var}")
  fi
done
# CRON_AUDIENCE may have been previously set as a secret in older versions.
# Always try to remove any existing secret reference first (harmless if absent),
# then set as env var.
EXISTING_URL="$(gcloud run services describe "${SERVICE}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --format='value(status.url)' 2>/dev/null || true)"
# Remove CRON_AUDIENCE secret reference if it exists (no-op if not present)
gcloud run services update "${SERVICE}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --remove-secrets="CRON_AUDIENCE" \
  --quiet 2>/dev/null || true
ENV_VARS+=("CRON_AUDIENCE=${EXISTING_URL:-https://placeholder.invalid}")

# Use a delimiter that cannot appear in values like FIREBASE_CLIENT_EMAIL
# (which contains '@'); gcloud lets us choose the list delimiter with ^~^.
# --cpu-throttling bills only while requests are handled. Work that continues
# after a response (emails, push notifications) can stall. Switch back to
# --no-cpu-throttling if that happens.
gcloud run deploy "${SERVICE}" \
  --source="${BACKEND_DIR}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --platform=managed \
  --service-account="${RUNTIME_SA}" \
  --allow-unauthenticated \
  --timeout=600 \
  --min-instances=0 \
  --max-instances="${MAX_INSTANCES}" \
  --cpu-throttling \
  --cpu=1 \
  --memory=512Mi \
  --set-secrets="${SECRETS_FLAG}" \
  --set-env-vars="^~^$(join_with '~' "${ENV_VARS[@]}")" \
  --quiet

URL="$(gcloud run services describe "${SERVICE}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --format='value(status.url)')"
if [[ -z "${URL}" ]]; then
  echo "ERROR: could not resolve Cloud Run service URL for ${SERVICE}." >&2
  exit 1
fi

# The service URL only exists after the first deploy; now set CRON_AUDIENCE to
# the exact URL Cloud Scheduler will put in the OIDC token audience.
gcloud run services update "${SERVICE}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --update-env-vars="CRON_AUDIENCE=${URL}" \
  --quiet

# --- 6. Cloud Scheduler -----------------------------------------------------
gcloud run services add-iam-policy-binding "${SERVICE}" \
  --member="serviceAccount:${SCHEDULER_SA}" \
  --role="roles/run.invoker" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --quiet >/dev/null

upsert_scheduler_job \
  "${SERVICE}-attendance-seed" \
  "0 6 * * *" \
  "/v1/internal/attendance/seed"

upsert_scheduler_job \
  "${SERVICE}-attendance-remind" \
  "30 9 * * 1-6" \
  "/v1/internal/attendance/remind"

upsert_scheduler_job \
  "${SERVICE}-attendance-sms-dispatch" \
  "${SMS_CRON_SCHEDULE}" \
  "/v1/internal/attendance/sms-dispatch"

upsert_scheduler_job \
  "${SERVICE}-attendance-sms-alert" \
  "*/5 * * * *" \
  "/v1/internal/attendance/sms-alert-check"

upsert_scheduler_job \
  "${SERVICE}-announcements-unpin-expired" \
  "0 * * * *" \
  "/v1/internal/announcements/unpin-expired"

upsert_scheduler_job \
  "${SERVICE}-fees-expire-pending" \
  "0 * * * *" \
  "/v1/internal/fees/expire-pending"

upsert_scheduler_job \
  "${SERVICE}-library-expire-holds" \
  "10 0 * * *" \
  "/v1/internal/library/expire-holds"

upsert_scheduler_job \
  "${SERVICE}-library-due-reminders" \
  "0 8 * * *" \
  "/v1/internal/library/due-reminders"