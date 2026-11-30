/*
  Hero: the humanoid drawn the way a lidar sees it, and it answers back.

    move    its head follows the pointer, its nearer hand reaches for it, and the points part around it
    drag    spins it, with momentum, and it settles back to face you
    click   sends a ping through the cloud from that point (a tap does the same on touch screens)
    view    Lidar, Depth or Parts: a new view is scanned in from the top
    tilt    on a phone, tilting it turns the robot
    dance   type "dance" and it does

  The robot is fitted into a box that includes its raised arm, placed in the right half of the
  content column on wide screens and centred under the name on narrow ones. Reduced motion gets
  one still frame; the loop pauses when the hero is off screen or the tab is hidden.
  Model and renderer live in cloud.js.
*/
(function () {
  "use strict";

  var canvas = document.querySelector("[data-cloud]");
  if (!canvas || !window.Cloud) return;
  var hero = canvas.parentElement;
  var inner = hero.querySelector(".hero__inner");
  var grab = hero.querySelector("[data-grab]");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var TAU = Math.PI * 2;

  var model = window.Cloud.models.humanoid(1);
  var renderer = new window.Cloud.Renderer(canvas, model);
  var BOX = [-0.42, 0.8, -0.02, 2.0]; // the body plus the raised right arm

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /* ---------------------------------------------------------------- Layout */

  var rect = [0, 0, 1, 1];

  function layout() {
    if (!renderer.fit()) return;
    var w = renderer.w, h = renderer.h;
    var hr = hero.getBoundingClientRect(), ir = inner.getBoundingClientRect();
    var left = ir.left - hr.left, right = ir.right - hr.left;
    if (w >= 900) {
      var x0 = left + (right - left) * 0.5;
      rect = [x0, h * 0.05, Math.min(w - x0, right - x0 + 40), h * 0.9];
    } else {
      rect = [w * 0.08, h * 0.12, w * 0.84, h * 0.5];
    }
    if (grab) {
      // The grab area covers the robot only, so the rest of the hero behaves like a normal page.
      var scale = Math.min(rect[2] / (BOX[1] - BOX[0]), rect[3] / (BOX[3] - BOX[2]));
      var gw = (BOX[1] - BOX[0]) * scale, gh = (BOX[3] - BOX[2]) * scale;
      grab.style.left = (rect[0] + rect[2] / 2 - gw / 2) + "px";
      grab.style.top = (rect[1] + rect[3] / 2 - gh / 2) + "px";
      grab.style.width = gw + "px";
      grab.style.height = gh + "px";
    }
  }

  /* ---------------------------------------------------------------- Reaching: two-link IK in the frontal plane */

  var A = model.arm;
  var L1 = Math.hypot(A.e[0] - A.s[0], A.e[1] - A.s[1]);
  var L2 = Math.hypot(A.h[0] - A.e[0], A.h[1] - A.e[1]);
  var A1 = Math.atan2(A.e[1] - A.s[1], A.e[0] - A.s[0]);
  var A2 = Math.atan2(A.h[1] - A.e[1], A.h[0] - A.e[0]);
  var REACH = (L1 + L2) * 0.95; // never quite straight

  function wrap(a, lo) {
    a = (a - lo) % TAU;
    if (a < 0) a += TAU;
    return a + lo;
  }

  // Shoulder and elbow turns that put the right hand at (tx, ty). The left arm mirrors x.
  function solve(tx, ty, prev) {
    var dx = tx - A.s[0], dy = ty - A.s[1], d = Math.hypot(dx, dy) || 1e-6;
    var ux = dx / d, uy = dy / d, dd = clamp(d, 0.14, REACH);
    var a = (L1 * L1 - L2 * L2 + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    var mx = A.s[0] + ux * a, my = A.s[1] + uy * a;
    var c1 = [mx - uy * h, my + ux * h], c2 = [mx + uy * h, my - ux * h], e;
    if (ty > A.s[1] + 0.05) e = c1[1] < c2[1] ? c1 : c2;       // reaching up: elbow down
    else if (ty < A.s[1] - 0.05) e = c1[0] > c2[0] ? c1 : c2;  // reaching down: elbow out
    else if (prev) e = Math.hypot(c1[0] - prev[0], c1[1] - prev[1]) < Math.hypot(c2[0] - prev[0], c2[1] - prev[1]) ? c1 : c2;
    else e = c1[1] < c2[1] ? c1 : c2;
    var hx = A.s[0] + ux * dd, hy = A.s[1] + uy * dd;
    var s = wrap(Math.atan2(e[1] - A.s[1], e[0] - A.s[0]) - A1, -Math.PI / 2);
    return { s: s, e: wrap(Math.atan2(hy - e[1], hx - e[0]) - A2 - s, -Math.PI), elbow: e, hand: [hx, hy], touching: d <= REACH };
  }

  /* ---------------------------------------------------------------- State */

  var yaw = -0.35, pitch = 0.04, headYaw = 0, headPitch = 0;
  var target = { yaw: -0.35, pitch: 0.04, headYaw: 0, headPitch: 0 };
  var spin = 0, spinV = 0, dragging = false, down = null;
  var pointer = { x: 0, y: 0, inside: false, fine: false };
  var arm = { side: 1, rs: 0, re: 0, ls: 0, le: 0, elbow: null, touching: false, lastHi: 0 };
  var field = { x: 0, y: 0, k: 0 };
  var pings = [];
  var wave = { start: -1e9, until: -1e9 };
  var mode = { cur: "lidar", next: null, t0: 0 };  // sensor view, and the one being scanned in
  var dance = { until: -1e9, start: 0, beat: -1 };
  var bob = 0;
  var start = performance.now();
  var LOOKS = window.Cloud.looks;

  function waveAt(now) {
    var t = (now - wave.start) / 1000, d = (wave.until - wave.start) / 1000;
    if (t < 0 || t > d) return { s: 0, e: 0, k: 0 };
    var up = Math.min(1, t / 0.45) * Math.min(1, (d - t) / 0.45);
    up = up * up * (3 - 2 * up);
    return { s: 2.05, e: 0.55 + 0.38 * Math.sin(t * 9), k: up };
  }

  function ping(x, y, strength) {
    if (motion.matches) return;
    pings.push({ x: x, y: y, t0: performance.now(), strength: strength });
    if (pings.length > 4) pings.shift();
    run();
  }

  /* ---------------------------------------------------------------- Frame */

  function draw(now) {
    var time = (now - start) / 1000, still = motion.matches;

    if (!still) {
      // Spin: momentum, then a spring back to the nearest full turn so it faces you again.
      if (!dragging) {
        spin += spinV;
        spinV *= 0.94;
        if (Math.abs(spinV) < 0.004) spin += (Math.round(spin / TAU) * TAU - spin) * 0.06;
      }
      yaw += (target.yaw + Math.sin(time * 0.35) * 0.28 - yaw) * 0.05;
      pitch += (target.pitch - pitch) * 0.05;
    }
    var facing = Math.max(0, Math.cos(spin)); // 1 when it faces you, 0 when it has its back turned
    if (!still) {
      headYaw += (target.headYaw * facing - headYaw) * 0.08;
      headPitch += (target.headPitch * facing - headPitch) * 0.08;
    }

    // The easter egg: a few bars of dancing.
    var dancing = !still && now < dance.until, beat = 0, sway = 0;
    if (dancing) {
      beat = (now - dance.start) / 1000 * 2.2;
      sway = 0.45 * Math.sin(beat * Math.PI);
      bob = -9 * Math.abs(Math.sin(beat * Math.PI));
      if (Math.floor(beat) !== dance.beat) {
        dance.beat = Math.floor(beat);
        if (dance.beat % 2 === 0) ping(rect[0] + rect[2] / 2, rect[1] + rect[3] * 0.45, 0.7);
      }
    } else {
      bob *= 0.8;
    }

    var view = {
      yaw: yaw + spin + sway, pitch: pitch, box: BOX, rect: [rect[0], rect[1] + bob, rect[2], rect[3]], dist: 3.4,
      size: renderer.w < 700 ? 1.3 : 1.6,
      scan: still ? null : 0.95 + 0.9 * Math.sin(time * 0.9),
      look: LOOKS[mode.cur], depthRange: 0.27
    };

    // A new sensor view is scanned in from the top: points above the scan line already use it.
    if (mode.next) {
      var q = (now - mode.t0) / 900;
      if (still || q >= 1) {
        mode.cur = mode.next;
        mode.next = null;
        view.look = LOOKS[mode.cur];
      } else {
        view.lookNext = LOOKS[mode.next];
        view.split = 2.06 - 2.2 * q;
        view.scan = view.split;
      }
    }

    // Reach for the pointer with the nearer hand.
    var goal = { rs: 0, re: 0, ls: 0, le: 0 }, reaching = false, touching = false, hand = null;
    if (!still && !dancing && pointer.inside && pointer.fine && !dragging && facing > 0.7) {
      var m = renderer.toModel(view, pointer.x, pointer.y, 0.05);
      if (m[0] > 0.07) arm.side = 1;
      else if (m[0] < -0.07) arm.side = -1;
      var tx = m[0] * arm.side; // mirror into right-arm space
      if (Math.hypot(tx - A.s[0], m[1] - A.s[1]) < REACH * 1.45) {
        var sol = solve(tx, m[1], arm.elbow);
        reaching = true;
        touching = sol.touching;
        arm.elbow = sol.elbow;
        hand = renderer.toScreen(view, sol.hand[0] * arm.side, sol.hand[1], 0.06);
        if (arm.side > 0) { goal.rs = sol.s; goal.re = sol.e; }
        else { goal.ls = -sol.s; goal.le = -sol.e; }
      }
    }
    if (!reaching) arm.elbow = null;
    arm.rs += (goal.rs - arm.rs) * 0.16;
    arm.re += (goal.re - arm.re) * 0.16;
    arm.ls += (goal.ls - arm.ls) * 0.16;
    arm.le += (goal.le - arm.le) * 0.16;

    // When the hand catches the pointer, a small ping: a high five.
    var caught = touching && hand && Math.hypot(hand[0] - pointer.x, hand[1] - pointer.y) < 26;
    if (caught && !arm.touching && now - arm.lastHi > 1100) {
      arm.lastHi = now;
      ping(pointer.x, pointer.y, 0.55);
    }
    arm.touching = !!caught;

    // The field that parts the points around the pointer.
    var want = !still && pointer.inside && pointer.fine && !dragging ? 1 : 0;
    field.k += (want - field.k) * 0.12;
    field.x += (pointer.x - field.x) * 0.35;
    field.y += (pointer.y - field.y) * 0.35;
    if (field.k > 0.02) {
      var r = clamp(rect[3] * 0.1, 44, 84);
      view.repel = { x: field.x, y: field.y, r: r, push: r * 0.4 * field.k, skip: reaching ? (arm.side > 0 ? 3 : 6) : -1 };
    }

    pings = pings.filter(function (p) { return now - p.t0 < 1300; });
    if (pings.length) {
      view.pings = pings.map(function (p) {
        var age = (now - p.t0) / 1000, fade = 1 - age / 1.3;
        return { x: p.x, y: p.y, radius: 30 + age * 640, width: 26 + age * 30, amp: p.strength * fade * fade, push: 24 };
      });
    }

    var w = waveAt(now);
    var pose = {
      headYaw: headYaw, headPitch: headPitch,
      waveS: arm.rs + (w.s - arm.rs) * w.k, waveE: arm.re + (w.e - arm.re) * w.k,
      leftS: arm.ls, leftE: arm.le
    };
    if (dancing) {
      // Arms pump up and down in turn.
      var up = Math.sin(beat * Math.PI * 2);
      pose.waveS = 1.5 + 0.7 * up;
      pose.waveE = 0.6 * Math.sin(beat * Math.PI * 4);
      pose.leftS = -(1.5 - 0.7 * up);
      pose.leftE = -0.6 * Math.sin(beat * Math.PI * 4 + 1);
      pose.headYaw = 0.3 * Math.sin(beat * Math.PI);
    }
    renderer.draw(view, model.pose(pose));
  }

  var raf = 0, visible = true;
  function frame(now) {
    raf = 0;
    draw(now);
    if (!motion.matches && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }
  function run() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function waveNow(seconds) {
    if (motion.matches) return;
    var now = performance.now();
    if (now < wave.until) return;
    wave.start = now;
    wave.until = now + seconds * 1000;
    run();
  }

  /* ---------------------------------------------------------------- Input */

  window.addEventListener("pointermove", function (e) {
    if (!visible) return;
    var r = hero.getBoundingClientRect();
    pointer.x = e.clientX - r.left;
    pointer.y = e.clientY - r.top;
    pointer.inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    pointer.fine = e.pointerType !== "touch";
    var px = e.clientX / window.innerWidth - 0.5, py = e.clientY / window.innerHeight - 0.5;
    target.yaw = -0.35 + px * 0.6;
    target.pitch = 0.04 + py * 0.12;
    target.headYaw = clamp(px * 1.1, -0.5, 0.5);
    target.headPitch = clamp(py * 0.5, -0.25, 0.25);
  }, { passive: true });

  function away() { pointer.inside = false; }
  document.documentElement.addEventListener("pointerleave", away);
  window.addEventListener("blur", away);

  if (grab) {
    grab.addEventListener("pointerdown", function (e) {
      if (motion.matches || (e.pointerType === "mouse" && e.button !== 0)) return;
      dragging = true;
      spinV = 0;
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: 0, lastX: e.clientX, lastT: performance.now() };
      try { grab.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      grab.classList.add("is-grabbing");
      run();
    });

    grab.addEventListener("pointermove", function (e) {
      if (!dragging || !down || e.pointerId !== down.id) return;
      var now = performance.now(), dx = e.clientX - down.lastX, turn = dx * 0.011;
      down.moved = Math.max(down.moved, Math.hypot(e.clientX - down.x, e.clientY - down.y));
      spin += turn;
      spinV = turn * 16.7 / Math.max(8, now - down.lastT); // carry the speed of the last move into the release
      down.lastX = e.clientX;
      down.lastT = now;
    });

    var release = function (e, cancelled) {
      if (!dragging) return;
      dragging = false;
      grab.classList.remove("is-grabbing");
      var now = performance.now();
      if (!cancelled && down && down.moved < 7 && now - down.t < 400) {
        var r = hero.getBoundingClientRect();
        spinV = 0;
        ping(e.clientX - r.left, e.clientY - r.top, 1);
      } else if (down && now - down.lastT > 120) {
        spinV = 0; // held still before letting go
      }
      if (!cancelled && e.pointerType === "touch") askTilt();
      down = null;
    };
    grab.addEventListener("pointerup", function (e) { release(e, false); });
    grab.addEventListener("pointercancel", function (e) { release(e, true); });
  }

  /* ---------------------------------------------------------------- Sensor views */

  var NOTES = { lidar: "coloured by height", depth: "coloured by distance", parts: "one colour per body part" };
  var viewBtns = Array.prototype.slice.call(document.querySelectorAll("[data-view]"));
  var viewNotes = Array.prototype.slice.call(document.querySelectorAll("[data-view-note]"));

  function setView(name) {
    if (!LOOKS[name] || name === (mode.next || mode.cur)) return;
    if (mode.next) mode.cur = mode.next;
    mode.next = name;
    mode.t0 = performance.now();
    viewBtns.forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === name)); });
    viewNotes.forEach(function (n) { n.textContent = NOTES[name]; });
    run();
  }

  viewBtns.forEach(function (b) {
    b.addEventListener("click", function () { setView(b.getAttribute("data-view")); });
  });

  /* ---------------------------------------------------------------- Tilt (phones) */

  var tilt = { asked: false, on: false };

  function onTilt(e) {
    if (e.gamma == null || dragging) return;
    tilt.on = true;
    var g = clamp(e.gamma / 40, -1, 1), b = clamp(((e.beta || 45) - 45) / 40, -1, 1);
    target.yaw = -0.35 + g * 0.7;
    target.pitch = 0.04 + b * 0.14;
    target.headYaw = g * 0.4;
  }

  // iOS only hands out motion data after a tap asks for it; other phones just send it.
  function askTilt() {
    if (tilt.asked || motion.matches || !window.DeviceOrientationEvent) return;
    tilt.asked = true;
    var D = window.DeviceOrientationEvent;
    if (typeof D.requestPermission === "function") {
      D.requestPermission().then(function (state) {
        if (state === "granted") window.addEventListener("deviceorientation", onTilt);
      }).catch(function () { /* declined: nothing to do */ });
    }
  }

  if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== "function" &&
      window.matchMedia("(hover: none)").matches) {
    window.addEventListener("deviceorientation", onTilt);
  }

  /* ---------------------------------------------------------------- Easter egg */

  function startDance() {
    if (motion.matches || performance.now() < dance.until) return;
    if (window.scrollY > hero.offsetHeight * 0.4) window.scrollTo({ top: 0, behavior: "smooth" });
    dance.start = performance.now();
    dance.until = dance.start + 6400;
    dance.beat = -1;
    run();
  }

  var typed = "", KONAMI = "ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,b,a", keys = [];
  document.addEventListener("keydown", function (e) {
    var t = e.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    keys.push(e.key);
    if (keys.length > 10) keys.shift();
    if (e.key.length === 1) typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === "dance" || keys.join(",") === KONAMI) {
      typed = "";
      keys = [];
      startDance();
    }
  });

  /* ---------------------------------------------------------------- For the fly-through (flight.js) */

  window.HeroCloud = {
    canvas: canvas,
    model: model,
    // Where every point is on the canvas right now, and the colour it was drawn with.
    snapshot: function () {
      var n = model.N, looks = renderer.looks, bk = renderer.BK, styles = [];
      var per = looks[0].styles.length;
      for (var i = 0; i < n; i++) styles.push(bk[i] === 255 ? null : (bk[i] < per ? looks[0] : looks[1]).styles[bk[i] % per]);
      return { n: n, x: new Float32Array(renderer.SX), y: new Float32Array(renderer.SY), styles: styles, group: model.G };
    },
    hide: function (flag) {
      canvas.style.opacity = flag ? "0" : "";
      if (grab) grab.style.pointerEvents = flag ? "none" : "";
    },
    dance: startDance
  };

  var askLink = document.querySelector("[data-wave]");
  if (askLink) {
    askLink.addEventListener("pointerenter", function () { waveNow(2.4); });
    askLink.addEventListener("focus", function () { waveNow(2.4); });
  }

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) run();
    }).observe(hero);
  }
  document.addEventListener("visibilitychange", run);
  window.addEventListener("resize", function () { layout(); run(); });
  if (motion.addEventListener) motion.addEventListener("change", run);

  layout();
  run();
  setTimeout(function () { waveNow(2.8); }, 700);
  // For the curious.
  if (window.console && console.log) {
    console.log("%cHi. You opened the console.%c\nType \"dance\" on the page. And if you build robots, write to me: vikramverma1997@gmail.com",
      "font: 700 14px sans-serif; color: #4FD1F2", "font: 12px sans-serif; color: inherit");
  }
})();
