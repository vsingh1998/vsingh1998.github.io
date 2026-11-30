/*
  Point-cloud robots, shared by the hero, the path, the line-up and the robot panel.

  Every robot is sampled as scan rings over simple solids (superellipse shells, capsules,
  cylinders), the way a lidar sweep would see it. Points belong to groups; a model's
  pose(state) returns one affine matrix per group, so joints compose like a kinematic chain.
  The renderer turns the model to a view (yaw, pitch), fits a box of model space into a
  rectangle on the canvas, shades by depth, colours magenta at the floor to cyan at the top,
  and lights up points near a moving scan plane.
*/
(function () {
  "use strict";

  /* ---------------------------------------------------------------- Affine maths
     Matrices are [a b c d, e f g h, i j k l]: x' = ax + by + cz + d, and so on. */

  function ident() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; }

  // A after B.
  function mul(A, B) {
    return [
      A[0] * B[0] + A[1] * B[4] + A[2] * B[8], A[0] * B[1] + A[1] * B[5] + A[2] * B[9], A[0] * B[2] + A[1] * B[6] + A[2] * B[10], A[0] * B[3] + A[1] * B[7] + A[2] * B[11] + A[3],
      A[4] * B[0] + A[5] * B[4] + A[6] * B[8], A[4] * B[1] + A[5] * B[5] + A[6] * B[9], A[4] * B[2] + A[5] * B[6] + A[6] * B[10], A[4] * B[3] + A[5] * B[7] + A[6] * B[11] + A[7],
      A[8] * B[0] + A[9] * B[4] + A[10] * B[8], A[8] * B[1] + A[9] * B[5] + A[10] * B[9], A[8] * B[2] + A[9] * B[6] + A[10] * B[10], A[8] * B[3] + A[9] * B[7] + A[10] * B[11] + A[11]
    ];
  }

  // Right-handed rotation by a radians about an axis through point p.
  function rot(axis, a, p) {
    var c = Math.cos(a), s = Math.sin(a), R;
    if (axis === "x") R = [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0];
    else if (axis === "y") R = [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0];
    else R = [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0];
    if (p) {
      R[3] = p[0] - (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]);
      R[7] = p[1] - (R[4] * p[0] + R[5] * p[1] + R[6] * p[2]);
      R[11] = p[2] - (R[8] * p[0] + R[9] * p[1] + R[10] * p[2]);
    }
    return R;
  }

  function move(x, y, z) { return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]; }

  /* ---------------------------------------------------------------- Sampling */

  function prng(seed) {
    return function () {
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function Builder(seed, spacing) {
    this.X = []; this.Y = []; this.Z = []; this.G = [];
    this.rand = prng(seed);
    this.sp = spacing;
  }

  var B = Builder.prototype;

  B.add = function (x, y, z, g) {
    this.X.push(x); this.Y.push(y); this.Z.push(z); this.G.push(g || 0);
  };

  // One closed superellipse loop in a plane: "xz" (horizontal), "xy" (facing z) or "yz" (facing x).
  B.loop = function (plane, cx, cy, cz, ru, rv, n, g, sparse) {
    var per = 6.283 * Math.sqrt((ru * ru + rv * rv) / 2);
    var m = Math.max(8, Math.round(per / (this.sp * (sparse || 1))));
    var off = this.rand() * 6.283;
    for (var j = 0; j < m; j++) {
      var a = off + j / m * 6.283, ca = Math.cos(a), sa = Math.sin(a);
      var u = (ca < 0 ? -1 : 1) * Math.pow(Math.abs(ca), 2 / n) * ru;
      var v = (sa < 0 ? -1 : 1) * Math.pow(Math.abs(sa), 2 / n) * rv;
      if (plane === "xy") this.add(cx + u, cy + v, cz, g);
      else if (plane === "yz") this.add(cx, cy + u, cz + v, g);
      else this.add(cx + u, cy, cz + v, g);
    }
  };

  // Ellipsoid (or boxier superellipsoid) as horizontal rings.
  B.blob = function (cx, cy, cz, rx, ry, rz, n, g) {
    var rings = Math.max(4, Math.round(2 * ry / (this.sp * 1.1)));
    for (var i = 1; i < rings; i++) {
      var v = -1 + 2 * i / rings, k = Math.sqrt(1 - v * v);
      this.loop("xz", cx, cy + ry * v, cz, rx * k, rz * k, n, g);
    }
  };

  // Capsule from a to b, as rings perpendicular to its axis.
  B.limb = function (a, b, r0, r1, g) {
    var dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    var len = Math.hypot(dx, dy, dz);
    var ux = dx / len, uy = dy / len, uz = dz / len;
    var px = Math.abs(uy) < 0.9 ? 0 : 1, py = Math.abs(uy) < 0.9 ? 1 : 0;
    var v1x = uy * 0 - uz * py, v1y = uz * px - ux * 0, v1z = ux * py - uy * px;
    var l1 = Math.hypot(v1x, v1y, v1z);
    v1x /= l1; v1y /= l1; v1z /= l1;
    var v2x = uy * v1z - uz * v1y, v2y = uz * v1x - ux * v1z, v2z = ux * v1y - uy * v1x;
    var rings = Math.max(3, Math.round(len / (this.sp * 1.1)));
    for (var i = 0; i <= rings; i++) {
      var t = i / rings, edge = Math.min(t, 1 - t) * rings;
      var r = (r0 + (r1 - r0) * t) * (edge < 1.5 ? 0.55 + 0.3 * edge : 1);
      var m = Math.max(8, Math.round(6.283 * r / this.sp));
      var off = this.rand() * 6.283;
      for (var j = 0; j < m; j++) {
        var an = off + j / m * 6.283, c = Math.cos(an) * r, s = Math.sin(an) * r;
        this.add(a[0] + dx * t + v1x * c + v2x * s, a[1] + dy * t + v1y * c + v2y * s, a[2] + dz * t + v1z * c + v2z * s, g);
      }
    }
  };

  // Shell lofted along y through a profile of [y, rx, rz] rows; caps fill the ends.
  B.shell = function (cx, cz, profile, n, g, caps) {
    var y0 = profile[0][0], y1 = profile[profile.length - 1][0];
    var steps = Math.max(2, Math.round((y1 - y0) / (this.sp * 1.1)));
    for (var s = 0; s <= steps; s++) {
      var y = y0 + (y1 - y0) * s / steps, i = 1;
      while (i < profile.length - 1 && profile[i][0] < y) i++;
      var a = profile[i - 1], b = profile[i], t = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0] || 1)));
      this.loop("xz", cx, y, cz, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, n, g);
    }
    if (caps) {
      var first = profile[0], last = profile[profile.length - 1];
      [0.3, 0.6].forEach(function (f) {
        this.loop("xz", cx, first[0], cz, first[1] * f, first[2] * f, n, g);
        this.loop("xz", cx, last[0], cz, last[1] * f, last[2] * f, n, g);
      }, this);
    }
  };

  B.box = function (cx, cy, cz, sx, sy, sz, g) {
    this.shell(cx, cz, [[cy - sy / 2, sx / 2, sz / 2], [cy + sy / 2, sx / 2, sz / 2]], 8, g, true);
  };

  // Cylinder along an axis; c holds the two other coordinates of its centre line.
  B.cyl = function (axis, c, from, to, r, g, caps) {
    var steps = Math.max(1, Math.round(Math.abs(to - from) / (this.sp * 1.1)));
    for (var i = 0; i <= steps; i++) {
      var t = from + (to - from) * i / steps;
      if (axis === "x") this.loop("yz", t, c[0], c[1], r, r, 2, g);
      else if (axis === "y") this.loop("xz", c[0], t, c[1], r, r, 2, g);
      else this.loop("xy", c[0], c[1], t, r, r, 2, g);
    }
    if (caps) {
      [0.35, 0.7].forEach(function (f) {
        [from, to].forEach(function (end) {
          if (axis === "x") this.loop("yz", end, c[0], c[1], r * f, r * f, 2, g);
          else if (axis === "y") this.loop("xz", c[0], end, c[1], r * f, r * f, 2, g);
          else this.loop("xy", c[0], c[1], end, r * f, r * f, 2, g);
        }, this);
      }, this);
    }
  };

  // Points along a polyline.
  B.line = function (pts, g, spacing) {
    var sp = spacing || this.sp * 0.6;
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      var len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      var n = Math.max(1, Math.round(len / sp));
      for (var k = 0; k < n; k++) {
        var t = k / n;
        this.add(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, g);
      }
    }
  };

  B.rings = function (radii, g) {
    radii.forEach(function (r) { this.loop("xz", 0, 0, 0, r, r * 0.9, 2, g, 2.2); }, this);
  };

  B.done = function () {
    var N = this.X.length;
    var m = { N: N, X: new Float32Array(this.X), Y: new Float32Array(this.Y), Z: new Float32Array(this.Z), G: new Uint8Array(this.G) };
    var minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < N; i++) {
      if (m.Y[i] < minY) minY = m.Y[i];
      if (m.Y[i] > maxY) maxY = m.Y[i];
    }
    m.color = new Uint8Array(N);
    for (var j = 0; j < N; j++) m.color[j] = Math.round((m.Y[j] - minY) / (maxY - minY || 1) * (COLORS - 1));
    return m;
  };

  /* ---------------------------------------------------------------- Rendering */

  var WHITE = [240, 248, 255];
  var COLORS = 7, DEPTHS = 6, BUCKETS = COLORS * DEPTHS * 2;

  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

  // A look is a way of colouring the cloud: COLORS colours, and what picks the colour for a point.
  function look(colors, by) {
    var styles = [];
    colors.forEach(function (c) {
      var base = typeof c === "string" ? hex(c) : c;
      var hot = base.map(function (v, k) { return Math.round(v + (WHITE[k] - v) * 0.7); });
      for (var di = 0; di < DEPTHS; di++) {
        var alpha = 0.2 + 0.8 * di / (DEPTHS - 1);
        styles.push("rgba(" + base.join(",") + "," + (alpha * 0.85).toFixed(3) + ")");
        styles.push("rgba(" + hot.join(",") + "," + Math.min(1, alpha + 0.25).toFixed(3) + ")");
      }
    });
    return { styles: styles, by: by };
  }

  function ramp(a, b) {
    var out = [];
    for (var i = 0; i < COLORS; i++) {
      out.push(a.map(function (v, k) { return Math.round(v + (b[k] - v) * i / (COLORS - 1)); }));
    }
    return out;
  }

  var LOOKS = {
    // Lidar: by height, magenta at the floor to cyan at the top.
    lidar: look(ramp([224, 91, 200], [79, 209, 242]), "height"),
    // Depth: by distance, deep blue far away to yellow up close.
    depth: look(["#3E4A9E", "#34679F", "#27869C", "#1FA187", "#56C267", "#B4DE3C", "#FDE725"], "depth"),
    // Parts: one colour per class, the way a segmentation mask is drawn.
    parts: look(["#4FD1F2", "#E05BC8", "#F2C94C", "#7AD151", "#9B8CFF", "#FF8FA3", "#5C6B7D"], "part")
  };

  function Renderer(canvas, model) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.model = model;
    var N = model.N;
    this.SX = new Float32Array(N);
    this.SY = new Float32Array(N);
    this.BK = new Uint8Array(N);
    this.order = new Uint16Array(N);
    this.counts = new Int32Array(BUCKETS * 2);
    this.starts = new Int32Array(BUCKETS * 2);
    this.looks = [LOOKS.lidar, null];
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
  }

  Renderer.prototype.fit = function () {
    var r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.round(r.width);
    this.h = Math.round(r.height);
    if (this.w < 2 || this.h < 2) return false;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    return true;
  };

  // Draw the buckets: points of one colour go down together.
  function paint(r, looks, total, size) {
    var ctx = r.ctx, counts = r.counts, starts = r.starts, order = r.order, SX = r.SX, SY = r.SY;
    ctx.setTransform(r.dpr, 0, 0, r.dpr, 0, 0);
    ctx.clearRect(0, 0, r.w, r.h);
    ctx.globalCompositeOperation = "lighter";
    for (var b = 0; b < total; b++) {
      var n = counts[b];
      if (!n) continue;
      ctx.fillStyle = (b < BUCKETS ? looks[0] : looks[1]).styles[b % BUCKETS];
      var sz = b % 2 ? size * 1.6 : size, half = sz / 2, from = starts[b];
      for (var k = 0; k < n; k++) {
        var q = order[from + k];
        ctx.fillRect(SX[q] - half, SY[q] - half, sz, sz);
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  function sort(r, N, total) {
    var counts = r.counts, starts = r.starts, order = r.order, BK = r.BK, acc = 0;
    for (var b = 0; b < total; b++) { starts[b] = acc; acc += counts[b]; counts[b] = 0; }
    for (var j = 0; j < N; j++) {
      var bk = BK[j];
      if (bk !== 255) order[starts[bk] + counts[bk]++] = j;
    }
  }

  /*
    view: {
      yaw, pitch,               turn of the model and tilt of the camera (radians)
      box: [x0, x1, y0, y1],    region of model space that must fit
      rect: [x, y, w, h],       where it goes on the canvas (CSS pixels); defaults to the canvas
      size,                     point size in CSS pixels
      scan,                     model-space height of the scan plane, or null
      mark(i, x, y, z),         optional: 0 hide, 1 normal, 2 lit
      look, lookNext, split,    how to colour it; points above the height `split` use lookNext
      depthRange,               half-depth that the depth look spreads its colours over
      repel, pings              screen-space force field and expanding rings (see hero.js)
    }
    mats: one matrix per group from model.pose(), or null for the rest pose
  */
  Renderer.prototype.draw = function (view, mats) {
    var m = this.model, N = m.N, X = m.X, Y = m.Y, Z = m.Z, G = m.G, C = m.color, P = m.part;
    var SX = this.SX, SY = this.SY, BK = this.BK, counts = this.counts;
    var w = this.w, h = this.h;
    if (w < 2 || h < 2) return;
    var box = view.box, rect = view.rect || [0, 0, w, h];
    var xm = (box[0] + box[1]) / 2, ym = (box[2] + box[3]) / 2;
    var scale = Math.min(rect[2] / (box[1] - box[0]), rect[3] / (box[3] - box[2]));
    var dist = view.dist || 4.2, f = scale * dist;
    var rcx = rect[0] + rect[2] / 2, rcy = rect[1] + rect[3] / 2;
    var cyw = Math.cos(view.yaw || 0), syw = Math.sin(view.yaw || 0);
    var cp = Math.cos(view.pitch || 0), sp = Math.sin(view.pitch || 0);
    var depthR = Math.max(0.3, (box[1] - box[0]) / 2), dr = view.depthRange || depthR;
    var scan = view.scan, mark = view.mark;
    var repel = view.repel, pings = view.pings, repelR2 = repel ? repel.r * repel.r : 0;
    var lookA = view.look || LOOKS.lidar, lookB = view.lookNext || null, split = view.split;
    var ident12 = IDENT;
    this.looks[0] = lookA;
    this.looks[1] = lookB || lookA;

    counts.fill(0);
    for (var i = 0; i < N; i++) {
      var M = mats ? mats[G[i]] || ident12 : ident12;
      var x0 = X[i], y0 = Y[i], z0 = Z[i];
      var x = M[0] * x0 + M[1] * y0 + M[2] * z0 + M[3];
      var y = M[4] * x0 + M[5] * y0 + M[6] * z0 + M[7];
      var z = M[8] * x0 + M[9] * y0 + M[10] * z0 + M[11];
      var lit = 0;
      if (mark) {
        var mk = mark(i, x, y, z);
        if (!mk) { BK[i] = 255; continue; }
        if (mk === 2) lit = 1;
      }
      if (scan != null && Math.abs(y - scan) < 0.02) lit = 1;
      var rx = (x - xm) * cyw + z * syw;
      var rz = -(x - xm) * syw + z * cyw;
      var ry = y - ym;
      var ty = ry * cp - rz * sp;
      var tz = ry * sp + rz * cp;
      var s = f / (dist - tz);
      var sx = rcx + rx * s, sy = rcy - ty * s;
      if (repel && G[i] !== repel.skip) {
        // Points part around the pointer.
        var ex = sx - repel.x, ey = sy - repel.y, e2 = ex * ex + ey * ey;
        if (e2 < repelR2) {
          var ed = Math.sqrt(e2) + 0.01, push = 1 - ed / repel.r;
          push = push * push * repel.push;
          sx += ex / ed * push;
          sy += ey / ed * push;
        }
      }
      if (pings) {
        // A ping is a ring that expands from a point, pushing and lighting what it passes.
        for (var pi = 0; pi < pings.length; pi++) {
          var pg = pings[pi], px = sx - pg.x, py = sy - pg.y;
          var pd = Math.sqrt(px * px + py * py) + 0.01, band = (pd - pg.radius) / pg.width;
          if (band > -2 && band < 2) {
            var amp = Math.exp(-band * band) * pg.amp;
            sx += px / pd * amp * pg.push;
            sy += py / pd * amp * pg.push;
            if (amp > 0.3) lit = 1;
          }
        }
      }
      SX[i] = sx;
      SY[i] = sy;
      var d = Math.round((tz + depthR) / (2 * depthR) * (DEPTHS - 1));
      d = d < 0 ? 0 : d > DEPTHS - 1 ? DEPTHS - 1 : d;
      var next = lookB && y > split;
      var by = next ? lookB.by : lookA.by;
      var ci = by === "height" ? C[i] : by === "depth" ? Math.round(clamp01((tz + dr) / (2 * dr)) * (COLORS - 1)) : (P ? P[i] : 0);
      var b = (ci * DEPTHS + d) * 2 + lit + (next ? BUCKETS : 0);
      BK[i] = b;
      counts[b]++;
    }
    sort(this, N, BUCKETS * 2);
    paint(this, this.looks, BUCKETS * 2, view.size || 1.6);
  };

  var IDENT = ident();

  // The projection of a view, for mapping between the canvas and model space.
  Renderer.prototype.lens = function (view) {
    var box = view.box, rect = view.rect || [0, 0, this.w, this.h];
    var scale = Math.min(rect[2] / (box[1] - box[0]), rect[3] / (box[3] - box[2]));
    var dist = view.dist || 4.2;
    return {
      xm: (box[0] + box[1]) / 2, ym: (box[2] + box[3]) / 2, scale: scale, f: scale * dist, dist: dist,
      cx: rect[0] + rect[2] / 2, cy: rect[1] + rect[3] / 2,
      cyw: Math.cos(view.yaw || 0), syw: Math.sin(view.yaw || 0),
      cp: Math.cos(view.pitch || 0), sp: Math.sin(view.pitch || 0)
    };
  };

  // Model point to canvas pixels.
  Renderer.prototype.toScreen = function (view, x, y, z) {
    var L = this.lens(view);
    var rx = (x - L.xm) * L.cyw + z * L.syw, rz = -(x - L.xm) * L.syw + z * L.cyw, ry = y - L.ym;
    var ty = ry * L.cp - rz * L.sp, tz = ry * L.sp + rz * L.cp, s = L.f / (L.dist - tz);
    return [L.cx + rx * s, L.cy - ty * s];
  };

  // Canvas pixels to the model point on the plane z = z0 (the plane the robot's arms move in).
  Renderer.prototype.toModel = function (view, sx, sy, z0) {
    var L = this.lens(view), s = L.f / L.dist, x = 0, y = 0;
    var c = Math.abs(L.cyw) < 0.2 ? (L.cyw < 0 ? -0.2 : 0.2) : L.cyw;
    for (var i = 0; i < 3; i++) {
      x = ((sx - L.cx) / s - z0 * L.syw) / c;
      var rz = -x * L.syw + z0 * L.cyw;
      y = ((L.cy - sy) / s + rz * L.sp) / L.cp;
      s = L.f / (L.dist - (y * L.sp + rz * L.cp));
    }
    return [x + L.xm, y + L.ym];
  };

  /* ---------------------------------------------------------------- Morphing
     One set of particles that can be any of several models and blends between two of them.
     Particles are matched by height rank, so the base of one machine becomes the base of the
     next, and the change sweeps upward like a scan rebuilding it. */

  function Morph(canvas, models) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.models = models;
    var N = 0;
    models.forEach(function (m) { if (m.N > N) N = m.N; });
    this.N = N;
    this.maps = models.map(function (m) {
      var order = [];
      for (var i = 0; i < m.N; i++) order.push(i);
      order.sort(function (a, b) { return m.Y[a] - m.Y[b] || a - b; });
      var map = new Uint16Array(N), dup = new Uint8Array(N), last = -1;
      for (var p = 0; p < N; p++) {
        var k = Math.min(m.N - 1, Math.floor(p * m.N / N));
        map[p] = order[k];
        dup[p] = k === last ? 1 : 0; // a second particle on the same point: only shown in flight
        last = k;
      }
      return { map: map, dup: dup };
    });
    var rand = prng(4242);
    this.delay = new Float32Array(N);
    this.wx = new Float32Array(N);
    this.wy = new Float32Array(N);
    this.wz = new Float32Array(N);
    for (var q = 0; q < N; q++) {
      var a = rand() * 6.283, r = 0.08 + rand() * 0.2;
      this.delay[q] = q / N * 0.45;
      this.wx[q] = Math.cos(a) * r;
      this.wz[q] = Math.sin(a) * r;
      this.wy[q] = 0.04 + rand() * 0.16;
    }
    this.SX = new Float32Array(N);
    this.SY = new Float32Array(N);
    this.BK = new Uint8Array(N);
    this.order = new Uint16Array(N);
    this.counts = new Int32Array(BUCKETS * 2);
    this.starts = new Int32Array(BUCKETS * 2);
    this.looks = [LOOKS.lidar, LOOKS.lidar];
    this.w = 0;
    this.h = 0;
    this.dpr = 1;
  }

  Morph.prototype.fit = Renderer.prototype.fit;

  // a, b: { k: index into models, mats, mark }. mix runs 0 (all a) to 1 (all b); b may be null.
  Morph.prototype.draw = function (view, a, b, mix) {
    var N = this.N, SX = this.SX, SY = this.SY, BK = this.BK, counts = this.counts;
    var w = this.w, h = this.h;
    if (w < 2 || h < 2) return;
    var mA = this.models[a.k], mapA = this.maps[a.k].map, dupA = this.maps[a.k].dup;
    var mB = b ? this.models[b.k] : null, mapB = b ? this.maps[b.k].map : null, dupB = b ? this.maps[b.k].dup : null;
    var box = view.box, rect = view.rect || [0, 0, w, h];
    var xm = (box[0] + box[1]) / 2, ym = (box[2] + box[3]) / 2;
    var scale = Math.min(rect[2] / (box[1] - box[0]), rect[3] / (box[3] - box[2]));
    var dist = view.dist || 4.2, f = scale * dist;
    var rcx = rect[0] + rect[2] / 2, rcy = rect[1] + rect[3] / 2;
    var cyw = Math.cos(view.yaw || 0), syw = Math.sin(view.yaw || 0);
    var cp = Math.cos(view.pitch || 0), sp = Math.sin(view.pitch || 0);
    var depthR = Math.max(0.3, (box[1] - box[0]) / 2);
    var scan = view.scan, delay = this.delay, wx = this.wx, wy = this.wy, wz = this.wz;
    var I = IDENT, limit = b ? N : mA.N, thin = view.thin || 1;

    counts.fill(0);
    for (var p = 0; p < N; p++) {
      if (p >= limit || p % thin) { BK[p] = 255; continue; }
      var e = 0;
      if (b) {
        e = clamp01((mix - delay[p]) / 0.55);
        e = e * e * (3 - 2 * e);
        if ((dupA[p] && e < 0.12) || (dupB[p] && e > 0.88)) { BK[p] = 255; continue; }
      }
      var ia = b ? mapA[p] : p;
      var M = a.mats[mA.G[ia]] || I, x0 = mA.X[ia], y0 = mA.Y[ia], z0 = mA.Z[ia];
      var x = M[0] * x0 + M[1] * y0 + M[2] * z0 + M[3];
      var y = M[4] * x0 + M[5] * y0 + M[6] * z0 + M[7];
      var z = M[8] * x0 + M[9] * y0 + M[10] * z0 + M[11];
      var mk = a.mark ? a.mark(ia, x, y, z) : 1, ci = mA.color[ia];
      if (b) {
        var ib = mapB[p];
        M = b.mats[mB.G[ib]] || I;
        x0 = mB.X[ib]; y0 = mB.Y[ib]; z0 = mB.Z[ib];
        var xb = M[0] * x0 + M[1] * y0 + M[2] * z0 + M[3];
        var yb = M[4] * x0 + M[5] * y0 + M[6] * z0 + M[7];
        var zb = M[8] * x0 + M[9] * y0 + M[10] * z0 + M[11];
        if (e >= 0.5) {
          mk = b.mark ? b.mark(ib, xb, yb, zb) : 1;
          ci = mB.color[ib];
        }
        var fly = Math.sin(Math.PI * e); // out and back: the swirl in the middle of the change
        x += (xb - x) * e + wx[p] * fly;
        y += (yb - y) * e + wy[p] * fly;
        z += (zb - z) * e + wz[p] * fly;
      }
      if (!mk) { BK[p] = 255; continue; }
      var lit = mk === 2 || (scan != null && Math.abs(y - scan) < 0.02) || (e > 0.02 && e < 0.98 && p % 9 === 0) ? 1 : 0;
      var rx = (x - xm) * cyw + z * syw;
      var rz = -(x - xm) * syw + z * cyw;
      var ry = y - ym;
      var ty = ry * cp - rz * sp;
      var tz = ry * sp + rz * cp;
      var s = f / (dist - tz);
      SX[p] = rcx + rx * s;
      SY[p] = rcy - ty * s;
      var d = Math.round((tz + depthR) / (2 * depthR) * (DEPTHS - 1));
      d = d < 0 ? 0 : d > DEPTHS - 1 ? DEPTHS - 1 : d;
      var bk = (ci * DEPTHS + d) * 2 + lit;
      BK[p] = bk;
      counts[bk]++;
    }
    sort(this, N, BUCKETS);
    paint(this, this.looks, BUCKETS, view.size || 1.6);
  };

  /* ---------------------------------------------------------------- Models */

  // Humanoid. Groups: 0 body, 1 head, 2/3 right upper arm / forearm, 4 floor,
  // 5/6 left upper arm / forearm, 7/8 left thigh / shin, 9/10 right thigh / shin.
  function humanoid(density) {
    var b = new Builder(1998, 0.018 / (density || 1));
    b.blob(0, 1.625, 0, 0.1, 0.118, 0.11, 2.6, 1);
    for (var vi = 0; vi < 7; vi++) {
      for (var vj = 0; vj < 26; vj++) {
        var va = -1.05 + vj / 25 * 2.1;
        if (b.rand() < density + 0.1) b.add(Math.sin(va) * 0.106, 1.6 + vi * 0.011, Math.cos(va) * 0.116, 1);
      }
    }
    b.limb([0, 1.47, 0], [0, 1.53, 0], 0.042, 0.042, 0);
    b.shell(0, 0, [[0.98, 0.15, 0.1], [1.06, 0.155, 0.105], [1.14, 0.172, 0.115], [1.22, 0.198, 0.125],
      [1.3, 0.212, 0.13], [1.38, 0.216, 0.128], [1.43, 0.205, 0.12], [1.465, 0.165, 0.098], [1.48, 0.1, 0.065]], 3.6, 0);
    for (var c = 0; c < 40 * density; c++) b.add(0.07 + (b.rand() - 0.5) * 0.04, 1.3 + (b.rand() - 0.5) * 0.07, 0.134, 0);
    b.blob(0, 0.92, 0, 0.15, 0.075, 0.102, 3.5, 0);
    b.blob(-0.252, 1.4, 0, 0.066, 0.066, 0.066, 2, 0);
    b.blob(0.252, 1.4, 0, 0.066, 0.066, 0.066, 2, 2);
    [[-1, 5, 6], [1, 2, 3]].forEach(function (side) {
      var s = side[0];
      b.limb([0.265 * s, 1.37, 0], [0.285 * s, 1.12, 0.02], 0.05, 0.045, side[1]);
      b.blob(0.285 * s, 1.12, 0.02, 0.05, 0.05, 0.05, 2, side[2]);
      b.limb([0.285 * s, 1.12, 0.02], [0.295 * s, 0.88, 0.05], 0.044, 0.038, side[2]);
      b.blob(0.3 * s, 0.83, 0.06, 0.036, 0.056, 0.03, 2, side[2]);
    });
    [[-1, 7, 8], [1, 9, 10]].forEach(function (side) {
      var s = side[0];
      b.blob(0.09 * s, 0.86, 0, 0.06, 0.05, 0.06, 2, side[1]);
      b.limb([0.09 * s, 0.85, 0], [0.095 * s, 0.48, 0.015], 0.072, 0.06, side[1]);
      b.blob(0.095 * s, 0.47, 0.02, 0.06, 0.052, 0.06, 2, side[2]);
      b.limb([0.095 * s, 0.46, 0.015], [0.095 * s, 0.09, 0], 0.058, 0.046, side[2]);
      b.blob(0.095 * s, 0.04, 0.045, 0.05, 0.035, 0.105, 2.6, side[2]);
    });
    b.rings([0.38, 0.58, 0.8], 4);
    var m = b.done();
    var NECK = [0, 1.5, 0], RS = [0.252, 1.4, 0], RE = [0.285, 1.12, 0.02], LS = [-0.252, 1.4, 0], LE = [-0.285, 1.12, 0.02];
    var LH = [-0.09, 0.86, 0], LK = [-0.095, 0.47, 0.02], RH = [0.09, 0.86, 0], RK = [0.095, 0.47, 0.02];
    // state: headYaw, headPitch, waveS, waveE (right shoulder and elbow, about z), leftS, leftE (same for
    // the left arm), walk (phase), amp (stride 0..1)
    m.pose = function (s) {
      var amp = s.amp || 0, ph = s.walk || 0;
      var hipL = -0.42 * amp * Math.sin(ph), hipR = 0.42 * amp * Math.sin(ph);
      var kneeL = amp * (0.07 + 0.63 * Math.pow(Math.max(0, Math.cos(ph)), 1.5));
      var kneeR = amp * (0.07 + 0.63 * Math.pow(Math.max(0, Math.cos(ph + Math.PI)), 1.5));
      var swing = 0.32 * amp * Math.sin(ph), bend = 0.12 + 0.2 * amp;
      var mats = [];
      mats[0] = ident();
      mats[1] = mul(rot("x", -(s.headPitch || 0), NECK), rot("y", s.headYaw || 0, NECK));
      mats[2] = mul(rot("z", s.waveS || 0, RS), rot("x", -swing, RS));
      mats[3] = mul(mats[2], mul(rot("z", s.waveE || 0, RE), rot("x", -bend, RE)));
      mats[4] = ident();
      mats[5] = mul(rot("z", s.leftS || 0, LS), rot("x", swing, LS));
      mats[6] = mul(mats[5], mul(rot("z", s.leftE || 0, LE), rot("x", -bend, LE)));
      mats[7] = rot("x", hipL, LH);
      mats[8] = mul(mats[7], rot("x", kneeL, LK));
      mats[9] = rot("x", hipR, RH);
      mats[10] = mul(mats[9], rot("x", kneeR, RK));
      return mats;
    };
    // Right arm in the frontal plane: shoulder, elbow and hand at rest. The left arm is its mirror.
    m.arm = { s: [0.252, 1.4], e: [0.285, 1.12], h: [0.3, 0.83] };
    // Part class per point for the segmentation look: head, torso, upper arms, forearms, thighs, shins, floor.
    var CLASS = [1, 0, 2, 3, 6, 2, 3, 4, 5, 4, 5];
    m.part = new Uint8Array(m.N);
    for (var pi = 0; pi < m.N; pi++) m.part[pi] = CLASS[m.G[pi]];
    m.box = [-0.75, 0.75, -0.02, 1.98];
    return m;
  }

  // The EEG bot. Groups: 0 body, 1 wheels, 2 screen trace, 3 floor track.
  function signals(density) {
    var b = new Builder(2016, 0.016 / (density || 1));
    b.box(0, 0.42, 0, 0.62, 0.34, 0.36, 0);
    b.limb([0, 0.59, 0], [0, 0.66, 0], 0.05, 0.05, 0);
    b.box(0, 0.8, 0, 0.56, 0.3, 0.22, 0);
    b.limb([0, 0.95, 0], [0, 1.07, 0], 0.012, 0.012, 0);
    b.blob(0, 1.11, 0, 0.04, 0.04, 0.04, 2, 0);
    [-1, 1].forEach(function (s) {
      b.limb([0.31 * s, 0.5, 0], [0.42 * s, 0.37, 0.06], 0.026, 0.024, 0);
      b.blob(0.43 * s, 0.34, 0.07, 0.035, 0.035, 0.035, 2, 0);
      b.cyl("x", [0.14, 0], 0.33 * s, 0.41 * s, 0.14, 1, true);
      b.line([[0.37 * s, 0.02, 0], [0.37 * s, 0.26, 0]], 1);
      b.line([[0.37 * s, 0.14, -0.12], [0.37 * s, 0.14, 0.12]], 1);
    });
    b.loop("xy", -0.14, 0.44, 0.182, 0.06, 0.06, 2, 0);
    [0.37, 0.42, 0.47].forEach(function (y) { b.line([[0.04, y, 0.182], [0.24, y, 0.182]], 0); });
    // EEG trace across the screen face.
    var pts = [], x = -0.22;
    while (x <= 0.22) {
      var k = ((x + 0.22) / 0.11) % 1;
      var y = 0.8 + (k > 0.35 && k < 0.45 ? 0.07 : k >= 0.45 && k < 0.55 ? -0.09 : k >= 0.55 && k < 0.62 ? 0.03 : 0);
      pts.push([x, y, 0.112]);
      x += 0.01;
    }
    b.line(pts, 2, 0.006);
    [-1, 1].forEach(function (s) { b.line([[0.37 * s, 0, -0.9], [0.37 * s, 0, 0.9]], 3, 0.012); });
    var m = b.done();
    m.pose = function (s) {
      var mats = [];
      mats[0] = ident();
      mats[1] = rot("x", s.wheel || 0, [0, 0.14, 0]);
      mats[2] = ident();
      mats[3] = ident();
      return mats;
    };
    m.box = [-0.75, 0.75, -0.02, 1.98];
    return m;
  }

  // The camera bot on a tripod. Groups: 0 legs and mast, 1 head, 2 focus ring, 3 floor.
  function pixels(density) {
    var b = new Builder(2020, 0.016 / (density || 1));
    b.box(0, 0.98, 0, 0.7, 0.4, 0.34, 1);
    b.box(-0.18, 1.22, 0, 0.18, 0.08, 0.16, 1);
    b.cyl("z", [0, 0.98], 0.17, 0.34, 0.15, 1, false);
    [0.04, 0.08, 0.12].forEach(function (r) { b.loop("xy", 0, 0.98, 0.345, r, r, 2, 1); });
    for (var j = 0; j < 24; j++) {
      if (j % 2) continue;
      var a = j / 24 * 6.283;
      b.line([[Math.cos(a) * 0.165, 0.98 + Math.sin(a) * 0.165, 0.35], [Math.cos(a + 0.2) * 0.165, 0.98 + Math.sin(a + 0.2) * 0.165, 0.35]], 2, 0.008);
    }
    b.blob(0.26, 1.08, 0.172, 0.025, 0.025, 0.01, 2, 1);
    b.limb([0, 0.78, 0], [0, 0.58, 0], 0.035, 0.035, 0);
    b.blob(0, 0.55, 0, 0.09, 0.04, 0.09, 2, 0);
    [90, 210, 330].forEach(function (deg) {
      var a = deg * Math.PI / 180;
      b.limb([0, 0.55, 0], [Math.cos(a) * 0.46, 0.02, Math.sin(a) * 0.46], 0.026, 0.02, 0);
    });
    b.rings([0.36, 0.56], 3);
    var m = b.done();
    m.pose = function (s) {
      var mats = [];
      mats[0] = ident();
      mats[1] = rot("y", s.look || 0, [0, 0, 0]);
      mats[2] = mul(mats[1], rot("z", s.ring || 0, [0, 0.98, 0]));
      mats[3] = ident();
      return mats;
    };
    m.box = [-0.75, 0.75, -0.02, 1.98];
    return m;
  }

  // The car with a roof lidar. Groups: 0 body, 1 front wheels, 2 rear wheels, 3 lidar beam, 4 lane.
  function roads(density) {
    var b = new Builder(2023, 0.018 / (density || 1));
    var prof = [[-0.95, 0.14, 0.44], [-0.88, 0.12, 0.52], [-0.62, 0.12, 0.6], [-0.42, 0.12, 0.74], [0.18, 0.12, 0.74],
      [0.46, 0.12, 0.52], [0.86, 0.13, 0.46], [0.95, 0.15, 0.42]];
    var steps = Math.round(1.9 / (b.sp * 1.1));
    for (var i = 0; i <= steps; i++) {
      var x = -0.95 + 1.9 * i / steps, k = 1;
      while (k < prof.length - 1 && prof[k][0] < x) k++;
      var p0 = prof[k - 1], p1 = prof[k], t = (x - p0[0]) / (p1[0] - p0[0]);
      var lo = p0[1] + (p1[1] - p0[1]) * t, hi = p0[2] + (p1[2] - p0[2]) * t;
      b.loop("yz", x, (lo + hi) / 2, 0, (hi - lo) / 2, 0.38, 5, 0);
    }
    [[0.58, 1], [-0.58, 2]].forEach(function (w) {
      [-1, 1].forEach(function (s) {
        b.cyl("z", [w[0], 0.17], 0.33 * s, 0.43 * s, 0.17, w[1], true);
        b.line([[w[0] - 0.15, 0.17, 0.44 * s], [w[0] + 0.15, 0.17, 0.44 * s]], w[1]);
      });
    });
    b.cyl("y", [-0.1, 0], 0.74, 0.8, 0.05, 0, false);
    b.cyl("y", [-0.1, 0], 0.8, 0.88, 0.1, 0, true);
    for (var r = 0; r < 2; r++) {
      var a = r * Math.PI;
      b.line([[-0.1 + Math.cos(a) * 0.12, 0.84, Math.sin(a) * 0.12], [-0.1 + Math.cos(a) * 0.95, 0.3, Math.sin(a) * 0.95]], 3, 0.03);
    }
    [-0.68, 0.68].forEach(function (z) { b.line([[-1.6, 0, z], [1.6, 0, z]], 4, 0.014); });
    var m = b.done();
    m.pose = function (s) {
      var mats = [];
      mats[0] = ident();
      mats[1] = rot("z", -(s.wheel || 0), [0.58, 0.17, 0]);
      mats[2] = rot("z", -(s.wheel || 0), [-0.58, 0.17, 0]);
      mats[3] = rot("y", s.beam || 0, [-0.1, 0, 0]);
      mats[4] = ident();
      return mats;
    };
    m.box = [-1.05, 1.05, -0.02, 1.98];
    return m;
  }

  // The industrial arm with a parcel. Groups: 0 base, 1 upper arm, 2 forearm, 3 tool, 4 parcel, 5 floor pads.
  var ARM = { s: [0, 0.3], l: 0.5, tool: 0.2, pick: 0.72 };

  function arms(density) {
    var b = new Builder(2025, 0.016 / (density || 1));
    b.cyl("y", [0, 0], 0, 0.07, 0.24, 0, true);
    b.cyl("y", [0, 0], 0.07, 0.24, 0.14, 0, false);
    b.blob(0, 0.3, 0, 0.1, 0.1, 0.1, 2, 0);
    b.limb([0, 0.3, 0], [0, 0.8, 0], 0.075, 0.065, 1);
    b.blob(0, 0.8, 0, 0.085, 0.085, 0.085, 2, 1);
    b.limb([0, 0.8, 0], [0.5, 0.8, 0], 0.06, 0.05, 2);
    b.blob(0.5, 0.8, 0, 0.06, 0.06, 0.06, 2, 2);
    b.limb([0.5, 0.8, 0], [0.5, 0.64, 0], 0.03, 0.03, 3);
    b.cyl("y", [0.5, 0], 0.6, 0.64, 0.06, 3, true);
    b.box(ARM.pick, 0.1, 0, 0.2, 0.2, 0.2, 4);
    b.line([[ARM.pick - 0.1, 0.2, 0], [ARM.pick + 0.1, 0.2, 0]], 4);
    [ARM.pick, -ARM.pick].forEach(function (x) {
      b.line([[x - 0.16, 0, -0.16], [x + 0.16, 0, -0.16], [x + 0.16, 0, 0.16], [x - 0.16, 0, 0.16], [x - 0.16, 0, -0.16]], 5, 0.014);
    });
    b.rings([0.36], 5);
    var m = b.done();
    // state: t1, t2 absolute link angles (radians, counter-clockwise from +x), box: [x, y] centre or null when held
    m.pose = function (s) {
      var t1 = s.t1 == null ? Math.PI / 2 : s.t1, t2 = s.t2 || 0;
      var j1 = t1 - Math.PI / 2, j2 = t2 - t1 + Math.PI / 2, j3 = -(j1 + j2);
      var mats = [];
      mats[0] = ident();
      mats[1] = rot("z", j1, [0, 0.3, 0]);
      mats[2] = mul(mats[1], rot("z", j2, [0, 0.8, 0]));
      mats[3] = mul(mats[2], rot("z", j3, [0.5, 0.8, 0]));
      var held = !s.box;
      var tipX = ARM.s[0] + ARM.l * (Math.cos(t1) + Math.cos(t2));
      var tipY = ARM.s[1] + ARM.l * (Math.sin(t1) + Math.sin(t2)) - ARM.tool;
      var bx = held ? tipX : s.box[0], by = held ? tipY - 0.1 : s.box[1];
      mats[4] = move(bx - ARM.pick, by - 0.1, 0);
      mats[5] = ident();
      return mats;
    };
    m.box = [-1.05, 1.05, -0.02, 1.98];
    return m;
  }

  // Elbow-up inverse kinematics for the arm: tool-tip target to absolute link angles.
  function armIK(tx, ty) {
    var wx = tx, wy = ty + ARM.tool;
    var dx = wx - ARM.s[0], dy = wy - ARM.s[1], dist = Math.hypot(dx, dy);
    var d = Math.min(dist, 2 * ARM.l - 1e-3), ux = dx / dist, uy = dy / dist;
    var mx = ARM.s[0] + ux * d / 2, my = ARM.s[1] + uy * d / 2, hh = Math.sqrt(ARM.l * ARM.l - d * d / 4);
    var e1 = [mx - uy * hh, my + ux * hh], e2 = [mx + uy * hh, my - ux * hh];
    var e = e1[1] > e2[1] ? e1 : e2;
    var t1 = Math.atan2(e[1] - ARM.s[1], e[0] - ARM.s[0]);
    var t2 = Math.atan2(wy - e[1], wx - e[0]);
    if (t2 < -Math.PI / 2) t2 += 2 * Math.PI; // keep the forearm on the over-the-top branch
    return [t1, t2];
  }

  window.Cloud = {
    Builder: Builder,
    Renderer: Renderer,
    Morph: Morph,
    looks: LOOKS,
    models: { humanoid: humanoid, humanoids: humanoid, signals: signals, pixels: pixels, roads: roads, arms: arms },
    armIK: armIK,
    ARM: ARM
  };
})();
