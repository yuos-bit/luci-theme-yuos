#!/usr/bin/env python3
"""Deploy a YuOS IPK through LuCI's authenticated native upload/RPC APIs.

Use environment variables LUCI_HOST, LUCI_USER and LUCI_PASSWORD; credentials
are not stored by this script. Installation does not activate the theme unless
--activate is supplied. --rollback selects Edge2 when YuOS is currently active.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import requests
import time

BASE = os.environ.get("LUCI_HOST")


class Router:
    def __init__(self, base, username, password):
        self.base = base.rstrip("/")
        self.http = requests.Session()
        response = self.http.post(self.base + "/cgi-bin/luci/", data={
            "luci_username": username, "luci_password": password
        }, timeout=20)
        response.raise_for_status()
        if not self.http.cookies.get("sysauth"):
            raise RuntimeError("LuCI authentication failed")
        self.session_id = self.http.cookies["sysauth"]
        login = self.http.post(self.base + "/ubus", json={
            "jsonrpc": "2.0", "id": 1, "method": "call",
            "params": ["00000000000000000000000000000000", "session", "login", {
                "username": username, "password": password
            }]
        }, timeout=20).json()
        if "error" in login or login.get("result", [1])[0] != 0:
            raise RuntimeError("ubus authentication failed")
        self.ubus_id = login["result"][1]["ubus_rpc_session"]

    def call(self, obj, method, params=None):
        response = self.http.post(self.base + "/ubus", json={
            "jsonrpc": "2.0", "id": 1, "method": "call",
            "params": [self.ubus_id, obj, method, params or {}]
        }, timeout=90)
        response.raise_for_status()
        result = response.json()
        if "error" in result:
            raise RuntimeError(f"{obj}.{method}: {result['error']}")
        if result["result"][0] != 0:
            raise RuntimeError(f"{obj}.{method}: ubus status {result['result'][0]}")
        if len(result["result"]) == 1:
            return {}
        code, data = result["result"]
        if code != 0:
            raise RuntimeError(f"{obj}.{method}: ubus status {code}")
        return data

    def upload(self, path):
        with path.open("rb") as stream:
            response = self.http.post(self.base + "/cgi-bin/cgi-upload", data={
                "sessionid": self.session_id,
                "filename": "/tmp/upload.ipk"
            }, files={"filedata": (path.name, stream, "application/octet-stream")}, timeout=120)
        response.raise_for_status()
        reply = response.json()
        if not reply.get("sha256sum"):
            raise RuntimeError(f"Upload rejected: {reply}")
        if reply["sha256sum"] != hashlib.sha256(path.read_bytes()).hexdigest():
            raise RuntimeError("Uploaded IPK checksum mismatch")
        return reply


def apply_theme(router, media_url):
    """Apply a LuCI theme through UCI's normal rollback/confirmation flow."""
    current = router.call("uci", "get", {"config": "luci", "section": "main"})
    if current.get("values", {}).get("mediaurlbase") == media_url:
        return
    router.call("uci", "set", {
        "config": "luci", "section": "main", "values": {"mediaurlbase": media_url}
    })
    router.call("uci", "apply", {"timeout": 20, "rollback": True})
    time.sleep(2)
    router.call("uci", "confirm", {})
    active = router.call("uci", "get", {"config": "luci", "section": "main"})
    current = active.get("values", {}).get("mediaurlbase")
    if current != media_url:
        raise RuntimeError(f"Theme activation was not confirmed: {current!r}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path, nargs="?")
    parser.add_argument("--activate", action="store_true")
    parser.add_argument("--rollback", action="store_true")
    args = parser.parse_args()
    if not args.rollback and not args.package:
        parser.error("an IPK package is required unless --rollback is used")
    if not args.rollback and (not args.package.is_file() or args.package.suffix != ".ipk"):
        parser.error("package must be an existing .ipk file")
    username = os.environ.get("LUCI_USER", "root")
    password = os.environ.get("LUCI_PASSWORD")
    if not password:
        raise RuntimeError("Set LUCI_PASSWORD before running this script")
    if not BASE:
        raise RuntimeError("Set LUCI_HOST to the authorized router origin")
    router = Router(BASE, username, password)
    old = router.call("uci", "get", {"config": "luci"})["values"]
    previous = old["main"]["mediaurlbase"]
    print("Current theme:", previous)
    if args.rollback:
        fallback = "/luci-static/edge2" if previous == "/luci-static/yuos" else previous
        apply_theme(router, fallback)
        report = {
            "rolled_back": True, "previous_theme": previous, "active_theme": fallback,
            "date": datetime.now(timezone.utc).isoformat()
        }
        Path("deploy-report.json").write_text(json.dumps(report, indent=2) + chr(10), encoding="utf-8")
        print("Active theme:", fallback)
        return
    print("Uploading:", args.package.name)
    print("SHA256:", router.upload(args.package)["sha256sum"])
    result = router.call("file", "exec", {"command": "/usr/libexec/opkg-call", "params": ["install", "/tmp/upload.ipk"]})
    output = result.get("stdout", "")
    if result.get("code") == 0 and isinstance(output, str) and output.lstrip().startswith("{"):
        nested = json.loads(output)
        if "code" in nested:
            result = nested
            output = result.get("stdout", "")
    print(output)
    if result.get("stderr"):
        print(result["stderr"])
    if result.get("code") != 0:
        raise RuntimeError(f"opkg install failed with code {result.get('code')}")
    themes = router.call("uci", "get", {"config": "luci", "section": "themes"})
    if themes.get("values", {}).get("YuOS") != "/luci-static/yuos":
        raise RuntimeError("Theme installation was not registered")
    if args.activate:
        apply_theme(router, "/luci-static/yuos")
        print("Activated YuOS. Previous media URL:", previous)
    else:
        print("Installed only; current theme unchanged.")
    current = router.call("uci", "get", {"config": "luci", "section": "main"})
    active = current.get("values", {}).get("mediaurlbase")
    if previous == "/luci-static/yuos" and active != previous:
        raise RuntimeError(f"Theme changed during package upgrade: {active!r}")
    report = {"package": args.package.name, "installed": True, "activated": active == "/luci-static/yuos", "previous_theme": previous, "active_theme": active, "date": datetime.now(timezone.utc).isoformat()}
    Path("deploy-report.json").write_text(json.dumps(report, indent=2) + chr(10), encoding="utf-8")


if __name__ == "__main__":
    main()
