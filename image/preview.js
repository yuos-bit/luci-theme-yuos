(function () {
	'use strict';
	var groups = [
		{ id: 'overview', title: '概览', icon: 'overview', description: '连接、终端与设备状态', items: ['网络概览', '实时流量', '无线状态', '网络路由', '系统日志'] },
		{ id: 'firewall', title: '防火墙', icon: 'shield', description: '网络安全与访问控制', items: ['基本设置', '端口转发', '通信规则', 'NAT 规则'] },
		{ id: 'wireless', title: '无线配置', icon: 'wifi', description: 'Wi-Fi 与局域网', items: ['Wi-Fi 设置', '网络接口', 'DHCP 与 DNS', '网络诊断', '信道分析'] },
		{ id: 'acceleration', title: '网络加速', icon: 'gauge', description: '转发加速与网络服务', items: ['TurboACC 加速', 'PassWall', 'Tailscale 组网'] },
		{ id: 'applications', title: '应用中心', icon: 'apps', description: '软件与扩展功能', items: ['软件包', '启动项', '挂载点', '文件传输', '定时重启'] },
		{ id: 'system', title: '系统管理', icon: 'settings', description: '设备、账户与备份', items: ['系统设置', '管理密码', 'SSH 访问', '备份与升级', '重启设备', '计划任务'] }
	];
	var routeNames = { '#flash': '备份与升级', '#network': '网络接口', '#rules': '通信规则', '#diagnostics': '网络诊断', '#turboacc': 'TurboACC 加速', '#passwall': 'PassWall', '#opkg': '软件包' };
	var routeGroups = { '#flash': 'system', '#settings': 'system', '#network': 'wireless', '#rules': 'firewall', '#diagnostics': 'wireless', '#turboacc': 'acceleration', '#passwall': 'acceleration', '#opkg': 'applications' };
	function routeFor(name) {
		return Object.keys(routeNames).filter(function (hash) { return routeNames[hash] === name; })[0] || '#settings';
	}
	function routeForHash(hash) {
		return hash.split('-')[0];
	}
	var devices = [
		['客厅手机', '192.168.31.21', '信号良好', '-48 dBm'],
		['书房电脑', '192.168.31.32', '信号良好', '-53 dBm'],
		['平板设备', '192.168.31.43', '信号一般', '-67 dBm'],
		['智能音箱', '192.168.31.54', '信号良好', '-59 dBm'],
		['客厅电视', '192.168.31.65', '信号一般', '-72 dBm'],
		['家庭摄像头', '192.168.31.76', '信号良好', '-55 dBm']
	];
	function svg(name) {
		var element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		element.setAttribute('aria-hidden', 'true');
		var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
		use.setAttribute('href', '#i-' + name);
		element.appendChild(use);
		return element;
	}
	function drawer(open) {
		var sidebar = document.getElementById('yuos-sidebar');
		var toggle = document.getElementById('yuos-menu-toggle');
		sidebar.classList.toggle('is-open', open);
		document.getElementById('yuos-scrim').hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		toggle.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
		if (open) sidebar.querySelector('button').focus();
		else if (sidebar.contains(document.activeElement)) toggle.focus();
	}
	function renderMenu(active) {
		var nav = document.getElementById('yuos-mainmenu');
		nav.textContent = '';
		groups.forEach(function (group) {
			var wrapper = document.createElement('section');
			var open = group.id === active;
			wrapper.className = 'yuos-nav-group' + (open ? ' is-current is-open' : '');
			var button = document.createElement('button');
			button.type = 'button';
			button.className = 'yuos-nav-parent';
			button.setAttribute('aria-expanded', String(open));
			button.setAttribute('aria-label', group.title + '，展开或收起子菜单');
			button.appendChild(svg(group.icon));
			button.appendChild(document.createTextNode(group.title));
			button.appendChild(svg('chevron')).classList.add('yuos-nav-chevron');
			var submenu = document.createElement('div');
			submenu.className = 'yuos-submenu';
			var inner = document.createElement('div');
			group.items.forEach(function (name, index) {
				var link = document.createElement('a');
				link.href = group.id === 'overview' ? '#overview' : routeFor(name);
				link.textContent = name;
				var current = open && (routeForHash(location.hash) === link.hash || (index === 0 && link.hash === '#settings' && !routeNames[routeForHash(location.hash)]));
				if (current) link.setAttribute('aria-current', 'page');
				inner.appendChild(link);
			});
			submenu.appendChild(inner);
			button.addEventListener('click', function () {
				var expanded = !wrapper.classList.contains('is-open');
				wrapper.classList.toggle('is-open', expanded);
				button.setAttribute('aria-expanded', String(expanded));
			});
			wrapper.appendChild(button);
			wrapper.appendChild(submenu);
			nav.appendChild(wrapper);
		});
		var tabs = document.getElementById('yuos-tabbar');
		tabs.textContent = '';
		['overview', 'wireless', 'acceleration', 'applications'].forEach(function (id) {
			var group = groups.filter(function (g) { return g.id === id; })[0];
			var link = document.createElement('a');
			link.href = '#overview';
			link.appendChild(svg(group.icon));
			link.appendChild(document.createTextNode({ overview: '概览', wireless: '无线', acceleration: '加速', applications: '应用' }[id]));
			if (id === active) link.setAttribute('aria-current', 'page');
			tabs.appendChild(link);
		});
		var more = document.createElement('button');
		more.type = 'button';
		more.appendChild(svg('more'));
		more.appendChild(document.createTextNode('更多'));
		if (active === 'system' || active === 'firewall') more.setAttribute('aria-current', 'page');
		more.addEventListener('click', function () { drawer(true); });
		tabs.appendChild(more);
		var data = groups.filter(function (group) { return group.id === active; })[0];
		document.getElementById('yuos-page-title').textContent = routeNames[routeForHash(location.hash)] || data.items[0];
		document.getElementById('yuos-eyebrow').textContent = data.title + ' · ' + data.description;
		document.title = data.title + ' · YuOS 预览';
		var mobile = document.getElementById('yuos-mobile-section');
		mobile.textContent = '';
		mobile.hidden = false;
		var toggle = document.createElement('button');
		toggle.type = 'button';
		toggle.textContent = data.title + '功能';
		toggle.setAttribute('aria-expanded', 'false');
		var list = document.createElement('ul');
		list.hidden = true;
		data.items.forEach(function (name) {
			var li = document.createElement('li');
			var a = document.createElement('a');
			a.href = routeFor(name);
			a.textContent = name;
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
	var demoPackages = [
		['luci-app-demo', '1.0.0-1', '24 KB', '离线示例软件包', 'available'],
		['luci-i18n-demo-zh-cn', '1.0.0-1', '8 KB', '简体中文示例翻译', 'available'],
		['luci-app-example', '2.1.0-3', '32 KB', '已安装的虚构演示软件包', 'installed'],
		['luci-i18n-example-zh-cn', '2.1.0-3', '12 KB', '已安装的虚构中文翻译', 'installed']
	];
	var demoPackageMode = 'available';
	function setupPackagePreview() {
		var view = document.querySelector('#opkg-view #view');
		var controls = view.querySelector(':scope > .controls');
		view.classList.add('yuos-opkg');
		controls.classList.add('yuos-opkg-tools');
		controls.children[0].classList.add('yuos-opkg-space');
		controls.children[1].classList.add('yuos-opkg-filter');
		controls.children[2].classList.add('yuos-opkg-install');
		controls.children[3].classList.add('yuos-opkg-actions');
		view.querySelector(':scope > .cbi-tabmenu').classList.add('yuos-opkg-modes');
		document.getElementById('pager').parentElement.classList.add('yuos-opkg-pagination');
		var space = controls.children[0];
		var heading = document.createElement('div');
		heading.className = 'yuos-opkg-space-heading';
		heading.appendChild(space.querySelector('label'));
		var value = document.createElement('small');
		value.className = 'yuos-opkg-space-value';
		value.textContent = space.querySelector('.cbi-progressbar').title.replace(/\s*\(([^)]+)\)/, ' · $1');
		heading.appendChild(value);
		space.insertBefore(heading, space.firstChild);
	}
	function renderDemoPackages() {
		var filter = document.getElementById('demo-filter').value.trim().toLowerCase();
		var body = document.getElementById('demo-package-list');
		body.textContent = '';
		var matches = demoPackages.filter(function (data) {
			return (data[4] === 'available') === (demoPackageMode === 'available') &&
				(!filter || data[0].toLowerCase().indexOf(filter) !== -1 || data[3].toLowerCase().indexOf(filter) !== -1);
		});
		document.querySelectorAll('#opkg-view .yuos-opkg-modes > li').forEach(function (tab) {
			var selected = tab.getAttribute('data-mode') === demoPackageMode;
			tab.className = selected ? 'cbi-tab' : 'cbi-tab-disabled';
			if (selected) tab.querySelector('a').setAttribute('aria-current', 'page');
			else tab.querySelector('a').removeAttribute('aria-current');
		});
		document.querySelector('#pager .text').textContent = matches.length ? '正在显示 1-' + matches.length + '，共 ' + matches.length + ' 个' : '没有软件包';
		if (!matches.length) {
			var empty = document.createElement('tr');
			empty.className = 'tr placeholder';
			var cell = document.createElement('td');
			cell.colSpan = 5;
			cell.className = 'td';
			cell.textContent = '没有匹配的虚构演示软件包';
			empty.appendChild(cell);
			body.appendChild(empty);
			return;
		}
		var headers = document.querySelectorAll('#packages .cbi-section-table-titles > .th');
		matches.forEach(function (data) {
			var row = document.createElement('tr');
			row.className = 'tr';
			data.slice(0, 4).forEach(function (text, index) {
				var cell = document.createElement('td');
				cell.className = 'td';
				cell.textContent = text;
				cell.setAttribute('data-title', headers[index].textContent.trim());
				row.appendChild(cell);
			});
			var action = document.createElement('td');
			action.className = 'td';
			var button = document.createElement('button');
			button.type = 'button';
			button.className = 'btn demo-action ' + (data[4] === 'available' ? 'cbi-button-action' : 'cbi-button-negative');
			button.textContent = data[4] === 'available' ? '安装…' : '移除…';
			action.appendChild(button);
			row.appendChild(action);
			body.appendChild(row);
		});
	}
	function renderDevices(expanded) {
		var list = document.getElementById('demo-device-list');
		list.textContent = '';
		devices.slice(0, expanded ? devices.length : 5).forEach(function (data) {
			var row = document.createElement('div');
			row.className = 'yuos-device';
			var icon = document.createElement('span');
			icon.className = 'yuos-device-icon';
			icon.setAttribute('role', 'img');
			icon.setAttribute('aria-label', window.YuOSDevices.label(data[0]));
			icon.appendChild(svg(window.YuOSDevices.icon(data[0])));
			row.appendChild(icon);
			var identity = document.createElement('div');
			var name = document.createElement('strong');
			name.textContent = data[0];
			var ip = document.createElement('small');
			ip.textContent = data[1];
			identity.appendChild(name);
			identity.appendChild(ip);
			row.appendChild(identity);
			var signal = document.createElement('div');
			signal.className = 'yuos-device-signal';
			var state = document.createElement('span');
			state.textContent = data[2];
			var dbm = document.createElement('small');
			dbm.textContent = data[3];
			signal.appendChild(state);
			signal.appendChild(dbm);
			row.appendChild(signal);
			list.appendChild(row);
		});
		var button = document.getElementById('demo-show-all');
		button.textContent = expanded ? '收起终端列表' : '查看全部终端';
		button.setAttribute('aria-expanded', String(expanded));
	}
	function route() {
		var hash = routeForHash(location.hash);
		var pageNames = { '#network': 'admin-network-network', '#diagnostics': 'admin-network-diagnostics', '#turboacc': 'admin-network-turboacc', '#passwall': 'admin-services-passwall-settings', '#opkg': 'admin-system-opkg' };
		document.body.dataset.page = pageNames[hash] || (hash && hash !== '#overview' ? 'preview-' + hash.slice(1) : 'admin-status-overview');
		var views = { '#flash': 'flash-view', '#network': 'network-view', '#rules': 'rules-view', '#diagnostics': 'diagnostics-view', '#turboacc': 'turboacc-view', '#passwall': 'passwall-view', '#opkg': 'opkg-view' };
		Object.keys(views).forEach(function (key) { document.getElementById(views[key]).hidden = hash !== key; });
		document.getElementById('overview-view').hidden = !!routeNames[hash] || hash === '#settings';
		document.getElementById('settings-view').hidden = hash !== '#settings';
		var active = routeGroups[hash] || 'overview';
		renderMenu(active);
		drawer(false);
		var config = location.hash === '#flash-config';
		document.querySelectorAll('[data-demo-tab]').forEach(function (tab) {
			tab.parentElement.className = (tab.getAttribute('data-demo-tab') === 'config') === config ? 'cbi-tab' : 'cbi-tab-disabled';
		});
		document.querySelectorAll('#flash-view [data-initialized] > [data-tab]').forEach(function (panel) {
			panel.setAttribute('data-tab-active', String((panel.getAttribute('data-tab') === 'config') === config));
		});
		document.getElementById('yuos-live-status').textContent = routeNames[hash] ? '配置管理' : '演示数据';
		document.body.classList.toggle('yuos-detail-view', hash !== '#overview');
		window.scrollTo({ top: 0, behavior: 'auto' });
	}
	document.getElementById('yuos-menu-toggle').addEventListener('click', function () {
		drawer(this.getAttribute('aria-expanded') !== 'true');
	});
	document.getElementById('yuos-scrim').addEventListener('click', function () { drawer(false); });
	document.addEventListener('keydown', function (event) {
		if (event.key === 'Escape') drawer(false);
	});
	document.getElementById('demo-show-all').addEventListener('click', function () {
		renderDevices(this.getAttribute('aria-expanded') !== 'true');
	});
	document.getElementById('demo-apply').addEventListener('click', function () {
		var message = document.getElementById('demo-message');
		message.textContent = '这是离线预览，不会向路由器写入任何设置。';
		message.hidden = false;
	});
	document.getElementById('demo-reset').addEventListener('click', function () {
		document.getElementById('demo-hostname').value = 'YuOS-Router';
		document.getElementById('demo-timezone').selectedIndex = 0;
		document.getElementById('demo-language').selectedIndex = 0;
		document.getElementById('demo-ntp').checked = true;
		document.getElementById('demo-message').hidden = true;
		document.getElementById('demo-message').textContent = '这是离线预览，不会向路由器写入任何设置。';
	});
	document.getElementById('demo-filter').addEventListener('input', renderDemoPackages);
	document.getElementById('demo-filter-clear').addEventListener('click', function () {
		document.getElementById('demo-filter').value = '';
		renderDemoPackages();
	});
	document.querySelectorAll('#opkg-view .yuos-opkg-modes > li > a').forEach(function (tab) {
		tab.addEventListener('click', function (event) {
			event.preventDefault();
			demoPackageMode = tab.parentElement.getAttribute('data-mode');
			renderDemoPackages();
		});
	});
	window.addEventListener('hashchange', route);
	document.addEventListener('click', function (event) {
		if (event.target.closest('.demo-action')) {
			document.getElementById('demo-message').hidden = false;
			document.getElementById('demo-message').textContent = '这是离线功能演示，不会读取、上传或修改路由器配置。';
			document.getElementById('maincontent').appendChild(document.getElementById('demo-message'));
		}
	});
	setupPackagePreview();
	renderDevices(false);
	renderDemoPackages();
	route();
}());
