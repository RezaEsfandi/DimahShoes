# Gateway and TLS trust boundary

`docker-compose.prod.yml` keeps PostgreSQL, Redis and Gunicorn unpublished. The
API/media gateway, storefront and staff dashboard bind host ports on `127.0.0.1`
only. Leave these bindings intact. The optional `tls` profile publishes Caddy on
TCP80, TCP443 and UDP443; configure `STORE_DOMAIN`, `API_DOMAIN`, `ADMIN_DOMAIN`
and `ACME_EMAIL`, align the public application URL/origin settings, point the three
DNS records at the server and allow inbound TCP80/TCP443 before enabling it.
Caddy obtains and renews certificates automatically. Its `/data` and `/config`
volumes persist across updates. Do not enable the profile with example domains.

Caddy receives public traffic directly. It replaces `Host`, `X-Forwarded-Proto`
and `X-Forwarded-For`, and removes `Forwarded`, `X-Forwarded-Host`,
`X-Forwarded-Port` and `X-Real-IP`. It does not trust a public client's forwarding
headers and no `trusted_proxies` are configured. Deploying behind another proxy
or CDN requires a separate explicit trust configuration; do not simply trust all
forwarding headers.

Caddy reaches `api-gateway:8081` over the private Compose network. That listener
is never published; its client address comes only from Caddy's sanitized
`X-Forwarded-For`. The API gateway overwrites the upstream scheme with `https`
and replaces `X-Forwarded-Host` with the public `Host`, so Django can enforce `SECURE_SSL_REDIRECT=True`
and generate public HTTPS image URLs. Direct loopback requests to port8080 also
declare HTTPS to Django, discard supplied forwarding headers, and use the socket
peer as client address. This permits private management checks or a host HTTPS
proxy while production security settings remain enabled. **Port8080 is a trusted
local interface, not a public HTTP endpoint.** Local HTTP probes are not proof of
public TLS. Never publish this port on `0.0.0.0` or forward plaintext internet
traffic to it. If using an external TLS proxy instead of Caddy, preserve the
public `Host`; this loopback interface deliberately discards external client IP
forwarding and treats traffic as local.

The server-side Next.js API helper reaches private Gunicorn directly and sends
the configured public API host as `X-Forwarded-Host` and the HTTPS scheme.
Django validates the forwarded host through `ALLOWED_HOSTS` and trusts
`X-Forwarded-Proto` on this private boundary; all containers on the Compose
network and all users able to access host loopback must therefore be trusted.
Do not attach unrelated or untrusted containers to this network. There is no
public Gunicorn port that could bypass header sanitation or the upload limit.

The gateway bounds request bodies at 20 MiB and serves only raster image file
extensions under `/media/`. HTML, SVG, scripts, hidden paths, directory listings
and symlink targets are unavailable. Media responses use explicit image MIME
types, `nosniff` and a sandbox CSP. The gateway mounts the persistent media
volume read-only; Django writes uploads with a 022 umask and public image read
permissions. Django static assets remain served by WhiteNoise after
`collectstatic`. A restored volume must retain backend ownership and readable
file/directory permissions; do not make it world-writable. S3 storage, when
explicitly enabled, requires equivalent restrictions at the bucket/CDN.

`/gateway-healthz` checks Nginx only; `/readyz` checks Django, its database and
the configured shared Redis cache. A cache outage fails readiness and guarded
API requests with 503.
Backend container readiness uses an allowed private host and HTTPS forwarding
metadata, so it remains valid with SSL redirects and strict public host lists.
Provider credentials may remain blank while preparing the stack: SMS and payment
operations must return unavailable, and production never enables demo providers.

To exercise real TLS without purchased domains, first start an explicitly
disposable production project named `site-readiness` or `site-verify-*` with
`api.example.test` in `ALLOWED_HOSTS`, then run:

```sh
python deploy/tests/verify_tls_edge.py --project site-verify-ci
```

The standard-library harness creates a uniquely labelled temporary Caddy on that
project's private network, binding only loopback ports 18443 and 18080. It uses the
production Caddyfile with only the global `local_certs` option added. Python trusts
only that container's exported local CA in a private SSL context, verifies the
certificate chain and public SNI hostname, and connects through loopback without
DNS changes. Checks cover all three HTTPS routes, HTTP redirects, forged
forwarding headers, public image URLs including ports, and media bytes. Its one
category/image fixture and temporary container are removed afterward; existing
stack containers, volumes and host certificate stores remain untouched. Override
the two local ports with `--https-port` / `--http-port` if necessary. This verifies
TLS termination and proxy behavior; public DNS and ACME issuance still require
the purchased server and domains.

Reference behavior: [Caddy forwarding headers](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#headers),
[automatic HTTPS](https://caddyserver.com/docs/automatic-https),
[Nginx request size limit](https://nginx.org/en/docs/http/ngx_http_core_module.html#client_max_body_size),
[Nginx proxy headers](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header).
Node 24 replaces the now unsupported Node 20 base image; see the official
[Node.js release schedule](https://nodejs.org/en/about/previous-releases).
