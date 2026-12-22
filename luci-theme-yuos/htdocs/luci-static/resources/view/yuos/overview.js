'use strict';'require view';'require rpc';'require poll';

var call = function (object, method, params) {
	return rpc.declare({ object: object, method: method, params: params, expect: { '': {} } });
};
var rpcBoard = call('system', 'board');
var rpcInfo = call('system', 'info');
var rpcNetworks = call('network.interface', 'dump');
var rpcHosts = call('luci-rpc', 'getHostHints');
var rpcLeases = call('luci-rpc', 'getDHCPLeases');
var rpcWireless = call('luci-rpc', 'getWirelessDevices');
var rpcCPU = call('luci', 'getCPUUsage');
var rpcTemperature = call('luci', 'getTempInfo');
var rpcPorts = call('luci', 'getETHInfo');
var rpcOnline = call('luci', 'getOnlineUsers');
var rpcAccess = rpc.declare({
	object: 'session', method: 'access', params: ['scope', 'object', 'function'],
	expect: { access: false }
});
var rpcAssoclist = rpc.declare({ object: 'iwinfo', method: 'assoclist', params: ['device'] });
var rpcRealtime = rpc.declare({
	object: 'luci', method: 'getRealtimeStats', params: ['mode', 'device']
});

function safe(value) { return L.resolveDefault(value, {}); }
function first(list) { return Array.isArray(list) && list.length ? list[0] : null; }
function text(value, fallback) { return value === null || value === undefined || value === '' ? (fallback || '—') : String(value); }
function bytes(value) {
	if (!isFinite(value) || value < 0) return '—';
	var units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
	var n = value, i = 0;
	while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
	return (n >= 100 || i === 0 ? n.toFixed(0) : n.toFixed(1)) + ' ' + units[i];
}
function size(value) {
	if (!isFinite(value)) return '—';
	var n = value / 1048576;
	return n >= 1024 ? (n / 1024).toFixed(1) + ' GB' : n.toFixed(0) + ' MB';
}
function duration(seconds) {
	seconds = parseInt(seconds, 10) || 0;
	var days = Math.floor(seconds / 86400), hours = Math.floor(seconds % 86400 / 3600);
	return (days ? days + ' 天 ' : '') + hours + ' 小时';
}
function percentage(value) { return Math.max(0, Math.min(100, Math.round(value))); }
function hostName(host) { return (host && host.name ? host.name.replace(/\.lan$/, '') : '') || '未知设备'; }
function ip4(host) { return host && host.ipaddrs && host.ipaddrs[0] ? host.ipaddrs[0] : ''; }
function signal(dbm) {
	if (typeof dbm !== 'number') return '已连接';
	return dbm >= -60 ? '信号良好' : dbm >= -75 ? '信号一般' : '信号较弱';
}
function icon(name) {
	var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
	s.setAttribute('aria-hidden', 'true');
	var u = document.createElementNS('http://www.w3.org/2000/svg', 'use');
	u.setAttribute('href', '#i-' + name);
	s.appendChild(u);
	return s;
}
function el(tag, className, value) {
	var node = document.createElement(tag);
	if (className) node.className = className;
	if (value !== undefined) node.textContent = value;
	return node;
}
function stat(id, title, iconName) {
	var card = el('article', 'yuos-stat');
	var heading = el('div', 'yuos-stat-heading');
	heading.appendChild(icon(iconName));
	heading.appendChild(document.createTextNode(title));
	card.appendChild(heading);
	card.appendChild(el('strong', 'yuos-stat-value', '—')).id = 'yuos-stat-' + id;
	card.appendChild(el('small', 'yuos-stat-detail', '正在读取…')).id = 'yuos-detail-' + id;
	return card;
}
function update(id, value) {
	var node = document.getElementById(id);
	if (node && node.textContent !== String(value)) node.textContent = value;
}
function linkCard(parent, title, href, note) {
	var card = el('section', 'yuos-card');
	var head = el('div', 'yuos-card-header');
	head.appendChild(el('h3', '', title));
	if (href) {
		var a = document.createElement('a');
		a.href = href;
		a.textContent = '管理';
		a.appendChild(icon('chevron'));
		head.appendChild(a);
	} else if (note) head.appendChild(el('small', '', note));
	card.appendChild(head);
	parent.appendChild(card);
	return card;
}
function meter(card, id) {
	var m = el('div', 'yuos-meter');
	m.setAttribute('aria-hidden', 'true');
	m.appendChild(el('span')).id = id;
	card.appendChild(m);
}
function build(root) {
	root.innerHTML = '';
	var intro = el('div', 'yuos-overview-intro');
	var badge = el('span', 'yuos-badge');
	badge.id = 'yuos-wan-badge';
	badge.appendChild(el('span', '', '正在检测')).id = 'yuos-wan-badge-text';
	badge.appendChild(icon('check'));
	intro.appendChild(badge);
	root.appendChild(intro);

	var hero = el('section', 'yuos-hero');
	hero.setAttribute('aria-label', '互联网到本机再到终端的连接拓扑');
	var topology = el('div', 'yuos-topology');
	function node(id, title, iconName, detail) {
		var n = el('div', 'yuos-topology-node');
		n.appendChild(el('div', 'yuos-node-icon')).appendChild(icon(iconName));
		n.appendChild(el('strong', '', title)).id = 'yuos-node-' + id;
		n.appendChild(el('small', '', detail)).id = 'yuos-node-detail-' + id;
		topology.appendChild(n);
	}
	function connection(id) {
		var c = el('div', 'yuos-link');
		c.id = id;
		c.appendChild(el('span', 'yuos-packet'));
		c.appendChild(el('span', 'yuos-packet is-reverse'));
		topology.appendChild(c);
	}
	node('internet', '互联网', 'globe', '检测中');
	connection('yuos-link-wan');
	node('router', '本机', 'router', 'OpenWrt');
	connection('yuos-link-lan');
	node('devices', '终端', 'devices', '正在读取');
	hero.appendChild(topology);
	var rates = el('div', 'yuos-hero-rates');
	['down', 'up'].forEach(function (direction) {
		var r = el('div', 'yuos-rate');
		r.appendChild(icon(direction));
		r.appendChild(document.createTextNode(direction === 'down' ? '下载' : '上传'));
		r.appendChild(el('strong', '', '—')).id = 'yuos-rate-' + direction;
		rates.appendChild(r);
	});
	hero.appendChild(rates);
	root.appendChild(hero);

	var stats = el('section', 'yuos-stats');
	stats.setAttribute('aria-label', '设备运行指标');
	var cpu = stat('cpu', 'CPU 使用率', 'cpu');
	var memory = stat('memory', '内存使用', 'memory');
	var wifi = stat('wifi', '无线网络', 'wifi');
	var temperature = stat('temperature', '设备温度', 'temp');
	stats.appendChild(cpu);
	stats.appendChild(memory);
	stats.appendChild(wifi);
	stats.appendChild(temperature);
	root.appendChild(stats);
	meter(cpu, 'yuos-meter-cpu');
	meter(memory, 'yuos-meter-memory');

	var grid = el('div', 'yuos-overview-grid');
	var devices = linkCard(grid, '无线终端', L.url('admin/status/realtime/wireless'), null);
	var list = el('div', 'yuos-device-list');
	list.id = 'yuos-device-list';
	list.appendChild(el('div', 'yuos-skeleton', '正在读取在线终端…'));
	devices.appendChild(list);
	devices.appendChild(el('p', 'yuos-section-note', '仅列出无线接入点当前已关联的终端；DHCP 租约数量可能包含已离线设备。'));
	var actions = el('div', 'yuos-section-actions');
	var showAll = el('button', '', '查看全部终端');
	showAll.type = 'button';
	showAll.hidden = true;
	showAll.addEventListener('click', function () {
		var expanded = showAll.getAttribute('aria-expanded') === 'true';
		showAll.setAttribute('aria-expanded', String(!expanded));
		showAll.textContent = expanded ? '查看全部终端' : '收起终端列表';
		root.dispatchEvent(new CustomEvent('yuos-toggle-devices'));
	});
	showAll.setAttribute('aria-expanded', 'false');
	actions.appendChild(showAll);
	devices.appendChild(actions);
	var details = linkCard(grid, '本机信息', L.url('admin/system/system'), null);
	var info = el('dl', 'yuos-info-list');
	info.id = 'yuos-system-info';
	info.appendChild(el('div', 'yuos-skeleton', '正在读取设备信息…'));
	details.appendChild(info);
	root.appendChild(grid);
	var status = document.getElementById('yuos-live-status');
	if (status) status.textContent = '每 5 秒更新';
	return root;
}

function findWan(dump) {
	var interfaces = (dump && dump.interface) || [];
	return interfaces.filter(function (i) { return i.interface === 'wan' && i.up; })[0] ||
		interfaces.filter(function (i) { return i.route && i.route.some(function (r) { return r.target === '0.0.0.0' && r.mask === 0; }); })[0] || null;
}
function getStats(device) {
	if (!device) return Promise.resolve([]);
	return safe(rpcRealtime('interface', device)).then(function (result) {
		return Array.isArray(result) ? result : (result && result.result ? result.result : []);
	});
}
function calculateRate(samples) {
	if (!Array.isArray(samples) || samples.length < 2) return null;
	var pairs = [];
	for (var i = 1; i < samples.length; i++) {
		var current = samples[i], previous = samples[i - 1];
		var delta = current[0] - previous[0];
		if (delta > 0 && delta <= 20 && current[1] >= previous[1] && current[3] >= previous[3]) {
			pairs.push({ dt: delta, rx: current[1] - previous[1], tx: current[3] - previous[3] });
		}
	}
	if (!pairs.length) return null;
	var latest = pairs.slice(-5).reduce(function (total, pair) {
		total.dt += pair.dt; total.rx += pair.rx; total.tx += pair.tx; return total;
	}, { dt: 0, rx: 0, tx: 0 });
	return { rx: latest.rx / latest.dt, tx: latest.tx / latest.dt };
}
function radioList(wireless) {
	var result = [];
	if (!wireless) return result;
	if (Array.isArray(wireless.devices)) return wireless.devices;
	Object.keys(wireless).forEach(function (name) {
		if (wireless[name] && typeof wireless[name] === 'object' && Array.isArray(wireless[name].interfaces)) {
			result.push(Object.assign({ name: name }, wireless[name]));
		}
	});
	return result;
}
function wirelessClients(wireless, permission) {
	var devices = radioList(wireless);
	var requests = [];
	if (!permission) return Promise.resolve({ clients: [], radios: devices.length, detailed: false });
	devices.forEach(function (device) {
		(device.interfaces || []).forEach(function (network) {
			if (!network.ifname) return;
			var assoc = rpcAssoclist;
			requests.push(safe(assoc(network.ifname)).then(function (reply) {
				var results = Array.isArray(reply) ? reply : (reply.results || []);
				return results.map(function (client) {
					client._network = network;
					client._radio = device;
					return client;
				});
			}));
		});
	});
	return Promise.all(requests).then(function (groups) {
		var clients = [];
		groups.forEach(function (group) { clients = clients.concat(group); });
		return { clients: clients, radios: devices.length, detailed: true };
	});
}
function renderDevices(clients, hosts, expanded) {
	var list = document.getElementById('yuos-device-list');
	var button = document.querySelector('.yuos-section-actions button');
	if (!list) return;
	list.innerHTML = '';
	var known = clients.filter(function (client) { return hosts[client.mac] && ip4(hosts[client.mac]); });
	var sorted = (known.length ? known : clients).sort(function (a, b) {
		return hostName(hosts[a.mac]).localeCompare(hostName(hosts[b.mac]));
	});
	var visible = expanded ? sorted : sorted.slice(0, 5);
	if (button) button.hidden = sorted.length <= 5;
	if (!sorted.length) {
		list.appendChild(el('div', 'yuos-empty', '暂无无线终端连接'));
		return;
	}
	visible.forEach(function (client) {
		var host = hosts[client.mac] || {};
		var name = hostName(host);
		var row = el('div', 'yuos-device');
		var deviceIcon = row.appendChild(el('span', 'yuos-device-icon'));
		deviceIcon.setAttribute('role', 'img');
		deviceIcon.setAttribute('aria-label', window.YuOSDevices ? window.YuOSDevices.label(name) : '其他终端');
		deviceIcon.appendChild(icon(window.YuOSDevices ? window.YuOSDevices.icon(name) : 'devices'));
		var identity = el('div');
		identity.appendChild(el('strong', '', name));
		identity.appendChild(el('small', '', ip4(host) || client.mac));
		row.appendChild(identity);
		var status = el('div', 'yuos-device-signal');
		status.appendChild(el('span', '', signal(client.signal)));
		status.appendChild(el('small', '', typeof client.signal === 'number' ? client.signal + ' dBm' : ''));
		row.appendChild(status);
		list.appendChild(row);
	});
}
function renderInfo(board, info, lan, wan) {
	var list = document.getElementById('yuos-system-info');
	if (!list) return;
	list.innerHTML = '';
	var mem = info.memory || {};
	var rows = [
		['设备型号', text(board.model)],
		['固件版本', board.release ? (board.release.distribution + ' ' + board.release.version) : '—'],
		['运行时间', duration(info.uptime)],
		['局域网地址', lan && first(lan['ipv4-address']) ? first(lan['ipv4-address']).address : '—'],
		['外网地址', wan && first(wan['ipv4-address']) ? first(wan['ipv4-address']).address : '—'],
		['DNS 服务', wan && first(wan['dns-server']) ? first(wan['dns-server']) : '自动获取'],
		['可用内存', size(mem.available || mem.free)]
	];
	rows.forEach(function (pair) {
		var row = el('div');
		row.appendChild(el('dt', '', pair[0]));
		row.appendChild(el('dd', '', pair[1]));
		list.appendChild(row);
	});
}

return view.extend({
	init: function (root) {
		this.root = root;
		this.expanded = false;
		this.clients = [];
		this.hosts = {};
		this.stale = false;
		var icons = window.YuOSDevices ? Promise.resolve() : new Promise(function (resolve) {
			var script = document.createElement('script');
			script.src = L.env.media + '/device-icons.js?v=1.0.0-43';
			script.onload = resolve;
			script.onerror = resolve;
			document.head.appendChild(script);
		});
		return icons.then(L.bind(function () {
			this.root = build(root);
			root.addEventListener('yuos-toggle-devices', L.bind(function () {
				this.expanded = !this.expanded;
				renderDevices(this.clients, this.hosts, this.expanded);
			}, this));
			return this.refresh().then(L.bind(function () {
				this.poll = L.bind(this.refresh, this);
				poll.add(this.poll, 5);
			}, this));
		}, this));
	},
	refresh: function () {
		if (!this.boardRequest) this.boardRequest = safe(rpcBoard());
		return Promise.all([
			this.boardRequest, safe(rpcInfo()), safe(rpcNetworks()), safe(rpcHosts()), safe(rpcWireless()),
			safe(rpcCPU()), safe(rpcTemperature()), safe(rpcPorts()), safe(rpcOnline()), safe(rpcAccess('ubus', 'iwinfo', 'assoclist'))
		]).then(L.bind(function (data) {
			var board = data[0], info = data[1], dump = data[2], hosts = data[3] || {};
			var wireless = data[4], cpu = data[5], temperature = data[6], online = data[8], permission = data[9];
			var interfaces = dump.interface || [];
			var wan = findWan(dump);
			var lan = interfaces.filter(function (i) { return i.interface === 'lan'; })[0];
			var mem = info.memory || {};
			var used = mem.total ? mem.total - (mem.available || mem.free || 0) : 0;
			var memPercent = mem.total ? percentage(used / mem.total * 100) : 0;
			var cpuPercent = parseFloat(cpu.cpuusage) || 0;
			var radios = radioList(wireless);
			var enabledRadios = radios.filter(function (r) { return !r.disabled; }).length;
			update('yuos-stat-cpu', cpuPercent.toFixed(0) + '%');
			update('yuos-detail-cpu', '运行 ' + duration(info.uptime));
			update('yuos-meter-cpu', '');
			document.getElementById('yuos-meter-cpu').style.width = percentage(cpuPercent) + '%';
			update('yuos-stat-memory', memPercent + '%');
			update('yuos-detail-memory', size(used) + ' / ' + size(mem.total));
			document.getElementById('yuos-meter-memory').style.width = memPercent + '%';
			update('yuos-stat-wifi', enabledRadios + ' / ' + radios.length);
			update('yuos-detail-wifi', enabledRadios ? '无线频段已启用' : '无线网络未启用');
			var temp = temperature.tempinfo || '';
			var cpuTemp = temp.match(/CPU:\s*([\d.]+°C)/);
			update('yuos-stat-temperature', cpuTemp ? cpuTemp[1] : (temp ? '已提供' : '正常'));
			update('yuos-detail-temperature', temp || '设备未提供温度信息');
			update('yuos-node-router', board.hostname || '本机');
			update('yuos-node-detail-router', board.model || 'OpenWrt');
			update('yuos-node-internet', wan ? '互联网' : '未连接');
			var wan4 = wan && first(wan['ipv4-address']);
			update('yuos-node-detail-internet', wan4 ? wan4.address : '请检查外网连接');
			var badge = document.getElementById('yuos-wan-badge');
			badge.classList.toggle('is-offline', !wan);
			update('yuos-wan-badge-text', wan ? '互联网已连接' : '互联网未连接');
			document.getElementById('yuos-link-wan').classList.toggle('is-connected', !!wan);
			document.getElementById('yuos-link-lan').classList.toggle('is-connected', !!lan);
			renderInfo(board, info, lan, wan);
			return Promise.all([
				getStats(wan && wan.l3_device).then(function (samples) {
					var rates = calculateRate(samples);
					update('yuos-rate-down', rates ? bytes(rates.rx) : '等待采样');
					update('yuos-rate-up', rates ? bytes(rates.tx) : '等待采样');
				}),
				wirelessClients(wireless, permission).then(L.bind(function (result) {
					this.clients = result.clients;
					this.hosts = hosts;
					var count = result.clients.length;
					update('yuos-node-devices', count + ' 台在线');
					update('yuos-node-detail-devices', 'Wi-Fi 已关联');
					renderDevices(this.clients, hosts, this.expanded);
					if (!result.detailed) {
						var countText = online.onlineusers ? parseInt(online.onlineusers, 10) : 0;
						update('yuos-node-devices', countText + ' 台在线');
						update('yuos-node-detail-devices', '系统邻居统计');
					}
				}, this))
			]).then(L.bind(function () {
				var status = document.getElementById('yuos-live-status');
				if (status) status.textContent = '每 5 秒更新';
				document.querySelector('.yuos-toolbar-status').classList.remove('is-stale');
				this.stale = false;
			}, this));
		}, this)).catch(L.bind(function (error) {
			var status = document.getElementById('yuos-live-status');
			if (status) status.textContent = '数据更新暂时中断';
			document.querySelector('.yuos-toolbar-status').classList.add('is-stale');
			if (!this.stale) console.warn('YuOS live update failed:', error);
			this.stale = true;
			throw error;
		}, this));
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
