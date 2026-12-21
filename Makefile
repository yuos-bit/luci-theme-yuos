include $(TOPDIR)/rules.mk

LUCI_TITLE:=YuOS Theme
LUCI_DEPENDS:=+luci-base
LUCI_PKGARCH:=all
PKG_NAME:=luci-theme-yuos
PKG_VERSION:=1.0.0
PKG_RELEASE:=38
PKG_LICENSE:=Apache-2.0
PKG_MAINTAINER:=YuOS

include $(TOPDIR)/feeds/luci/luci.mk

define Package/$(PKG_NAME)/install
	$(INSTALL_DIR) $(1)/www $(1)/usr/lib/lua/luci
	$(CP) $(CURDIR)/luci-theme-yuos/htdocs/* $(1)/www/
	$(CP) $(CURDIR)/luci-theme-yuos/luasrc/* $(1)/usr/lib/lua/luci/
endef

define Package/$(PKG_NAME)/postinst
#!/bin/sh
[ -n "$${IPKG_INSTROOT}" ] || {
	rm -f /tmp/luci-indexcache /tmp/luci-modulecache/*
	uci -q get luci.themes.YuOS || uci set luci.themes.YuOS='/luci-static/yuos'
	uci commit luci
}
exit 0
endef

define Package/$(PKG_NAME)/prerm
#!/bin/sh
[ "$$1" = "upgrade" ] && exit 0
[ -n "$${IPKG_INSTROOT}" ] || {
	if [ "$$(uci -q get luci.main.mediaurlbase)" = "/luci-static/yuos" ]; then
		uci set luci.main.mediaurlbase='/luci-static/bootstrap'
		uci commit luci
	fi
	rm -f /tmp/luci-indexcache /tmp/luci-modulecache/*
}
exit 0
endef

# call BuildPackage - OpenWrt buildroot signature
