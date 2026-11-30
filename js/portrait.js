/*
  Contact portrait as a dot scan. The photo is sampled into a grid of dots (bigger where it
  is brighter), coloured cyan at the top to magenta at the bottom like the robots, and drawn
  in by a scan line the first time it scrolls into view. Hover or focus shows the photo.
*/
(function () {
  "use strict";

  var wrap = document.querySelector("[data-portrait]");
  if (!wrap) return;
  var img = wrap.querySelector("img");
  var canvas = wrap.querySelector("canvas");
  if (!img || !canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var motion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var CYAN = [79, 209, 242], MAGENTA = [224, 91, 200];
  var rows = [], w = 0, h = 0, dpr = 1, revealed = false;

  function sample() {
    var r = canvas.getBoundingClientRect();
    w = Math.round(r.width);
    h = Math.round(r.height);
    if (w < 2 || h < 2 || !img.naturalWidth) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    var cols = Math.round(Math.max(40, Math.min(76, w / 4)));
    var cell = w / cols, count = Math.round(h / cell);
    var off = document.createElement("canvas");
    off.width = cols;
    off.height = count;
    var o = off.getContext("2d");
    var sc = Math.max(cols / img.naturalWidth, count / img.naturalHeight);
    var dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
    o.drawImage(img, (cols - dw) / 2, (count - dh) / 2, dw, dh);
    var data;
    try {
      data = o.getImageData(0, 0, cols, count).data;
    } catch (err) {
      return false; // a tainted canvas (file:// previews): keep the plain photo
    }

    rows = [];
    for (var y = 0; y < count; y++) {
      var t = y / (count - 1 || 1);
      var color = [0, 1, 2].map(function (c) { return Math.round(CYAN[c] + (MAGENTA[c] - CYAN[c]) * t); });
      var row = { y: (y + 0.5) * cell, color: "rgb(" + color.join(",") + ")", dots: [] };
      for (var x = 0; x < cols; x++) {
        var k = (y * cols + x) * 4;
        var lum = (0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]) / 255;
        lum = Math.max(0, Math.min(1, (lum - 0.1) / 0.82));
        var rad = cell * 0.52 * Math.pow(lum, 0.85);
        if (rad > 0.3) row.dots.push((x + 0.5) * cell, rad);
      }
      rows.push(row);
    }
    return true;
  }

  function paint(scanY) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (row.y > scanY) break;
      ctx.fillStyle = row.color;
      ctx.beginPath();
      for (var j = 0; j < row.dots.length; j += 2) {
        var x = row.dots[j], r = row.dots[j + 1];
        ctx.moveTo(x + r, row.y);
        ctx.arc(x, row.y, r, 0, 6.2832);
      }
      ctx.fill();
    }
    if (scanY < h) {
      ctx.fillStyle = "rgba(79, 209, 242, 0.9)";
      ctx.shadowColor = "rgba(79, 209, 242, 0.9)";
      ctx.shadowBlur = 12;
      ctx.fillRect(0, scanY - 1, w, 2);
      ctx.shadowBlur = 0;
    }
  }

  function reveal() {
    if (!sample()) return;
    if (revealed || motion.matches) {
      revealed = true;
      paint(Infinity);
      return;
    }
    revealed = true;
    var start = performance.now(), dur = 1700;
    (function step(now) {
      var k = Math.min(1, (now - start) / dur);
      paint(h * (k * (2 - k)));
      if (k < 1) requestAnimationFrame(step);
    })(start);
  }

  function whenLoaded(fn) {
    if (img.complete && img.naturalWidth) fn();
    else img.addEventListener("load", fn, { once: true });
  }

  if (window.IntersectionObserver) {
    var io = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      whenLoaded(reveal);
    }, { threshold: 0.35 });
    io.observe(wrap);
  } else {
    whenLoaded(reveal);
  }

  window.addEventListener("resize", function () {
    if (revealed && sample()) paint(Infinity);
  });
})();
