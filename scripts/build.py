#!/usr/bin/env python3
"""Compatibility entry point for the deterministic YuOS IPK builder.

Run ``python -I scripts/build.py`` from the repository root. The output is a
gzip-compressed tar IPK for the OpenWrt 21.02 opkg format, not a Debian ar file.
"""
from build_ipk import build


if __name__ == "__main__":
    build()
