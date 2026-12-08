"""Deployment settings shared by the web server, passkeys and the Telegram worker."""

import os
from urllib.parse import urlsplit


def _public_url():
    raw = os.environ.get("PUBLIC_URL", "").strip().rstrip("/")
    if not raw:
        return None
    try:
        url = urlsplit(raw)
        port = url.port
    except ValueError:
        port = -1
    if (url.scheme not in ("http", "https") or not url.hostname or port == -1 or url.username or url.password
            or url.path or url.query or url.fragment):
        raise SystemExit("PUBLIC_URL 应是站点根地址，例如 https://bill.example.com（不带路径）。")
    host = url.hostname.lower()
    port = port or (443 if url.scheme == "https" else 80)
    default = port == (443 if url.scheme == "https" else 80)
    shown = f"[{host}]" if ":" in host else host
    origin = f"{url.scheme}://{shown}" + ("" if default else f":{port}")
    return {"scheme": url.scheme, "host": host, "port": port, "origin": origin}


# None: no public address configured. The web UI then only answers loopback hosts
# (http://127.0.0.1:8080, http://localhost:8080), passkeys stay off and Telegram
# messages carry no links.
PUBLIC = _public_url()
PUBLIC_ORIGIN = PUBLIC["origin"] if PUBLIC else None
# WebAuthn needs an HTTPS origin; passkeys are offered only then.
PASSKEY_RP_ID = PUBLIC["host"] if PUBLIC and PUBLIC["scheme"] == "https" else None
PASSKEY_ORIGIN = PUBLIC_ORIGIN if PASSKEY_RP_ID else None
