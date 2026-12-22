#!/usr/bin/env python3
"""Production stack smoke checks using only the Python standard library."""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.request




def request_status(url: str) -> tuple[int, bytes]:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "ecommerce-smoke/1.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            return response.status, response.read(4096)
    except urllib.error.HTTPError as exc:
        return exc.code, exc.read(4096)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--backend", default=os.getenv("SMOKE_BACKEND_URL", "http://127.0.0.1:8000"))
    parser.add_argument("--frontend", default=os.getenv("SMOKE_FRONTEND_URL", "http://127.0.0.1:3000"))
    parser.add_argument("--admin", default=os.getenv("SMOKE_ADMIN_URL", "http://127.0.0.1:3002"))
    args = parser.parse_args()

    backend_url = args.backend.rstrip("/")
    frontend_url = args.frontend.rstrip("/")
    admin_url = args.admin.rstrip("/")
    checks = [
        ("backend liveness", f"{backend_url}/healthz", {200}),
        ("backend readiness", f"{backend_url}/readyz", {200}),
        ("products API", f"{backend_url}/api/v1/products/", {200}),
        ("categories API", f"{backend_url}/api/v1/categories/", {200}),
        ("shipping API", f"{backend_url}/api/v1/shipping-methods/", {200}),
        ("admin protection", f"{backend_url}/api/v1/admin/orders/dashboard/", {401, 403}),
        ("storefront", f"{frontend_url}/", {200}),
        ("admin UI", f"{admin_url}/healthz", {200}),
    ]

    failures = []

    for name, url, expected in checks:
        last_error = None
        for attempt in range(1, 7):
            try:
                status, body = request_status(url)
                if status in expected:
                    print(f"[OK] {name}: HTTP {status}")
                    if name in {"backend liveness", "backend readiness"}:
                        payload = json.loads(body.decode("utf-8"))
                        if payload.get("status") != "ok":
                            failures.append(f"{name}: unexpected payload {payload!r}")
                    break
                last_error = f"HTTP {status}; expected {sorted(expected)}"
            except Exception as exc:
                last_error = repr(exc)

            if attempt < 6:
                time.sleep(3)
        else:
            failures.append(f"{name}: {last_error}")

    if failures:
        print("\nSmoke checks failed:", file=sys.stderr)
        for failure in failures:
            print(f"- {failure}", file=sys.stderr)
        return 1

    print("\nAll production smoke checks passed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
