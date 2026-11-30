/*
  The fly-through from the hero into the map.

  As the page scrolls from the hero to the map, the robot's points are redrawn on a fixed
  canvas over the page: the view closes in on its head, then the points leave, head first,
  and land on the map's nodes and connections. When they have landed the real map fades in
  underneath and they fade out. It follows the scroll position, so it also plays backwards.

  hero.js hands over where its points are (HeroCloud); map.js says where they should land
  and is told when to appear (MapGraph). Reduced motion skips all of this.
*/
(function () {
  "use strict";

  var canvas = document.querySelector("[data-flight]");
  var heroEl = document.querySelector(".hero");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!canvas || !canvas.getContext || !heroEl) return;
  var ctx = canvas.getContext("2d");

  var w = 0, h = 0, dpr = 1;
  var active = false, snap = null, land = null, buckets = [], delay = null, arc = null, head = [0, 0];
  var queued = false;

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function ease(t) { return t * t * (3 - 2 * t); }

  function fit() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth;
    h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }

  // Scroll positions where the flight starts (just after leaving the top) and ends (map in view).
  function range() {
    var hero = heroEl.getBoundingClientRect(), stage = window.MapGraph.stage.getBoundingClientRect(), y = window.scrollY;
    var s0 = hero.top + y + hero.height * 0.06;
    return [s0, Math.max(s0 + 240, stage.top + y - h * 0.3)];
  }

  function begin() {
    snap = window.HeroCloud.snapshot();
    var n = snap.n, i;
    land = window.MapGraph.targets(n);

    // The head: the flight closes in on it, and its points leave first.
    var hx = 0, hy = 0, count = 0;
    for (i = 0; i < n; i++) {
      if (snap.group[i] === 1 && snap.styles[i]) { hx += snap.x[i]; hy += snap.y[i]; count++; }
    }
    head = count ? [hx / count, hy / count] : [w / 2, h / 3];

    var far = 1;
    delay = new Float32Array(n);
    arc = new Float32Array(n);
    for (i = 0; i < n; i++) {
      delay[i] = Math.hypot(snap.x[i] - head[0], snap.y[i] - head[1]);
      if (delay[i] > far) far = delay[i];
    }
    var seed = 9;
    for (i = 0; i < n; i++) {
      seed = (seed * 16807) % 2147483647;
      delay[i] = delay[i] / far * 0.16;
      arc[i] = (seed / 2147483647 - 0.5) * 170;
    }

    // Points of one colour are drawn together.
    var byStyle = {};
    for (i = 0; i < n; i++) {
      var st = snap.styles[i];
      if (!st) continue;
      (byStyle[st] || (byStyle[st] = [])).push(i);
    }
    buckets = Object.keys(byStyle).map(function (st) { return { style: st, list: byStyle[st] }; });

    window.HeroCloud.hide(true);
    active = true;
  }

  function end() {
    if (!active) return;
    active = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    window.HeroCloud.hide(false);
  }

  function draw(p) {
    var hr = window.HeroCloud.canvas.getBoundingClientRect(), mr = window.MapGraph.svg.getBoundingClientRect();
    var z = ease(clamp01(p / 0.45)), zoom = 1 + 1.15 * z;
    // Close in on the head while it drifts toward the middle of the screen.
    var hx = hr.left + head[0], hy = hr.top + head[1];
    var fx = hx + (w * 0.5 - hx) * 0.55 * z, fy = hy + (h * 0.42 - hy) * 0.55 * z;
    var X = snap.x, Y = snap.y, TX = land.x, TY = land.y, size = 1.6 + 0.5 * z, half = size / 2;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = p > 0.9 ? clamp01((1 - p) / 0.1) : 1;
    for (var b = 0; b < buckets.length; b++) {
      var list = buckets[b].list;
      ctx.fillStyle = buckets[b].style;
      for (var k = 0; k < list.length; k++) {
        var i = list[k];
        var x = fx + (X[i] - head[0]) * zoom, y = fy + (Y[i] - head[1]) * zoom;
        var e = (p - 0.22 - delay[i]) / 0.62;
        if (e > 0) {
          e = ease(e > 1 ? 1 : e);
          var dx = mr.left + TX[i] - x, dy = mr.top + TY[i] - y, len = Math.sqrt(dx * dx + dy * dy) + 0.01;
          var bow = Math.sin(Math.PI * e) * arc[i]; // each point takes its own curved way there
          x += dx * e - dy / len * bow;
          y += dy * e + dx / len * bow;
        }
        if (x < -4 || y < -4 || x > w + 4 || y > h + 4) continue;
        ctx.fillRect(x - half, y - half, size, size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }

  function tick() {
    queued = false;
    if (!window.HeroCloud || !window.MapGraph) return;
    if (motion.matches) { end(); window.MapGraph.reveal(); return; }
    var r = range(), p = (window.scrollY - r[0]) / (r[1] - r[0]);
    if (p >= 0.9) window.MapGraph.reveal();
    if (p <= 0 || p >= 1) { end(); return; }
    if (!active) begin();
    draw(p);
  }

  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(tick);
  }

  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", function () {
    fit();
    if (active) end(); // layout moved: take a fresh snapshot on the next frame
    queue();
  });
  if (motion.addEventListener) motion.addEventListener("change", queue);

  fit();
  queue();
})();
