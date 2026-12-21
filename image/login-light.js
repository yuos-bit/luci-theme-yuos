(function () {
	'use strict';

	var canvas = document.getElementById('yuos-light-canvas');
	if (!canvas || !canvas.getContext) return;

	var context = canvas.getContext('2d', { alpha: false });
	if (!context) return;

	var base = document.createElement('canvas');
	var rays = document.createElement('canvas');
	var baseContext = base.getContext('2d');
	var rayContext = rays.getContext('2d');
	if (!baseContext || !rayContext) return;

	var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
	var scheme = window.matchMedia('(prefers-color-scheme: dark)');
	var width = 0;
	var height = 0;
	var scale = 1;
	var frame = 0;
	var resizeFrame = 0;
	var lastFrame = 0;
	var originTime = performance.now();
	var beamLayout = [
		{ offset: -.72, start: -.24, width: .018, spread: .058, opacity: .20, phase: .2 },
		{ offset: -.53, start: -.18, width: .042, spread: .10, opacity: .24, phase: 1.4 },
		{ offset: -.34, start: -.28, width: .012, spread: .034, opacity: .34, phase: 2.1 },
		{ offset: -.20, start: -.16, width: .070, spread: .14, opacity: .19, phase: 3.6 },
		{ offset: .01, start: -.30, width: .026, spread: .070, opacity: .32, phase: 4.2 },
		{ offset: .20, start: -.20, width: .054, spread: .12, opacity: .23, phase: 5.1 },
		{ offset: .40, start: -.26, width: .016, spread: .048, opacity: .20, phase: 6.3 },
		{ offset: .56, start: -.16, width: .085, spread: .16, opacity: .10, phase: 7.2 },
		{ offset: .78, start: -.30, width: .028, spread: .080, opacity: .17, phase: 8.4 }
	];

	function rgba(color, alpha) {
		return 'rgba(' + color.join(',') + ',' + alpha + ')';
	}

	function glow(ctx, x, y, radius, color, alpha) {
		var gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
		gradient.addColorStop(0, rgba(color, alpha));
		gradient.addColorStop(.28, rgba(color, alpha * .65));
		gradient.addColorStop(.64, rgba(color, alpha * .18));
		gradient.addColorStop(1, rgba(color, 0));
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, width, height);
	}

	function prepareBase() {
		var dark = scheme.matches;
		var gradient = baseContext.createLinearGradient(0, 0, width, height);
		if (dark) {
			gradient.addColorStop(0, '#102638');
			gradient.addColorStop(.43, '#0c1827');
			gradient.addColorStop(1, '#111322');
		} else {
			gradient.addColorStop(0, '#d9eaf8');
			gradient.addColorStop(.46, '#e9f1f7');
			gradient.addColorStop(1, '#eeedf8');
		}
		baseContext.fillStyle = gradient;
		baseContext.fillRect(0, 0, width, height);
		baseContext.globalCompositeOperation = dark ? 'screen' : 'source-over';
		glow(baseContext, -width * .05, -height * .14, Math.max(width, height) * .88,
			[255, 248, 224], dark ? .16 : .76);
		glow(baseContext, width * 1.02, height * 1.08, Math.max(width, height) * .85,
			[158, 181, 255], dark ? .13 : .30);
		glow(baseContext, width * .74, height * .82, Math.max(width, height) * .57,
			[151, 220, 239], dark ? .08 : .16);
		baseContext.globalCompositeOperation = 'source-over';
	}

	function drawBeam(beam, index, time) {
		var dark = scheme.matches;
		var length = Math.sqrt(width * width + height * height);
		var angle = Math.atan2(height, width) * .55 + Math.PI / 9;
		var drift = Math.sin(time * .00024 + beam.phase) * length * .011;
		var start = beam.start * length;
		var end = length * 1.38;
		var halfWidth = beam.width * length * .5;
		var spread = beam.spread * length * .5 * (1 + Math.sin(time * .00012 + beam.phase) * .035);
		var offset = beam.offset * length + drift;
		var opacity = beam.opacity * (dark ? .54 : 1) * (.84 + Math.sin(time * .00028 + beam.phase) * .16);
		var color = index % 3 === 1 ? [218, 235, 255] : [255, 249, 228];

		rayContext.save();
		rayContext.translate(-width * .07, -height * .10);
		rayContext.rotate(angle);
		rayContext.translate(0, offset);
		rayContext.filter = 'blur(' + Math.max(5, length * .0045) + 'px)';
		var gradient = rayContext.createLinearGradient(start, 0, end, 0);
		gradient.addColorStop(0, rgba(color, 0));
		gradient.addColorStop(.14, rgba(color, opacity * .55));
		gradient.addColorStop(.34, rgba(color, opacity));
		gradient.addColorStop(.68, rgba(color, opacity * .62));
		gradient.addColorStop(1, rgba(color, 0));
		rayContext.fillStyle = gradient;
		rayContext.beginPath();
		rayContext.moveTo(start, -halfWidth);
		rayContext.lineTo(end, -spread);
		rayContext.lineTo(end, spread);
		rayContext.lineTo(start, halfWidth);
		rayContext.closePath();
		rayContext.fill();
		rayContext.restore();
	}

	function paint(now) {
		context.globalCompositeOperation = 'source-over';
		context.drawImage(base, 0, 0, width, height);
		rayContext.clearRect(0, 0, width, height);
		beamLayout.forEach(function (beam, index) { drawBeam(beam, index, now); });
		context.globalCompositeOperation = 'screen';
		context.drawImage(rays, 0, 0, width, height);
		context.globalCompositeOperation = 'source-over';
	}

	function setSize(target, ctx) {
		target.width = Math.max(1, Math.round(width * scale));
		target.height = Math.max(1, Math.round(height * scale));
		ctx.setTransform(scale, 0, 0, scale, 0, 0);
	}

	function resize() {
		width = Math.max(1, window.innerWidth);
		height = Math.max(1, window.innerHeight);
		scale = Math.min(window.devicePixelRatio || 1, 1.5,
			Math.sqrt(1500000 / (width * height)));
		[canvas, base, rays].forEach(function (target) {
			setSize(target, target === canvas ? context : target === base ? baseContext : rayContext);
		});
		prepareBase();
		paint(originTime);
	}

	function tick(now) {
		frame = 0;
		if (motion.matches || document.hidden) return;
		if (now - lastFrame >= 1000 / 24) {
			paint(now - originTime);
			lastFrame = now;
		}
		frame = requestAnimationFrame(tick);
	}

	function start() {
		if (motion.matches || document.hidden || frame) return;
		lastFrame = 0;
		frame = requestAnimationFrame(tick);
	}

	function stop() {
		if (frame) cancelAnimationFrame(frame);
		frame = 0;
	}

	function preferenceChanged() {
		stop();
		prepareBase();
		paint(originTime);
		start();
	}

	function queueResize() {
		if (resizeFrame) cancelAnimationFrame(resizeFrame);
		resizeFrame = requestAnimationFrame(function () {
			resizeFrame = 0;
			resize();
		});
	}

	function listen(query, handler) {
		if (query.addEventListener) query.addEventListener('change', handler);
		else if (query.addListener) query.addListener(handler);
	}

	listen(motion, preferenceChanged);
	listen(scheme, preferenceChanged);
	window.addEventListener('resize', queueResize, { passive: true });
	document.addEventListener('visibilitychange', function () {
		if (document.hidden) stop();
		else start();
	});
	window.addEventListener('pagehide', stop);
	window.addEventListener('pageshow', start);
	resize();
	start();
})();
