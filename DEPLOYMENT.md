# Production deployment and recovery

The production stack is prepared for a fresh PostgreSQL database, persistent uploaded images, staff login and an optional automatic HTTPS edge. The remaining external inputs are a server with Docker Compose v2, DNS names, an administrator identity, SMS credentials and a ZarinPal merchant ID. Python 3.10+ runs the operations CLI on Windows or Linux. Run commands from the repository root; on systems where Python is named `python3`, substitute it below.

## Prepare the private configuration

```sh
python scripts/production.py generate-env
```

This creates ignored `.local/production.env` with separate cryptographically random Django, database and administrator secrets. It refuses to overwrite any existing file. Secret values are never printed. Linux permissions are `0600`; on Windows keep the repository and `.local` folder within your private user account and restrict access with the filesystem ACL. Do not attach this file to tickets, paste `docker compose config` output, or commit it. Keep an encrypted off-server copy of the configuration as well as backups: database/media backups intentionally exclude secrets.

Edit only `.local/production.env` when the purchased values are available:

| Value | Required configuration |
| --- | --- |
| `STORE_DOMAIN`, `API_DOMAIN`, `ADMIN_DOMAIN` | Three DNS hostnames pointing to the server, without scheme/path |
| `ACME_EMAIL` | Certificate contact address |
| `NEXT_PUBLIC_SITE_URL` | `https://` followed by the storefront hostname |
| `NEXT_PUBLIC_API_URL`, `VITE_API_URL` | Identical `https://<API_DOMAIN>/api/v1` |
| `ALLOWED_HOSTS` | API hostname plus `localhost,127.0.0.1`; add other intentional API hosts explicitly |
| `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` | Comma-separated `https://` storefront and admin origins |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_MOBILE` | Owner's email and `09xxxxxxxxx` mobile; retain the generated password privately |
| `SMS_PROVIDER` | Optional. Staff can connect Kavenegar, SMS.ir, Melipayamak, Ghasedak or a custom service in the panel; what they save there wins over these variables |
| `ZARINPAL_MERCHANT_ID` | Optional, also set in the panel. Keep `PAYMENT_PROVIDER=zarinpal` and `ZARINPAL_SANDBOX=False`; a live shop refuses sandbox payments. Saved keys are encrypted with `SECRET_KEY`, so changing it means entering them again |
| `ADMIN_ORIGIN` | Optional. The one site that may open the shop's editing preview in a frame; `https://<ADMIN_DOMAIN>` unless set |
| `SITE_OWNER_MOBILE` | Optional recipients for order notifications, up to five, separated by commas. Also set in the panel |

The three hostnames must share one registrable domain, for example `shop.example.ir`, `api.shop.example.ir` and `admin.shop.example.ir`. Sign-in is kept in an HttpOnly, `SameSite=Strict` cookie set by the API host; browsers do not send it from an unrelated domain, so customers and staff would be signed out on every reload.

Keep `SECURE_SSL_REDIRECT`, secure cookies, `USE_X_FORWARDED_PROTO` and `USE_X_FORWARDED_HOST` enabled. `DEBUG` stays false. HSTS starts with one hour and no subdomain/preload commitment; increase it only after HTTPS works across all relevant domains. The validator never requires demo credentials or a paid service for preparation. Missing SMS/payment credentials produce explicit pending warnings; production OTP/payment initiation returns 503 until configured, and never exposes OTP codes or simulates successful payments. `validate --require-providers` makes missing credentials a release blocker.

```sh
python scripts/production.py validate
python scripts/production.py --tls validate --require-providers
```

The second command also checks that three distinct public DNS names replace reserved test/example domains, both UI origins are allowed, and the included TLS edge uses standard HTTPS ports. The operations CLI makes the selected environment file authoritative over inherited shell/Compose configuration. Validation checks configuration shape and security; it cannot prove account activation, DNS ownership or provider acceptance. Public API/site addresses are embedded in frontend builds, so run `deploy` again after changing them.

## Deploy on the purchased server

Install Docker Engine with Compose v2 and Python; check out the reviewed `main` branch. Open inbound TCP 80 and 443 and point all three DNS names to this server. No application, database or Redis port should be exposed publicly. For the included Caddy TLS edge:

```sh
python scripts/production.py --project shop-prod --tls deploy
python scripts/production.py --project shop-prod --tls status
```

`deploy` validates the private environment, checks Compose configuration without printing it, builds images, starts PostgreSQL/Redis, applies forward migrations, runs Django production checks, starts the stack with health checks, bootstraps the first administrator and performs local smoke checks. Django's optional long-term HSTS recommendations remain visible as warnings. A missing administrator identity stops bootstrap; provide it before deployment. The bootstrap never changes an existing account's password, promotes customers, adds products, or invents financial/shipping rules. Repeated bootstrap of the same active owner preserves the account.

The first administrator logs in to `https://<ADMIN_DOMAIN>` using the configured email and generated private password. Add real catalog images, stock/prices, business contact details, policies and shipping methods/costs through the admin panel. The initial production catalog and shipping methods are empty. A deliberate real provider test and business configuration are required before accepting customers.

If another trusted reverse proxy terminates HTTPS, omit `--tls`, route the API/media host to gateway port 8081 on the private Compose network and sanitize forwarding headers as described in [deploy/README.md](deploy/README.md). The host ports `8000`/`3000`/`3002` bind only to loopback. The API gateway's loopback listener intentionally forwards HTTPS metadata for private operator checks; never expose that listener directly to the internet. Gunicorn, PostgreSQL and Redis have no host ports. Media lives in the selected Compose project's `media_data` volume and survives image updates. Caddy certificates live in its persistent volumes.

## Verify and inspect

```sh
python scripts/production.py --project shop-prod smoke
python scripts/production.py --project shop-prod status
docker compose --env-file .local/production.env -p shop-prod -f docker-compose.prod.yml logs --tail=100 backend worker beat
```

Smoke checks verify liveness/readiness, public APIs, anonymous admin rejection, storefront and admin UI. After DNS/TLS activation also visit all three public HTTPS hosts, log in as staff, upload/open an image, inspect published content, verify one controlled SMS login and one real payment with the configured provider. A local loopback smoke check does not certify public DNS, certificate issuance or financial settlement. Do not publish service logs without reviewing them for personal information.

Authentication uses shared Redis counters across Gunicorn processes, a resend cooldown, bounded OTP attempts and atomic one-time consumption in PostgreSQL. Admin login also limits attempts per source IP and failures per identity. The gateway supplies the trusted client IP; the HTTPS edge sanitizes incoming forwarding headers. Cache outages return 503 for guarded API/auth requests and make `/readyz` unavailable, rather than bypassing limits. Recover Redis and check readiness before returning traffic.

For repeatable testing without paid services, create a separate ignored environment file, choose unused host ports and public reserved URLs such as `https://api.example.test/api/v1` and `https://store.example.test`, and keep all provider credentials empty. Use a separate project named `site-readiness` or `site-verify-*`:

```sh
python scripts/production.py --env-file .local/verification.env generate-env
# Edit this private verification file; CI contains a complete reserved-domain example.
python scripts/production.py --env-file .local/verification.env --project site-verify-local verify-stack
```

`verify-stack` builds and starts only that disposable project, creates a temporary owner/catalog/publication fixture there, verifies staff authentication, actual upload/media/static serving, published server HTML, product metadata, sitemap, repeated migrations and unavailable providers. It also verifies concurrent OTP consumption on PostgreSQL and a rate limit shared between independent processes. The publication fixture is cleared after successful verification so browser contracts start from default content. It refuses ordinary production project names and nonempty provider keys. On failure it preserves containers and volumes for diagnosis; optional `verify-stack --cleanup` removes only this selected disposable project after success. Never use these fixture project names for real business data. CI also runs gateway security, real Caddy TLS with a private trusted test CA, database/media backup-and-restore, and the existing browser suite; the development-only demo integration tests retain their explicit opt-in guard.

## Back up and restore

Backups contain customer data and must be private, encrypted when stored off-server and retained according to your policy. Run regular backups with unique timestamped output directories; the CLI refuses an existing destination. Backup briefly stops the selected project's application and Celery writers so database/media agree, streams PostgreSQL custom-format and media archives directly into private files, writes SHA-256 checksums, then restarts that project. It does not copy credentials or Redis queues; pending queued jobs are not a durable backup contract. Run from a working deployed stack, and use maintenance time.

```sh
python scripts/production.py --project shop-prod backup --output .local/backups/2026-10-27-before-update
```

Restore replaces the selected project's database objects and all uploaded media. Keep the deployed Git revision with each backup, restore using compatible application code, and make a new backup before replacing current data. Checksum validation detects accidental corruption; only restore archives from a trusted source. The manifest must match the explicit project, and a second project-name argument is mandatory. Invalid confirmation/checksums or unsafe paths/links in media archives fail before stopping services.

```sh
python scripts/production.py --project shop-prod restore --backup .local/backups/2026-10-27-before-update --confirm-project shop-prod
```

Restore stops this project's writers, restores PostgreSQL transactionally, replaces only its mounted `/app/media` contents, applies forward migrations, starts services and runs smoke checks. A failed restore leaves writers stopped so partial recovery cannot accept traffic. Database and media cannot be replaced in one shared transaction; use the verified backup to repeat recovery after fixing a failure. Test recovery on a separate server/clone with the same explicit project name before relying on the backup. Archive manifests bind backups to that name deliberately.

## Update and rollback

Record the current commit and make a verified backup before updating. Check out the new reviewed revision, run the same `deploy` command, inspect health and public behavior. To roll back application images, return to the prior known-good revision and rebuild only after confirming its compatibility with the migrated database. Do not automatically reverse Django migrations or restore a production database solely to revert UI code. Prefer a forward fix for incompatible schema changes. Never run global Docker cleanup/prune or `down --volumes` against a real production project.

CI repeats backend tests/migration checks/dependency audit, frontend/admin audit/build, server fetch regressions, operations tests, and an isolated production Compose build with gateway/media/SSR/auth/provider checks and browser coverage. It needs no purchased service accounts.

## Installment payments (SnappPay, DigiPay, TorobPay)

These sit beside the main gateway and stay off until their keys are saved and switched on in the panel, under «پیامک و درگاه پرداخت». Each needs a contract with the company, which then gives a client ID, client secret, username and password.

1. Give the company the server's public IP and the return address shown on its card (`https://<shop>/payment/return/<name>`). The shop's domain must match the one registered with them.
2. Save the keys, press «بررسی اتصال», then switch «به مشتری نشان بده» on.
3. Make one small real purchase and check it in the company's own panel before announcing it. Refunds and cancellations after payment are made in that panel too.

What each integration is based on:

- SnappPay: its "Online Purchase by Merchants" document, version 1.7.
- TorobPay: the client inside its own WooCommerce plugin, which uses the same protocol.
- DigiPay: open-source modules written from its document, not the document itself. Compare `DigiPay` in `backend/payments/installments.py` with the document they give you, especially whether credit purchases need a delivery call after payment.

None of them has been tried against a real account. The automated tests use stand-ins that answer as documented. If the connection breaks while a payment is being confirmed, the scheduled order clean-up asks the company again and finishes it, so keep Celery beat running.
