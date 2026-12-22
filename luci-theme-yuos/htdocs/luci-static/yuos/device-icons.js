/* Type-aware terminal icons based on explicit host-name hints; unknown devices stay generic. */
(function (root, factory) {
	var api = factory();
	if (typeof module === 'object' && module.exports) module.exports = api;
	if (root) root.YuOSDevices = api;
}(typeof window !== 'undefined' ? window : null, function () {
	'use strict';
	var labels = {
		phone: '手机', tablet: '平板设备', computer: '电脑', camera: '摄像头',
		television: '电视', speaker: '智能音箱', watch: '手表', appliance: '智能家电', generic: '其他终端'
	};
	function match(name, expression) {
		return expression.test(String(name || '').toLowerCase());
	}
	function type(name) {
		/* Laptop/MacBook precede phone so "macbook" is never treated as a phone. */
		if (match(name, /(^|[^a-z])(desktop|laptop|macbook|imac|thinkpad|surface|workstation|windows|电脑|笔记本|台式机)|(?:^|[^a-z])(?:pc|mac)(?:[-_.0-9 ]|$)/)) return 'computer';
		if (match(name, /camera|webcam|doorbell|摄像头|摄像机|门铃|猫眼|nvr|dvr|ipc(?:am)?(?:[-_. ]|$)|(?:^|[-_. ])(?:ipc|cam)(?:[-_. ]|$)/)) return 'camera';
		if (match(name, /(?:^|[^a-z])(?:ipad|tablet|tab)(?:[-_. ]|$)|平板/)) return 'tablet';
		if (match(name, /(?:^|[^a-z])(?:iphone|android|mobile|phone|pixel|galaxy|redmi|xiaomi|huawei|honor|oneplus|oppo|vivo|realme|meizu|nubia|iqoo|mi)(?:[-_.0-9 ]|$)|手机/)) return 'phone';
		if (match(name, /(?:^|[^a-z])(?:watch|band)(?:[-_. ]|$)|手表|手环/)) return 'watch';
		if (match(name, /television|(?:^|[^a-z])tv(?:[-_. ]|$)|tv[-_. ]|电视|投影|projector/)) return 'television';
		if (match(name, /speaker|soundbar|音箱|音响/)) return 'speaker';
		if (match(name, /sensor|plug|socket|switch|light|thermostat|vacuum|传感器|插座|开关|灯具|扫地|温控/)) return 'appliance';
		return 'generic';
	}
	return {
		type: type,
		label: function (name) { return labels[type(name)]; },
		icon: function (name) { var kind = type(name); return kind === 'generic' ? 'devices' : kind; }
	};
}));
