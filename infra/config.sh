# Where Task Focuser lives, read by infra/deploy.sh. This file is committed:
# settings only, never secrets (those go in GitHub secrets and the .env files).
APP_DOMAIN=taskfocuser.chloesneddon.com
API_DOMAIN=api.taskfocuser.chloesneddon.com
# Route 53 -> Hosted zones -> your domain -> Hosted zone ID (starts with Z)
HOSTED_ZONE_ID=Z0575966Q2ICLWHA9UJ0

