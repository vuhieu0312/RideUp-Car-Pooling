#!/usr/bin/env python3
"""Tạo webhook Stripe test (API 2023-10-16) và lưu secret vào backend.env."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

VERSION = "2023-10-16"
EVENTS = [
    "payment_intent.amount_capturable_updated", "payment_intent.succeeded",
    "payment_intent.payment_failed", "payment_intent.canceled",
    "checkout.session.completed", "checkout.session.async_payment_succeeded",
    "charge.expired",
]
COMPOSE = ["sudo", "docker", "compose", "-f", "compose.yaml", "-f",
           "compose.backend.yaml", "-f", "compose.https.yaml"]


def container_env(service, name):
    result = subprocess.run(COMPOSE + ["exec", "-T", service, "printenv", name],
                            capture_output=True, text=True, check=True)
    return result.stdout.strip()


def main():
    os.chdir(Path(__file__).resolve().parent)
    env_path = Path("backend.env")
    original = env_path.read_text(encoding="utf-8")
    for line in original.splitlines():
        if line.startswith("STRIPE_WEBHOOK_SECRET=") and line.split("=", 1)[1].strip().strip("\"'"):
            raise SystemExit("Đã có webhook secret.")
    key = container_env("backend", "STRIPE_SECRET_KEY")
    if not key.startswith("sk_test_"):
        raise SystemExit("Chỉ tạo webhook với STRIPE_SECRET_KEY dạng sk_test_.")
    domain = container_env("caddy", "API_DOMAIN")
    if not re.fullmatch(r"[a-zA-Z0-9.-]+", domain):
        raise SystemExit("API_DOMAIN không hợp lệ.")
    endpoint_url = f"https://{domain}/api/payments/webhook"

    def request(path, data=None, idempotency=None):
        headers = {"Authorization": f"Bearer {key}", "Stripe-Version": VERSION}
        if idempotency:
            headers["Idempotency-Key"] = idempotency
        if data is not None:
            headers["Content-Type"] = "application/x-www-form-urlencoded"
        req = Request("https://api.stripe.com/v1/" + path, data=data, headers=headers)
        with urlopen(req, timeout=45) as response:
            return json.load(response)

    existing = request("webhook_endpoints?limit=100")
    if existing.get("has_more") or any(e["url"] == endpoint_url for e in existing["data"]):
        raise SystemExit("Endpoint đã tồn tại, lấy signing secret trong Stripe Dashboard.")
    fields = [("url", endpoint_url), ("api_version", VERSION),
              ("description", "RideUp AWS Test"), ("connect", "false")]
    fields.extend(("enabled_events[]", event) for event in EVENTS)
    payload = urlencode(fields).encode()
    token = "rideup-webhook-" + hashlib.sha256(payload).hexdigest()
    endpoint = request("webhook_endpoints", payload, token)
    secret = endpoint.get("secret", "")
    if endpoint.get("livemode") or endpoint.get("api_version") != VERSION or not secret.startswith("whsec_"):
        raise SystemExit("Phản hồi từ Stripe không đúng, kiểm tra endpoint trên Dashboard.")
    lines = [line for line in original.splitlines() if not line.startswith("STRIPE_WEBHOOK_SECRET=")]
    lines.append("STRIPE_WEBHOOK_SECRET=" + secret)
    fd, temp_name = tempfile.mkstemp(prefix=".backend-env-", dir=".")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as output:
            output.write("\n".join(lines) + "\n")
        os.chmod(temp_name, 0o600)
        os.replace(temp_name, env_path)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)
    print("Đã tạo webhook:", endpoint["id"])
    print("Đã lưu signing secret vào backend.env.")
    print("Chạy lại: docker compose up -d backend (đủ 3 file compose).")


if __name__ == "__main__":
    try:
        main()
    except HTTPError as error:
        raise SystemExit(f"Stripe trả về HTTP {error.code}.")
    except (URLError, TimeoutError):
        raise SystemExit("Lỗi kết nối Stripe, kiểm tra Dashboard trước khi chạy lại.")
    except subprocess.CalledProcessError:
        raise SystemExit("Không đọc được cấu hình container, kiểm tra backend và caddy đang chạy.")
