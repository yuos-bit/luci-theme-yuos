/* YuOS navigation and live topology. Depends only on the LuCI core runtime. */
(function () {
	'use strict';
	var GROUPS = [
		{ id: 'overview', title: '概览', icon: 'overview', description: '连接、终端与设备状态', items: [
			{ path: 'admin/status/overview', title: '网络概览' },
			{ path: 'admin/status/realtime/bandwidth', title: '实时流量' },
			{ path: 'admin/status/realtime/wireless', title: '无线状态' },
			{ path: 'admin/status/routes', title: '网络路由' },
			{ path: 'admin/status/logs/syslog', title: '系统日志' }
		] },
		{ id: 'firewall', title: '防火墙', icon: 'shield', description: '网络安全与访问控制', items: [
			{ path: 'admin/network/firewall/zones', title: '基本设置' },
			{ path: 'admin/network/firewall/forwards', title: '端口转发' },
			{ path: 'admin/network/firewall/rules', title: '通信规则' },
			{ path: 'admin/network/firewall/snats', title: 'NAT 规则' }
		] },
		{ id: 'wireless', title: '无线配置', icon: 'wifi', description: 'Wi-Fi 与局域网', items: [
			{ path: 'admin/network/wireless', title: 'Wi-Fi 设置' },
			{ path: 'admin/network/network', title: '网络接口' },
			{ path: 'admin/network/dhcp', title: 'DHCP 与 DNS' },
			{ path: 'admin/network/diagnostics', title: '网络诊断' },
			{ path: 'admin/status/channel_analysis', title: '信道分析' }
		] },
		{ id: 'acceleration', title: '网络加速', icon: 'gauge', description: '转发加速与网络服务', items: [
			{ path: 'admin/network/turboacc', title: 'TurboACC 加速' },
			{ path: 'admin/services/passwall/settings', title: 'PassWall' },
			{ path: 'admin/vpn/tailscale/setting', title: 'Tailscale 组网' }
		] },
		{ id: 'applications', title: '应用中心', icon: 'apps', description: '软件与扩展功能', items: [
			{ path: 'admin/system/opkg', title: '软件包' },
			{ path: 'admin/system/startup', title: '启动项' },
			{ path: 'admin/system/mounts', title: '挂载点' },
			{ path: 'admin/system/filetransfer', title: '文件传输' },
			{ path: 'admin/system/autoreboot', title: '定时重启' }
		] },
		{ id: 'system', title: '系统管理', icon: 'settings', description: '设备、账户与备份', items: [
			{ path: 'admin/system/system', title: '系统设置' },
			{ path: 'admin/system/admin/password', title: '管理密码' },
			{ path: 'admin/system/admin/dropbear', title: 'SSH 访问' },
			{ path: 'admin/system/flash', title: '备份与升级' },
			{ path: 'admin/system/reboot', title: '重启设备' },
			{ path: 'admin/system/crontab', title: '计划任务' }
		] }
	];
	var labels = {
		'Overview': '概览', 'Traffic': '流量', 'Wireless': '无线状态', 'Routes': '路由表',
		'System Log': '系统日志', 'General Settings': '基本设置', 'Port Forwards': '端口转发',
		'Traffic Rules': '通信规则', 'NAT Rules': 'NAT 规则', 'Interfaces': '网络接口',
		'DHCP and DNS': 'DHCP 与 DNS', 'Diagnostics': '网络诊断', 'Channel Analysis': '信道分析',
		'TurboACC': 'TurboACC 加速', 'Software': '软件包', 'Startup': '启动项',
		'Mount Points': '挂载点', 'FileTransfer': '文件传输', 'Scheduled Reboot': '定时重启',
		'System': '系统设置', 'Router Password': '管理密码', 'SSH Access': 'SSH 访问',
		'Backup / Flash Firmware': '备份与升级', 'Reboot': '重启设备', 'Scheduled Tasks': '计划任务'
	};

	function children(node) {
		var result = [];
		if (!node || !node.children) return result;
		Object.keys(node.children).forEach(function (key) {
			var child = node.children[key];
			if (child.satisfied && child.title && child.action && !child.wildcard) {
				result.push(Object.assign({ name: key }, child));
			}
		});
		return result.sort(function (a, b) {
			return ((a.order || 1000) - (b.order || 1000)) || (a.name > b.name ? 1 : -1);
		});
	}

	function resolve(node, path) {
		var current = node;
		var parts = path.split('/');
		for (var i = 0; i < parts.length && current; i++) {
			current = (current.children || {})[parts[i]];
		}
		return current && current.satisfied && current.action ? current : null;
	}

	function svg(name) {
		var element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		element.setAttribute('aria-hidden', 'true');
		var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
		use.setAttribute('href', '#i-' + name);
		element.appendChild(use);
		return element;
	}

	function localTitle(item, fallback, groupId) {
		if (groupId === 'wireless' && item.title === 'Wireless') return 'Wi-Fi 设置';
		if (labels[item.title]) return labels[item.title];
		if (item.title === 'Pass Wall') return 'PassWall';
		return fallback;
	}

	function currentGroup() {
		var path = (window.luciLocation || []).join('/');
		for (var i = 0; i < GROUPS.length; i++) {
			for (var j = 0; j < GROUPS[i].items.length; j++) {
				var item = GROUPS[i].items[j].path;
				if (path === item || path.indexOf(item + '/') === 0) return GROUPS[i].id;
			}
		}
		if (path.indexOf('admin/status') === 0) return 'overview';
		if (path.indexOf('admin/network/firewall') === 0) return 'firewall';
		if (path.indexOf('admin/network') === 0) return 'wireless';
		if (path.indexOf('admin/services') === 0 || path.indexOf('admin/vpn') === 0) return 'acceleration';
		if (!path || path === 'admin/status/overview') return 'overview';
		return 'system';
	}

	function setDrawer(open) {
		var sidebar = document.getElementById('yuos-sidebar');
		var scrim = document.getElementById('yuos-scrim');
		var toggle = document.getElementById('yuos-menu-toggle');
		if (!sidebar) return;
		sidebar.classList.toggle('is-open', open);
		scrim.hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		toggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
		if (open) sidebar.querySelector('button, a').focus();
		else if (document.activeElement && sidebar.contains(document.activeElement)) toggle.focus();
	}

	function renderMenu(tree) {
		var nav = document.getElementById('yuos-mainmenu');
		var activeGroup = currentGroup();
		var visibleGroups = [];
		GROUPS.forEach(function (group) {
			var available = group.items.filter(function (item) { return resolve(tree, item.path); });
			if (group.id === 'overview' && !resolve(tree, group.items[0].path)) available = [];
			if (!available.length) return;
			visibleGroups.push({ group: group, items: available });
			var wrapper = document.createElement('section');
			wrapper.className = 'yuos-nav-group' + (group.id === activeGroup ? ' is-current is-open' : '');
			var button = document.createElement('button');
			button.type = 'button';
			button.className = 'yuos-nav-parent';
			button.setAttribute('aria-expanded', String(group.id === activeGroup));
			button.setAttribute('aria-label', group.title + '，展开或收起子菜单');
			button.appendChild(svg(group.icon));
			button.appendChild(document.createTextNode(group.title));
			var chevron = svg('chevron');
			chevron.classList.add('yuos-nav-chevron');
			button.appendChild(chevron);
			var submenuId = 'yuos-submenu-' + group.id;
			button.setAttribute('aria-controls', submenuId);
			var submenu = document.createElement('div');
			submenu.className = 'yuos-submenu';
			submenu.id = submenuId;
			var inner = document.createElement('div');
			available.forEach(function (item) {
				var link = document.createElement('a');
				link.href = L.url(item.path);
				link.textContent = localTitle(resolve(tree, item.path), item.title, group.id);
				var current = (window.luciLocation || []).join('/');
				if (current === item.path || current.indexOf(item.path + '/') === 0) link.setAttribute('aria-current', 'page');
				inner.appendChild(link);
			});
			submenu.appendChild(inner);
			button.addEventListener('click', function () {
				var open = !wrapper.classList.contains('is-open');
				wrapper.classList.toggle('is-open', open);
				button.setAttribute('aria-expanded', String(open));
			});
			wrapper.appendChild(button);
			wrapper.appendChild(submenu);
			nav.appendChild(wrapper);
		});

		var tabs = document.getElementById('yuos-tabbar');
		var primary = ['overview', 'wireless', 'acceleration', 'applications'];
		primary.forEach(function (id) {
			var data = visibleGroups.filter(function (g) { return g.group.id === id; })[0];
			if (!data) return;
			var link = document.createElement('a');
			link.href = L.url(data.items[0].path);
			link.appendChild(svg(data.group.icon));
			var text = data.group.title;
			if (id === 'wireless') text = '无线';
			if (id === 'acceleration') text = '加速';
			if (id === 'applications') text = '应用';
			link.appendChild(document.createTextNode(text));
			if (id === activeGroup) link.setAttribute('aria-current', 'page');
			tabs.appendChild(link);
		});
		var more = document.createElement('button');
		more.type = 'button';
		more.appendChild(svg('more'));
		more.appendChild(document.createTextNode('更多'));
		if (['firewall', 'system'].indexOf(activeGroup) !== -1) more.setAttribute('aria-current', 'page');
		more.addEventListener('click', function () {
			setDrawer(true);
			var group = document.querySelector('.yuos-nav-group.is-current');
			if (group) group.scrollIntoView({ block: 'nearest' });
		});
		tabs.appendChild(more);

		var groupData = visibleGroups.filter(function (g) { return g.group.id === activeGroup; })[0];
		if (groupData) {
			var currentPath = (window.luciLocation || []).join('/');
			var currentItem = groupData.items.filter(function (item) {
				return currentPath === item.path || currentPath.indexOf(item.path + '/') === 0;
			})[0];
			var pageTitle = currentItem ? localTitle(resolve(tree, currentItem.path), currentItem.title, groupData.group.id) : groupData.group.title;
			document.getElementById('yuos-page-title').textContent = pageTitle;
			document.getElementById('yuos-eyebrow').textContent = groupData.group.title + ' · ' + groupData.group.description;
			document.title = pageTitle + ' · YuOS';
			var mobile = document.getElementById('yuos-mobile-section');
			if (groupData.items.length > 1) {
				mobile.hidden = false;
				var toggle = document.createElement('button');
				toggle.type = 'button';
				toggle.setAttribute('aria-expanded', 'false');
				toggle.textContent = groupData.group.title + '功能';
				var list = document.createElement('ul');
				list.hidden = true;
				groupData.items.forEach(function (item) {
					var li = document.createElement('li');
					var a = document.createElement('a');
					a.href = L.url(item.path);
					a.textContent = localTitle(resolve(tree, item.path), item.title, groupData.group.id);
					var current = (window.luciLocation || []).join('/');
					if (current === item.path || current.indexOf(item.path + '/') === 0) a.setAttribute('aria-current', 'page');
					li.appendChild(a);
					list.appendChild(li);
				});
				toggle.addEventListener('click', function () {
					list.hidden = !list.hidden;
					toggle.setAttribute('aria-expanded', String(!list.hidden));
				});
				mobile.appendChild(toggle);
				mobile.appendChild(list);
			}
		}
	}

	function loadMenu() {
		return L.require('ui').then(function (ui) {
			return ui.menu.load().then(renderMenu).catch(function () {
				var title = document.getElementById('yuos-page-title');
				if (title) title.textContent = 'YuOS';
			});
		});
	}

	function setupDrawer() {
		var toggle = document.getElementById('yuos-menu-toggle');
		var scrim = document.getElementById('yuos-scrim');
		if (!toggle) return;
		toggle.addEventListener('click', function () {
			setDrawer(toggle.getAttribute('aria-expanded') !== 'true');
		});
		scrim.addEventListener('click', function () { setDrawer(false); });
		document.addEventListener('keydown', function (event) {
			if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setDrawer(false);
		});
		window.matchMedia('(min-width: 900px)').addEventListener('change', function (event) {
			if (event.matches) setDrawer(false);
		});
	}

	function mountOverview() {
		var path = (window.luciLocation || []).join('/');
		if (path !== 'admin/status/overview' && path !== '') return;
		var main = document.getElementById('maincontent');
		var container = main.querySelector(':scope > .container, :scope > #view');
		if (!container) {
			container = document.createElement('div');
			container.id = 'view';
			container.hidden = true;
			main.appendChild(container);
		}
		var marker = main.querySelector(':scope > h2[name="content"]');
		if (marker) marker.remove();
		var legacyIncludes = main.querySelector(':scope > .includes');
		if (legacyIncludes) legacyIncludes.remove();
		/* This compatibility node is never a visible content area on the overview. */
		container.hidden = true;
		var section = document.createElement('section');
		section.id = 'yuos-overview';
		section.className = 'yuos-overview';
		section.setAttribute('aria-label', '实时网络概览');
		container.parentNode.insertBefore(section, container);
		var timeoutId, loading = L.require('view.yuos.overview').then(function (overview) {
			return overview.init(section);
		});
		var timeout = new Promise(function (_, reject) {
			timeoutId = setTimeout(function () { reject(new Error('Overview initialization timed out')); }, 20000);
		});
		Promise.race([loading, timeout]).then(function () {
			clearTimeout(timeoutId);
		}).catch(function (error) {
			clearTimeout(timeoutId);
			section.innerHTML = '';
			var message = document.createElement('p');
			message.className = 'yuos-overview-error';
			message.textContent = '实时概览加载失败，请刷新页面重试。';
			section.appendChild(message);
			container.hidden = false;
			console.error('YuOS overview:', error);
		});
	}

	function setupPackageSpace() {
		if ((window.luciLocation || []).join('/') !== 'admin/system/opkg') return;
		var controls = document.querySelector('#view > .controls');
		var view = document.getElementById('view');
		if (!view || !controls) return;
		view.classList.add('yuos-opkg');
		controls.classList.add('yuos-opkg-tools');
		var space = controls.querySelector(':scope > div:has(> .cbi-progressbar)');
		var filter = controls.querySelector('input[name="filter"]');
		var install = controls.querySelector('input[name="install"]');
		var update = controls.querySelector('[data-command="update"]');
		if (space) space.classList.add('yuos-opkg-space');
		if (filter) filter.closest('.controls > div').classList.add('yuos-opkg-filter');
		if (install) install.closest('.controls > div').classList.add('yuos-opkg-install');
		if (update) update.closest('.controls > div').classList.add('yuos-opkg-actions');
		var tabs = view.querySelector(':scope > .cbi-tabmenu');
		var pager = view.querySelector('#pager');
		if (tabs) tabs.classList.add('yuos-opkg-modes');
		if (pager) pager.parentElement.classList.add('yuos-opkg-pagination');
		var headers = view.querySelectorAll('#packages .cbi-section-table-titles > .th');
		view.querySelectorAll('#packages .tr:not(.cbi-section-table-titles)').forEach(function (row) {
			Array.prototype.forEach.call(row.children, function (cell, index) {
				if (headers[index]) cell.setAttribute('data-title', headers[index].textContent.trim());
			});
		});
		var label = space && space.querySelector('label');
		var bar = space && space.querySelector(':scope > .cbi-progressbar');
		var heading = space && space.querySelector(':scope > .yuos-opkg-space-heading');
		if (!label || !bar) return;
		var match = (bar.getAttribute('title') || '').match(/^\s*(\d+(?:\.\d+)?)%\s*\(([^)]+)\)\s*$/);
		if (heading) {
			var current = heading.querySelector('.yuos-opkg-space-value');
			var text = match ? match[1] + '% · ' + match[2] : '';
			if (current.textContent !== text) current.textContent = text;
			return;
		}
		heading = document.createElement('div');
		heading.className = 'yuos-opkg-space-heading';
		space.insertBefore(heading, label);
		heading.appendChild(label);
		var value = document.createElement('small');
		value.className = 'yuos-opkg-space-value';
		value.textContent = match ? match[1] + '% · ' + match[2] : '';
		heading.appendChild(value);
	}

	function compatibilityFixes() {
		var path = (window.luciLocation || []).join('/');
		if (path !== 'admin/network/turboacc' || document.querySelector('.yuos-native-notice')) return;
		var main = document.getElementById('maincontent');
		if (!main) return;
		var notice = document.createElement('p');
		notice.className = 'alert-message warning yuos-native-notice';
		notice.textContent = '当前固件未提供 TurboACC 状态接口，原生配置视图无法读取 TCP 拥塞控制算法。此提示不影响其他网络功能；如需使用此页，请安装固件对应的 luci.turboacc RPC 组件。';
		main.insertBefore(notice, document.getElementById('view'));
	}

	function setupDetailView() {
		var path = (window.luciLocation || []).join('/');
		if (!path || path === 'admin/status/overview') return;
		document.body.classList.add('yuos-detail-view');
		var graphs = document.querySelectorAll('#view .cbi-graph');
		graphs.forEach(function (graph) {
			graph.classList.add('yuos-graph');
		});
		var live = path.indexOf('admin/status/realtime/') === 0 || path === 'admin/network/wireless';
		document.body.classList.toggle('yuos-live-page', live);
		var status = document.getElementById('yuos-live-status');
		if (status) status.textContent = live ? '实时刷新' : '配置管理';
	}

	function setupTooltips() {
		document.querySelectorAll('.cbi-tooltip-container > img[tabindex="0"]').forEach(function (image) {
			image.removeAttribute('tabindex');
		});
		document.querySelectorAll('#view .cbi-tooltip-container, #view .zonebadge').forEach(function (container) {
			if (container.querySelector('.cbi-tooltip') && container.tabIndex < 0) {
				container.tabIndex = 0;
				container.setAttribute('aria-label', container.textContent.trim());
			}
		});
	}

	function boot() {
		if (!document.getElementById('yuos-sidebar')) return;
		setupDrawer();
		setupDetailView();
		loadMenu();
		mountOverview();
		setupTooltips();
		compatibilityFixes();
		setupPackageSpace();
		new MutationObserver(function () {
			compatibilityFixes();
			setupPackageSpace();
			setupTooltips();
		}).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
	}

	window.YuOS = { groups: GROUPS, resolveMenu: resolve, svg: svg };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
	else boot();
})();
