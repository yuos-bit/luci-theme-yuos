"""Deterministic, dependency-free OpenWrt IPK builder (Windows/macOS/Linux)."""
from pathlib import Path
import gzip
import hashlib
import io
import json
import tarfile

ROOT = Path(__file__).resolve().parent.parent
VERSION = "1.0.0-38"
EPOCH = 1766570740


def gzip_bytes(data):
    output = io.BytesIO()
    with gzip.GzipFile(filename="", mode="wb", fileobj=output, mtime=EPOCH) as archive:
        archive.write(data)
    return output.getvalue()


def tar_info(name, size=0, directory=False, executable=False):
    info = tarfile.TarInfo("./" + name)
    info.type = tarfile.DIRTYPE if directory else tarfile.REGTYPE
    info.mode = 0o755 if directory or executable else 0o644
    info.size = size
    info.mtime = EPOCH
    info.uid = info.gid = 0
    info.uname = info.gname = "root"
    return info


def make_tar(files):
    output = io.BytesIO()
    directories = set()
    with tarfile.open(fileobj=output, mode="w", format=tarfile.GNU_FORMAT) as archive:
        for name, content, executable in files:
            parts = Path(name).parts
            for index in range(1, len(parts)):
                directory = "/".join(parts[:index])
                if directory not in directories:
                    archive.addfile(tar_info(directory, directory=True))
                    directories.add(directory)
            archive.addfile(tar_info(name, len(content), executable=executable), io.BytesIO(content))
    return output.getvalue()


def build():
    source = ROOT / "luci-theme-yuos"
    files = []
    for base, target in [(source / "htdocs", "www"), (source / "luasrc", "usr/lib/lua/luci")]:
        for path in sorted(base.rglob("*")):
            if path.is_file():
                files.append((target + "/" + path.relative_to(base).as_posix(), path.read_bytes(), False))
    data_tar = make_tar(files)
    installed_size = sum(len(content) for _, content, _ in files)
    control = f"""Package: luci-theme-yuos
Version: {VERSION}
Depends: libc, luci-base
Section: luci
Architecture: all
Installed-Size: {installed_size // 1024 + 1}
Filename: luci-theme-yuos_{VERSION}_all.ipk
Description: YuOS responsive LuCI theme with live network topology
 Responsive navigation, light and dark appearances, accessible controls,
 and real WAN throughput and wireless client information.
License: Apache-2.0
Maintainer: YuOS
"""
    postinst = """#!/bin/sh
[ -n "${IPKG_INSTROOT}" ] || {
	rm -f /tmp/luci-indexcache /tmp/luci-modulecache/*
	uci -q get luci.themes.YuOS || uci set luci.themes.YuOS='/luci-static/yuos'
	uci commit luci
}
exit 0
"""
    prerm = """#!/bin/sh
[ "$1" = "upgrade" ] && exit 0
[ -n "${IPKG_INSTROOT}" ] || {
	if [ "$(uci -q get luci.main.mediaurlbase)" = "/luci-static/yuos" ]; then
		uci set luci.main.mediaurlbase='/luci-static/bootstrap'
		uci commit luci
	fi
	rm -f /tmp/luci-indexcache /tmp/luci-modulecache/*
}
exit 0
"""
    control_tar = make_tar([
        ("control", control.encode("utf-8"), False),
        ("postinst", postinst.encode("utf-8"), True),
        ("prerm", prerm.encode("utf-8"), True),
    ])
    package = gzip_bytes(make_tar([
        ("debian-binary", bytes([50, 46, 48, 10]), False),
        ("data.tar.gz", gzip_bytes(data_tar), False),
        ("control.tar.gz", gzip_bytes(control_tar), False),
    ]))
    name = f"luci-theme-yuos_{VERSION}_all.ipk"
    (ROOT / name).write_bytes(package)
    digest = hashlib.sha256(package).hexdigest()
    manifest = {"package": "luci-theme-yuos", "version": VERSION, "architecture": "all", "file": name, "bytes": len(package), "files": len(files), "sha256": digest}
    (ROOT / "build-manifest.json").write_text(json.dumps(manifest, indent=2) + chr(10), encoding="utf-8")
    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    build()
