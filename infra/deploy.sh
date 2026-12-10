#!/usr/bin/env bash
# Deploys Task Focuser to AWS: certificate (us-east-1), backend + hosting
# (us-west-2, next to Supabase), then builds and uploads the web app.
#
# Normally GitHub Actions runs this on every push to main
# (.github/workflows/deploy.yml). To run it from your laptop instead:
#   1. Log in to AWS:          aws login
#   2. Run from anywhere:      infra/deploy.sh
#
# Settings come from environment variables when they're set (GitHub Actions
# passes its secrets and variables that way), otherwise from service/.env and
# task_focuser/.env. Safe to re-run: each step only changes what's different.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
source infra/config.sh

REGION=us-west-2
STACK=task-focuser
CERT_STACK=task-focuser-cert

# Read one KEY=value from a .env file without running it as shell. Empty if
# the file or key is missing (as in GitHub Actions, which has no .env files).
env_value() {
  [ -f "$1" ] || return 0
  { grep -E "^$2=" "$1" || true; } | tail -1 | cut -d= -f2- | sed -E 's/^"(.*)"$/\1/'
}
DATABASE_URL="${DATABASE_URL:-$(env_value service/.env DATABASE_URL)}"
SUPABASE_URL="${SUPABASE_URL:-$(env_value service/.env SUPABASE_URL)}"
NTFY_BASE_URL="${NTFY_BASE_URL:-$(env_value service/.env NTFY_BASE_URL)}"
: "${DATABASE_URL:?missing DATABASE_URL (GitHub secret, or service/.env)}"
: "${SUPABASE_URL:?missing SUPABASE_URL (GitHub variable, or service/.env)}"
: "${HOSTED_ZONE_ID:?missing HOSTED_ZONE_ID in infra/config.sh}"

# Keep secrets out of the terminal: SAM prints parameter values in its summary.
export DATABASE_URL
hide_secrets() {
  perl -pe 's/\Q$ENV{DATABASE_URL}\E/<hidden>/g'
}

output() { # stack region key
  aws cloudformation describe-stacks --stack-name "$1" --region "$2" \
    --query "Stacks[0].Outputs[?OutputKey=='$3'].OutputValue" --output text
}

echo "==> Certificate for $APP_DOMAIN and $API_DOMAIN (us-east-1)"
aws cloudformation deploy \
  --region us-east-1 \
  --stack-name "$CERT_STACK" \
  --template-file infra/certificate.yaml \
  --no-fail-on-empty-changeset \
  --parameter-overrides AppDomain="$APP_DOMAIN" ApiDomain="$API_DOMAIN" HostedZoneId="$HOSTED_ZONE_ID"
CERT_ARN="$(output "$CERT_STACK" us-east-1 CertificateArn)"

echo "==> Backend and hosting ($REGION)"
rm -rf infra/.aws-sam/package && mkdir -p infra/.aws-sam/package
cp -R service/src service/package.json service/package-lock.json infra/.aws-sam/package/
sam build --template-file infra/template.yaml --build-dir infra/.aws-sam/build
sam deploy \
  --template-file infra/.aws-sam/build/template.yaml \
  --region "$REGION" \
  --stack-name "$STACK" \
  --capabilities CAPABILITY_IAM \
  --resolve-s3 \
  --no-confirm-changeset \
  --no-fail-on-empty-changeset \
  --parameter-overrides \
    AppDomain="$APP_DOMAIN" \
    ApiDomain="$API_DOMAIN" \
    HostedZoneId="$HOSTED_ZONE_ID" \
    CertificateArn="$CERT_ARN" \
    DatabaseUrl="$DATABASE_URL" \
    SupabaseUrl="$SUPABASE_URL" \
    NtfyBaseUrl="${NTFY_BASE_URL:-https://ntfy.sh}" \
  2>&1 | hide_secrets
[ "${PIPESTATUS[0]}" -eq 0 ] || exit 1

BUCKET="$(output "$STACK" "$REGION" FrontendBucketName)"
DIST_ID="$(output "$STACK" "$REGION" FrontendDistributionId)"

echo "==> Web app"
# Values set here win over task_focuser/.env, which still supplies the
# public Supabase URL and publishable key.
# In GitHub Actions the publishable key comes from a repository variable.
export VITE_SUPABASE_URL="${VITE_SUPABASE_URL:-$SUPABASE_URL}"
(cd task_focuser && VITE_API_URL="https://$API_DOMAIN" npm run build)
# Hashed assets never change, so browsers can keep them; index.html is
# always re-checked so a new deploy shows up straight away.
aws s3 sync task_focuser/dist/assets "s3://$BUCKET/assets" --delete \
  --cache-control "public,max-age=31536000,immutable"
aws s3 sync task_focuser/dist "s3://$BUCKET" --delete --exclude "assets/*" \
  --cache-control "no-cache"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" \
  --query Invalidation.Id --output text >/dev/null

echo "==> Checking https://$API_DOMAIN/health"
# Retries: on the very first deploy, the new DNS name can take a few minutes to appear.
curl -fsS --retry 10 --retry-delay 30 --retry-all-errors "https://$API_DOMAIN/health" && echo
echo "Done: https://$APP_DOMAIN"
