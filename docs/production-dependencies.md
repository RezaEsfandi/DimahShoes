# Backend dependency readiness

Review date: 2026-10-27. Runtime target: Python 3.11 and Django 5.2 LTS.

## Selection and support

Django 4.2 security support ended on 2026-04-07. The backend now uses Django
5.2.18, the maintained LTS patch available at review time, with security support
through April 2028. Django 5.2 supports Python 3.11; Django 6.x requires Python
3.12 or later. See the [Django support table](https://www.djangoproject.com/download/)
and [Python compatibility table](https://docs.djangoproject.com/en/5.2/faq/install/).

| Dependency | Previous | Selected | Reason |
| --- | --- | --- | --- |
| Django | 4.2.10 | 5.2.20 | Supported LTS and published security fixes. |
| djangorestframework | 3.14.0 | 3.18.3 | Security fixes through October 2026 and Django 5.2 support. |
| djangorestframework-simplejwt | 5.3.1 | 5.5.1 | Fix CVE-2024-22513. |
| psycopg2-binary | 2.9.9 | 2.9.13 | Current 2.9 patch, including malformed-input parsing fixes. |
| django-cors-headers | 4.3.1 | 4.9.0 | Maintained Django integration. |
| django-filter | 23.5 | 26.2 | Supports Django 5.2 and current REST Framework. |
| Pillow | 10.2.0 | 13.0.0 | Published decoder security fixes, including October 2026 advisories. |
| celery | 5.3.6 | 5.6.3 | Maintained 5.x release, including broker credential leak prevention. |
| sentry-sdk | 1.40.3 | 2.73.0 | Maintained 2.x release; fixes the affected 1.40.3 integration. |
| requests | 2.31.0 | 2.34.2 | Credential/TLS handling security fixes. |
| gunicorn | 21.2.0 | 26.2.0 | Maintained server release with request parsing security fixes. |
| whitenoise | 6.6.0 | 6.12.0 | Django 5.2 support and autorefresh file access fix. |
| cryptography | new | 51.0.1 | Encrypts the SMS and payment keys staff save in the panel. |
| django-storages | 1.14.4 | 1.14.6 | Current compatible storage integration patch. |

`python-decouple==3.8` and `boto3==1.34.34` remain pinned (redis moved to 7.4.1 for Celery's transport):
the review did not identify an advisory requiring a direct upgrade. This does
not promise maintenance of every old release or future vulnerability coverage.
The resolved transitive packages are included in the audit, rather than treating
an audit of these direct pins as sufficient.

Release evidence: [REST Framework release notes](https://www.django-rest-framework.org/community/release-notes/),
[SimpleJWT 5.5.1 metadata](https://pypi.org/project/djangorestframework-simplejwt/5.5.1/),
[psycopg release notes](https://www.psycopg.org/docs/news.html),
[django-filter support policy](https://pypi.org/project/django-filter/26.2/),
[Pillow 13.0.0](https://pypi.org/project/pillow/13.0.0/),
[Celery 5.6 release notes](https://docs.celeryq.dev/en/stable/history/whatsnew-5.6.html),
[Sentry 2.73.0](https://github.com/getsentry/sentry-python/releases/tag/2.73.0),
[Requests 2.34.2 metadata](https://pypi.org/project/requests/2.34.2/),
[Gunicorn 26.2.0](https://pypi.org/project/gunicorn/26.2.0/),
[WhiteNoise release notes](https://whitenoise.readthedocs.io/en/stable/changelog.html),
and [django-storages documentation](https://django-storages.readthedocs.io/en/latest/).

## Audit scope and ongoing maintenance

The original direct pins produced 165 advisory findings across seven packages
with `pip-audit==2.10.1` using the PyPI advisory service. Advisory records can
share CVE aliases; this count is not a claim of 165 distinct CVEs. The baseline
command used `--no-deps --disable-pip` and covered only the original 16 pins.

Run the complete resolver audit again before launch and after dependency updates:

```sh
cd backend
python -m pip install pip-audit==2.10.1
python -m pip_audit -r requirements.txt --timeout 120
python -m pip check
```

## Verification recorded on 2026-10-27

The isolated `backend/.venv-readiness` environment was installed from the updated
requirements with Python 3.11 on Windows. Neither existing development virtual
environment was upgraded.

| Check | Result |
| --- | --- |
| Full requirements resolver audit | 42 distributions, zero known vulnerabilities, no skipped packages. |
| Installed runtime dependency closure audit | 43 distributions, zero findings, no skipped packages. |
| `python -m pip check` | No broken requirements. |
| `python manage.py test --verbosity 1` | 96 tests passed; fresh test database created and destroyed. |
| `python manage.py makemigrations --check --dry-run` | No changes detected. |
| `python manage.py check` | No issues. |
| Existing SQLite database upgrade | A disposable SQLite backup applied SimpleJWT `token_blacklist.0013`; all pre-existing table row counts were preserved. |
| Upgrade readiness and repeat migration | `/readyz` returned 200; the second `migrate --noinput` had nothing to apply. |

The original SQLite database was only opened read-only for the SQLite backup
operation. Verification used `DEBUG=True`, `SMS_PROVIDER=console`,
`PAYMENT_PROVIDER=demo`, `DB_ENGINE=sqlite`, `USE_S3=False`, and `PYTHONUTF8=1`;
optional Sentry reporting was disabled. Existing tests mock configured external
services. No application compatibility edits or application migrations were
needed for the dependency changes.

Audit JSON, the resolved package snapshot, installer logs, test output, and the
disposable upgrade database are local ignored evidence under
`.local/dependency-readiness/`. The full CI-equivalent audit command was:

```sh
python -m pip_audit -r requirements.txt --timeout 120 --format json --output audit.json
```

The tested transitive versions included `asgiref==3.13.0`, `botocore==1.34.162`,
`kombu==5.6.2`, `PyJWT==2.15.1`, `sqlparse==0.6.0`, `urllib3==2.8.0`,
`certifi==2026.10.23`, and `s3transfer==0.10.4`.

These native checks cover fresh test database migrations and an upgrade of an
existing SQLite database. Separate local production verification also exercised
Linux Gunicorn startup, PostgreSQL migrations, Redis transport, workers,
uploaded media, real TLS, and database/media recovery in the isolated Compose
stack. Paid-provider credentials remain an external prerequisite; the local
tests cannot prove account activation or settlement.

Requirements pin direct packages, while compatible transitive versions resolve
at installation time. An image rebuild can therefore select different transitive
patches. CI must resolve, audit, test, and build the revision being deployed.
An advisory scan covers published Python package advisories; it does not audit
the container OS, embedded native libraries, application authorization, provider
accounts, or server configuration. Rebuild base images and repeat package audits
regularly. The Linux production stack must separately exercise Gunicorn,
PostgreSQL, Redis, workers, and persistent storage.
