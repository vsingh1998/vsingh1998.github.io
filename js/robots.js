/*
  The point-cloud robots below the hero.

  Path: one cloud of points is all five machines. Scrolling through an era plays that machine's
        act (wheels roll, the camera looks around, the car drives and sweeps its lidar, the arm
        picks and places a parcel, the humanoid walks, turns to you and waves). Crossing into the
        next era dissolves the cloud and rebuilds it, from the floor up, as the next machine.
        The station next to the lane robot is marked as current.
  Line-up: the five robots side by side; pointing at one spins it.

  One animation loop draws only what is on screen. Models and renderers live in cloud.js.
*/
(function () {
  "use strict";

  var C = window.Cloud;
  if (!C) return;

  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var TAU = Math.PI * 2;

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(e0, e1, x) { var t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); }
  function mod(a, n) { return ((a % n) + n) % n; }
  function now() { return performance.now(); }

  /* ---------------------------------------------------------------- Arm keyframes */

  var HOME = [Math.PI / 2, 0];
  var PICK_UP = C.armIK(C.ARM.pick, 0.5), PICK = C.armIK(C.ARM.pick, 0.2);
  var PLACE_UP = C.armIK(-C.ARM.pick, 0.5), PLACE = C.armIK(-C.ARM.pick, 0.2);
  var ARM_KEYS = [
    [0, HOME], [0.1, HOME], [0.22, PICK_UP], [0.3, PICK], [0.36, PICK], [0.46, PICK_UP],
    [0.7, PLACE_UP], [0.8, PLACE], [0.86, PLACE], [0.96, PLACE_UP], [1, PLACE_UP]
  ];

  function armAt(t) {
    for (var i = 1; i < ARM_KEYS.length; i++) {
      if (t <= ARM_KEYS[i][0]) {
        var a = ARM_KEYS[i - 1], b = ARM_KEYS[i], k = smooth(a[0], b[0], t);
        return [lerp(a[1][0], b[1][0], k), lerp(a[1][1], b[1][1], k)];
      }
    }
    return ARM_KEYS[ARM_KEYS.length - 1][1];
  }

  /* ---------------------------------------------------------------- What each machine does at progress t */

  var ERA = {
    signals: function (t, G) {
      var trace = mod(t * 5, 1) * 0.44 - 0.22, track = t * 3;
      return {
        pose: { wheel: t * 14 },
        yaw: -0.65 + t * 1.1,
        mark: function (i, x, y, z) {
          var g = G[i];
          if (g === 3) return mod(z + track, 0.24) < 0.12 ? 1 : 0;
          if (g === 2) return Math.abs(x - trace) < 0.035 ? 2 : 1;
          return 1;
        }
      };
    },
    pixels: function (t) {
      return { pose: { look: Math.sin(t * TAU * 1.5) * 0.6, ring: t * 10 }, yaw: -0.45 + t * 0.6 };
    },
    roads: function (t, G, time) {
      var lane = t * 8;
      return {
        pose: { wheel: t * 40, beam: time * 2.2 + t * 12 },
        yaw: -0.8 + t * 0.4,
        mark: function (i, x) { return G[i] === 4 ? (mod(x + lane, 0.32) < 0.16 ? 1 : 0) : 1; }
      };
    },
    arms: function (t) {
      var a = armAt(t);
      var box = t < 0.33 ? [C.ARM.pick, 0.1] : t >= 0.83 ? [-C.ARM.pick, 0.1] : null;
      return { pose: { t1: a[0], t2: a[1], box: box }, yaw: -0.32 + t * 0.25 };
    },
    humanoids: function (t) {
      var walk = smooth(0.02, 0.1, t) * (1 - smooth(0.62, 0.72, t));
      var face = smooth(0.62, 0.8, t), wave = smooth(0.82, 0.9, t);
      return {
        pose: {
          walk: t * TAU * 5, amp: walk,
          waveS: 2.05 * wave, waveE: (0.55 + 0.38 * Math.sin(t * TAU * 14)) * wave
        },
        yaw: lerp(1.3, -0.25, face)
      };
    }
  };

  var REST = {
    signals: { pose: {}, yaw: -0.4 },
    pixels: { pose: { look: 0.3 }, yaw: -0.4 },
    roads: { pose: {}, yaw: -0.7 },
    arms: { pose: { t1: Math.PI / 2, t2: 0, box: null }, yaw: -0.3 },
    humanoids: { pose: { waveS: 0, waveE: 0 }, yaw: -0.3 }
  };

  var time0 = now();

  function scanAt(t, box, speed, phase) {
    if (motion.matches) return null;
    return box[2] + (box[3] - box[2]) * (0.5 + 0.5 * Math.sin((t - time0) / 1000 * (speed || 1) + (phase || 0)));
  }

  /* ---------------------------------------------------------------- The path: one cloud, five machines */

  var path = null;
  (function () {
    var canvas = document.querySelector("[data-path-cloud]");
    var eraEls = Array.prototype.slice.call(document.querySelectorAll(".era[data-era]"));
    if (!canvas || !eraEls.length) return;
    var names = eraEls.map(function (el) { return el.getAttribute("data-era"); });
    var models = names.map(function (n) { return C.models[n](1); });
    function text(el, sel) { var n = el.querySelector(sel); return n ? n.textContent : ""; }
    path = {
      canvas: canvas, names: names, models: models, morph: new C.Morph(canvas, models),
      eras: eraEls.map(function (el) {
        return { el: el, t: 0, top: 0, name: text(el, ".era__name"), when: text(el, ".era__when"), summary: text(el, ".era__summary") };
      }),
      a: 0, b: -1, mix: 0, shown: -1, visible: false, sized: false,
      label: document.querySelector("[data-stage-text]"),
      nameEl: document.querySelector("[data-stage-name]"),
      whenEl: document.querySelector("[data-stage-when]"),
      summaryEl: document.querySelector("[data-stage-summary]")
    };
  })();

  // Where the reader is: how far through each era, and whether the cloud is between two machines.
  function readPath(vh) {
    var eras = path.eras, idx = 0;
    eras.forEach(function (e) {
      var r = e.el.getBoundingClientRect();
      e.top = r.top;
      e.t = clamp((0.5 * vh - r.top) / Math.max(1, r.height - 0.18 * vh), 0, 1);
    });
    for (var k = 1; k < eras.length; k++) if (eras[k].top < 0.68 * vh) idx = k;
    // The change runs while the next era's top edge crosses the middle third of the screen.
    var mix = idx > 0 ? smooth(0, 1, (0.68 * vh - eras[idx].top) / (0.36 * vh)) : 1;
    if (motion.matches) mix = mix < 0.5 ? 0 : 1;
    if (idx > 0 && mix < 1) {
      path.a = mix > 0 ? idx - 1 : idx - 1;
      path.b = mix > 0 ? idx : -1;
      path.mix = mix;
    } else {
      path.a = idx;
      path.b = -1;
      path.mix = 0;
    }
  }

  function showEra(k) {
    var e = path.eras[k], first = path.shown === -1;
    path.shown = k;
    function write() {
      if (path.nameEl) path.nameEl.textContent = e.name;
      if (path.whenEl) path.whenEl.textContent = e.when;
      if (path.summaryEl) path.summaryEl.textContent = e.summary;
      if (path.label) path.label.classList.remove("is-swapping");
    }
    if (first || motion.matches || !path.label) { write(); return; }
    path.label.classList.add("is-swapping");
    setTimeout(write, 150);
  }

  function sideOf(k, t) {
    var name = path.names[k], m = path.models[k];
    var spec = motion.matches ? REST[name] : ERA[name](path.eras[k].t, m.G, (t - time0) / 1000);
    return { k: k, mats: m.pose(spec.pose || {}), mark: spec.mark, yaw: spec.yaw, box: m.box };
  }

  function drawPath(t) {
    if (!path.sized) path.sized = path.morph.fit();
    if (!path.sized) return;
    var A = sideOf(path.a, t), B = path.b >= 0 ? sideOf(path.b, t) : null, mix = path.mix;
    var box = B ? A.box.map(function (v, i) { return lerp(v, B.box[i], mix); }) : A.box;
    var idle = motion.matches ? 0 : 0.05 * Math.sin((t - time0) / 1000 * 0.6);
    path.morph.draw({
      yaw: (B ? lerp(A.yaw, B.yaw, mix) : A.yaw) + idle, pitch: 0.14, box: box,
      size: path.morph.w < 200 ? 1.1 : 1.5, scan: scanAt(t, box, 1.1),
      thin: path.morph.w < 200 ? 4 : 1 // the small strip on phones needs far fewer points
    }, A, B, mix);
    var shown = B && mix >= 0.5 ? path.b : path.a;
    if (shown !== path.shown) showEra(shown);
  }

  /* ---------------------------------------------------------------- The line-up */

  var scenes = [];

  Array.prototype.forEach.call(document.querySelectorAll(".lineup [data-model]"), function (canvas, index) {
    var name = canvas.getAttribute("data-model");
    var model = C.models[name](0.6);
    var scene = { canvas: canvas, renderer: new C.Renderer(canvas, model), visible: false, sized: false, spin: -1e9 };
    scene.draw = function (t) {
      if (!scene.sized) scene.sized = scene.renderer.fit();
      if (!scene.sized) return;
      var s = REST[name], still = motion.matches, time = (t - time0) / 1000, extra = 0;
      if (!still) {
        var k = clamp((t - scene.spin) / 1200, 0, 1);
        extra = k < 1 ? TAU * (k * k * (3 - 2 * k)) : 0;
      }
      var box = [-1.05, 1.05, -0.02, 1.98];
      scene.renderer.draw({
        yaw: s.yaw + (still ? 0 : 0.3 * Math.sin(time * 0.5 + index * 0.5)) + extra,
        pitch: 0.12, box: box, size: 1.1, scan: scanAt(t, box, 0.9, index * 0.6)
      }, model.pose(s.pose));
    };
    var link = canvas.closest("a");
    if (link) {
      var play = function () {
        if (now() - scene.spin > 1200) scene.spin = now();
        run();
      };
      link.addEventListener("pointerenter", play);
      link.addEventListener("focus", play);
    }
    scenes.push(scene);
  });

  /* ---------------------------------------------------------------- Visibility and the loop */

  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (path && entry.target === path.canvas) {
          path.visible = entry.isIntersecting;
          if (path.visible) path.sized = false;
        }
        scenes.forEach(function (s) {
          if (s.canvas === entry.target) {
            s.visible = entry.isIntersecting;
            if (s.visible) s.sized = false;
          }
        });
      });
      run();
    }, { rootMargin: "120px 0px" });
    scenes.forEach(function (s) { io.observe(s.canvas); });
    if (path) io.observe(path.canvas);
  } else {
    scenes.forEach(function (s) { s.visible = true; });
    if (path) path.visible = true;
  }

  var stations = Array.prototype.slice.call(document.querySelectorAll(".station"));
  var amr = document.querySelector(".amr");
  var current = null;
  var raf = 0;

  function frame(t) {
    raf = 0;
    var vh = window.innerHeight;

    // Read layout first.
    var line = vh / 2;
    if (amr) {
      var ar = amr.getBoundingClientRect();
      line = ar.top + ar.height / 2;
    }
    if (path) readPath(vh);
    var next = null;
    for (var i = 0; i < stations.length; i++) {
      if (stations[i].getBoundingClientRect().top + 8 <= line) next = stations[i];
      else break;
    }

    // Then draw.
    var any = false;
    scenes.forEach(function (s) {
      if (!s.visible) return;
      s.draw(t);
      any = true;
    });
    if (path && path.visible) {
      drawPath(t);
      any = true;
    } else if (path && path.shown === -1) {
      showEra(path.a);
    }

    if (next !== current) {
      if (current) current.classList.remove("is-current");
      if (next) next.classList.add("is-current");
      current = next;
    }

    if (any && !motion.matches && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function run() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  window.addEventListener("scroll", run, { passive: true });
  window.addEventListener("resize", function () {
    scenes.forEach(function (s) { s.sized = false; });
    if (path) path.sized = false;
    run();
  });
  document.addEventListener("visibilitychange", run);
  if (motion.addEventListener) motion.addEventListener("change", run);
  run();
})();
