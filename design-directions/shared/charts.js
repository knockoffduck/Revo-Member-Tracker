/* Chart helpers for the design-direction mockups.
   Every function returns an SVG string sized in real pixels, so text stays
   crisp at any width. Use RevoCharts.mount(el, fn) to re-render on resize.
   Colours are passed in by each direction, so the same data can be drawn in
   very different visual languages. */
(function () {
  var uid = 0;

  function esc(v) {
    return String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function num(v) {
    return typeof v === "number" && isFinite(v) ? Math.round(v) : null;
  }

  /** Same "round number" axis logic the app uses, so the mockups read like the real chart. */
  function niceScale(max) {
    if (!max || max <= 0) return { max: 10, ticks: [0, 5, 10] };
    var magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(max, 1))));
    var base = [1, 2, 2.5, 4, 5, 10];
    var candidates = []
      .concat(base.map(function (s) { return s * (magnitude / 10); }))
      .concat(base.map(function (s) { return s * magnitude; }))
      .concat(base.map(function (s) { return s * magnitude * 10; }))
      .filter(function (s) { return s > 0 && (max <= 20 ? Number.isInteger(s) : true); })
      .sort(function (a, b) { return a - b; });

    var step = candidates[candidates.length - 1];
    for (var i = 0; i < candidates.length; i++) {
      if (Math.ceil(max / candidates[i]) <= 5) { step = candidates[i]; break; }
    }
    var intervals = Math.max(2, Math.ceil(max / step));
    var ticks = [];
    for (var t = 0; t <= intervals; t++) ticks.push(Number((t * step).toFixed(2)));
    return { max: ticks[ticks.length - 1], ticks: ticks };
  }

  /** Fritsch-Carlson monotone cubic, so a line never overshoots its data. */
  function monotonePath(points) {
    if (!points.length) return "";
    if (points.length === 1) return "M" + points[0][0] + "," + points[0][1];
    var n = points.length;
    var dx = [], m = [], t = new Array(n);
    for (var i = 0; i < n - 1; i++) {
      dx[i] = points[i + 1][0] - points[i][0];
      m[i] = (points[i + 1][1] - points[i][1]) / (dx[i] || 1);
    }
    t[0] = m[0];
    t[n - 1] = m[n - 2];
    for (var j = 1; j < n - 1; j++) {
      if (m[j - 1] * m[j] <= 0) t[j] = 0;
      else {
        var w1 = 2 * dx[j] + dx[j - 1];
        var w2 = dx[j] + 2 * dx[j - 1];
        t[j] = (w1 + w2) / (w1 / m[j - 1] + w2 / m[j]);
      }
    }
    var d = "M" + points[0][0].toFixed(2) + "," + points[0][1].toFixed(2);
    for (var k = 0; k < n - 1; k++) {
      var h = dx[k];
      d +=
        " C" + (points[k][0] + h / 3).toFixed(2) + "," + (points[k][1] + (t[k] * h) / 3).toFixed(2) +
        " " + (points[k + 1][0] - h / 3).toFixed(2) + "," + (points[k + 1][1] - (t[k + 1] * h) / 3).toFixed(2) +
        " " + points[k + 1][0].toFixed(2) + "," + points[k + 1][1].toFixed(2);
    }
    return d;
  }

  /** Splits a series into runs of consecutive non-null values. */
  function runs(series, key) {
    var out = [], current = [];
    series.forEach(function (p, i) {
      if (p[key] == null) {
        if (current.length) { out.push(current); current = []; }
      } else {
        current.push({ i: i, v: p[key], p: p });
      }
    });
    if (current.length) out.push(current);
    return out;
  }

  function hourOf(point, index) {
    if (point && point.t) return parseInt(String(point.t).slice(0, 2), 10);
    return Math.floor(index / 4);
  }

  function hourLabel(hour) {
    var display = hour % 12 === 0 ? 12 : hour % 12;
    return display + (hour < 12 ? "am" : "pm");
  }

  /** Keeps the first and last axis labels inside the plot instead of clipped. */
  function anchorFor(x, w, pad) {
    if (x < pad + 18) return "start";
    if (x > w - pad - 18) return "end";
    return "middle";
  }

  /* --------------------------------------------------------------- lineArea */

  /**
   * Today (area + line) against the weekday average (dashed line).
   * opts: { w, h, series:[{t,label,c,a}], pad, colors, showAvg, showNow,
   *         xStepHours, yLabelWidth, fontSize, smooth }
   */
  function lineArea(opts) {
    var series = opts.series || [];
    var pad = Object.assign({ t: 14, r: 14, b: 26, l: 40 }, opts.pad || {});
    var colors = Object.assign(
      { line: "currentColor", fillTop: "currentColor", fillBottom: "currentColor", avg: "#999", grid: "#e5e5e5", text: "#888", now: "#999", dot: "#fff" },
      opts.colors || {}
    );
    var w = Math.max(120, opts.w), h = Math.max(80, opts.h);
    var innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
    var fontSize = opts.fontSize || 11;
    var showAvg = opts.showAvg !== false;
    var showNow = opts.showNow !== false;
    var smooth = opts.smooth !== false;

    var values = [];
    series.forEach(function (p) {
      if (p.c != null) values.push(p.c);
      if (showAvg && p.a != null) values.push(p.a);
    });
    var scale = opts.scale || niceScale(Math.max.apply(null, values.concat([1])));
    var step = series.length > 1 ? innerW / (series.length - 1) : innerW;

    function x(i) { return pad.l + i * step; }
    function y(v) { return pad.t + innerH - (v / scale.max) * innerH; }

    var id = "rvb-grad-" + ++uid;
    var out = '<svg class="rvb-chart" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(opts.label || "Member count today against the weekday average") + '">';
    out += "<defs><linearGradient id=\"" + id + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="' + colors.fillTop + '" stop-opacity="' + (opts.fillTopOpacity != null ? opts.fillTopOpacity : 0.5) + '"/>' +
      '<stop offset="100%" stop-color="' + colors.fillBottom + '" stop-opacity="' + (opts.fillBottomOpacity != null ? opts.fillBottomOpacity : 0.02) + '"/>' +
      "</linearGradient></defs>";

    // grid + y labels
    scale.ticks.forEach(function (tick) {
      var gy = y(tick);
      out += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) +
        '" stroke="' + colors.grid + '" stroke-width="1" stroke-dasharray="' + (opts.gridDash || "2 6") + '"/>';
      out += '<text x="' + (pad.l - 8) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="' + fontSize +
        '" fill="' + colors.text + '" style="font-variant-numeric:tabular-nums">' + esc(tick) + "</text>";
    });

    // x labels
    var xStep = opts.xStepHours || (w < 460 ? 6 : 3);
    series.forEach(function (p, i) {
      var hour = hourOf(p, i);
      var minute = p.t ? parseInt(String(p.t).slice(3, 5), 10) : 0;
      if (minute !== 0 || hour % xStep !== 0) return;
      var lx = x(i);
      out += '<text x="' + lx.toFixed(1) + '" y="' + (h - 8) + '" text-anchor="' + anchorFor(lx, w, pad.l) + '" font-size="' + fontSize +
        '" fill="' + colors.text + '">' + hourLabel(hour) + "</text>";
    });

    // average
    if (showAvg) {
      runs(series, "a").forEach(function (run) {
        var pts = run.map(function (r) { return [x(r.i), y(r.v)]; });
        out += '<path d="' + (smooth ? monotonePath(pts) : "M" + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L")) +
          '" fill="none" stroke="' + colors.avg + '" stroke-width="' + (opts.avgWidth || 1.5) + '" stroke-dasharray="' + (opts.avgDash || "3 5") +
          '" stroke-linecap="round" opacity="' + (opts.avgOpacity != null ? opts.avgOpacity : 0.9) + '"/>';
      });
    }

    // current
    var lastIndex = -1;
    series.forEach(function (p, i) { if (p.c != null) lastIndex = i; });
    runs(series, "c").forEach(function (run) {
      var pts = run.map(function (r) { return [x(r.i), y(r.v)]; });
      var d = smooth ? monotonePath(pts) : "M" + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L");
      var first = pts[0], last = pts[pts.length - 1];
      var area = d + " L" + last[0].toFixed(2) + "," + (pad.t + innerH) + " L" + first[0].toFixed(2) + "," + (pad.t + innerH) + " Z";
      out += '<path d="' + area + '" fill="url(#' + id + ')"/>';
      out += '<path d="' + d + '" fill="none" stroke="' + colors.line + '" stroke-width="' + (opts.lineWidth || 2.5) +
        '" stroke-linecap="round" stroke-linejoin="round"/>';
    });

    if (showNow && lastIndex >= 0) {
      var nx = x(lastIndex), ny = y(series[lastIndex].c);
      if (lastIndex < series.length - 1) {
        out += '<line x1="' + nx.toFixed(1) + '" x2="' + nx.toFixed(1) + '" y1="' + pad.t + '" y2="' + (pad.t + innerH) +
          '" stroke="' + colors.now + '" stroke-width="1" stroke-dasharray="3 5" opacity="0.7"/>';
      }
      out += '<circle cx="' + nx.toFixed(1) + '" cy="' + ny.toFixed(1) + '" r="' + (opts.dotRadius || 4.5) + '" fill="' + colors.line +
        '" stroke="' + colors.dot + '" stroke-width="2"/>';
    }

    out += "</svg>";
    return out;
  }

  /* ------------------------------------------------------------------- bars */

  /**
   * Hourly (or 15 minute) columns with an optional average overlay.
   * opts: { w, h, series, pad, colors, barGap, radius, showAvg, showY, highlight }
   */
  function bars(opts) {
    var series = opts.series || [];
    var pad = Object.assign({ t: 12, r: 8, b: 24, l: opts.showY ? 36 : 8 }, opts.pad || {});
    var colors = Object.assign({ bar: "currentColor", dim: "#ddd", avg: "#999", grid: "#e5e5e5", text: "#888", highlight: null }, opts.colors || {});
    var w = Math.max(120, opts.w), h = Math.max(80, opts.h);
    var innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
    var fontSize = opts.fontSize || 11;
    var gap = opts.barGap != null ? opts.barGap : 2;
    var radius = opts.radius != null ? opts.radius : 2;

    var values = [];
    series.forEach(function (p) {
      if (p.c != null) values.push(p.c);
      if (opts.showAvg && p.a != null) values.push(p.a);
    });
    var scale = opts.scale || niceScale(Math.max.apply(null, values.concat([1])));
    var slot = series.length ? innerW / series.length : innerW;
    var barW = Math.max(1, slot - gap);

    function y(v) { return pad.t + innerH - (v / scale.max) * innerH; }
    function cx(i) { return pad.l + i * slot + gap / 2; }

    var out = '<svg class="rvb-chart" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" role="img" aria-label="' + esc(opts.label || "Member count by hour") + '">';

    if (opts.showY) {
      scale.ticks.forEach(function (tick) {
        var gy = y(tick);
        out += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy.toFixed(1) + '" y2="' + gy.toFixed(1) + '" stroke="' + colors.grid + '" stroke-width="1"/>';
        out += '<text x="' + (pad.l - 8) + '" y="' + (gy + 3.5).toFixed(1) + '" text-anchor="end" font-size="' + fontSize + '" fill="' + colors.text + '" style="font-variant-numeric:tabular-nums">' + esc(tick) + "</text>";
      });
    } else if (opts.baseline !== false) {
      out += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + (pad.t + innerH) + '" y2="' + (pad.t + innerH) + '" stroke="' + colors.grid + '" stroke-width="1"/>';
    }

    series.forEach(function (p, i) {
      var v = p.c;
      var bx = cx(i);
      if (v == null) {
        if (opts.showEmpty) {
          out += '<rect x="' + bx.toFixed(1) + '" y="' + (pad.t + innerH - 2) + '" width="' + barW.toFixed(1) + '" height="2" fill="' + colors.dim + '" opacity="0.6"/>';
        }
        return;
      }
      var by = y(v), bh = Math.max(1, pad.t + innerH - by);
      var fill = colors.bar;
      if (opts.colorBy) fill = opts.colorBy(p, i) || colors.bar;
      if (colors.highlight && opts.highlight && i >= opts.highlight.from && i <= opts.highlight.to) fill = colors.highlight;
      out += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + bh.toFixed(1) +
        '" rx="' + radius + '" fill="' + fill + '"' + (opts.barOpacity != null ? ' opacity="' + opts.barOpacity + '"' : "") + "/>";
    });

    if (opts.showAvg) {
      runs(series, "a").forEach(function (run) {
        var pts = run.map(function (r) { return [cx(r.i) + barW / 2, y(r.v)]; });
        if (pts.length < 2) return;
        out += '<path d="M' + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L") +
          '" fill="none" stroke="' + colors.avg + '" stroke-width="' + (opts.avgWidth || 1.5) + '" stroke-dasharray="' + (opts.avgDash || "3 4") + '" stroke-linecap="round"/>';
      });
    }

    var xStep = opts.xStepHours || (w < 420 ? 6 : 3);
    series.forEach(function (p, i) {
      var hour = hourOf(p, i);
      var minute = p.t ? parseInt(String(p.t).slice(3, 5), 10) : 0;
      if (minute !== 0 || hour % xStep !== 0) return;
      var lx = cx(i) + barW / 2;
      out += '<text x="' + lx.toFixed(1) + '" y="' + (h - 8) + '" text-anchor="' + anchorFor(lx, w, pad.l) + '" font-size="' + fontSize + '" fill="' + colors.text + '">' + hourLabel(hour) + "</text>";
    });

    out += "</svg>";
    return out;
  }

  /* ------------------------------------------------------------------ spark */

  /** Tiny trend line for list rows. opts: { w, h, values, color, fill, dot, width } */
  function spark(opts) {
    var values = opts.values || [];
    var w = Math.max(20, opts.w), h = Math.max(10, opts.h);
    var pad = opts.pad != null ? opts.pad : 3;
    var nums = values.filter(function (v) { return typeof v === "number"; });
    if (nums.length < 2) return '<svg class="rvb-chart" width="' + w + '" height="' + h + '"></svg>';
    var max = Math.max.apply(null, nums), min = Math.min.apply(null, nums);
    var span = max - min || 1;
    var step = (w - pad * 2) / (values.length - 1);
    var pts = [];
    values.forEach(function (v, i) {
      if (typeof v !== "number") return;
      pts.push([pad + i * step, pad + (h - pad * 2) * (1 - (v - min) / span)]);
    });
    var d = "M" + pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join("L");
    var out = '<svg class="rvb-chart" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '" aria-hidden="true">';
    if (opts.fill) {
      out += '<path d="' + d + " L" + pts[pts.length - 1][0].toFixed(1) + "," + (h - pad) + " L" + pts[0][0].toFixed(1) + "," + (h - pad) + ' Z" fill="' + opts.fill + '" opacity="' + (opts.fillOpacity != null ? opts.fillOpacity : 0.18) + '"/>';
    }
    out += '<path d="' + d + '" fill="none" stroke="' + (opts.color || "currentColor") + '" stroke-width="' + (opts.width || 2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
    if (opts.dot !== false) {
      var last = pts[pts.length - 1];
      out += '<circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="' + (opts.dotRadius || 2.5) + '" fill="' + (opts.dotColor || opts.color || "currentColor") + '"/>';
    }
    out += "</svg>";
    return out;
  }

  /* ------------------------------------------------------------------- ring */

  /** Radial gauge. opts: { size, pct, thickness, track, color, label, sublabel, labelColor, fontSize } */
  function ring(opts) {
    var size = opts.size || 120;
    var thickness = opts.thickness || 10;
    var pct = Math.max(0, Math.min(100, Number(opts.pct) || 0));
    var r = (size - thickness) / 2;
    var c = 2 * Math.PI * r;
    var dash = (pct / 100) * c;
    var out = '<svg class="rvb-chart" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + " " + size + '" role="img" aria-label="' + esc(opts.label || Math.round(pct) + "% full") + '">';
    out += '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (opts.track || "rgba(0,0,0,0.08)") + '" stroke-width="' + thickness + '"/>';
    out += '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + (opts.color || "currentColor") + '" stroke-width="' + thickness +
      '" stroke-linecap="' + (opts.cap || "round") + '" stroke-dasharray="' + dash.toFixed(2) + " " + (c - dash).toFixed(2) + '" transform="rotate(-90 ' + size / 2 + " " + size / 2 + ')"/>';
    if (opts.label) {
      out += '<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-size="' + (opts.fontSize || size * 0.26) +
        '" font-weight="' + (opts.fontWeight || 700) + '" fill="' + (opts.labelColor || "currentColor") + '" style="font-variant-numeric:tabular-nums">' + esc(opts.label) + "</text>";
    }
    if (opts.sublabel) {
      out += '<text x="50%" y="' + (size / 2 + (opts.fontSize || size * 0.26) * 0.85) + '" text-anchor="middle" font-size="' + (opts.subFontSize || size * 0.1) +
        '" fill="' + (opts.subColor || opts.labelColor || "currentColor") + '" opacity="0.75">' + esc(opts.sublabel) + "</text>";
    }
    out += "</svg>";
    return out;
  }

  /* ------------------------------------------------------------------- heat */

  /** Crowd-level strip. opts: { w, h, cells:[{t,c,a}], gap, radius, colors:{quiet,moderate,busy,empty}, labels } */
  function heat(opts) {
    var cells = opts.cells || [];
    var w = Math.max(120, opts.w), h = Math.max(16, opts.h);
    var gap = opts.gap != null ? opts.gap : 2;
    var radius = opts.radius != null ? opts.radius : 2;
    var colors = Object.assign({ quiet: "#34d399", moderate: "#fbbf24", busy: "#f87171", empty: "#e5e5e5" }, opts.colors || {});
    var labelH = opts.labels ? 16 : 0;
    var slot = cells.length ? w / cells.length : w;
    var cw = Math.max(1, slot - gap);
    var out = '<svg class="rvb-chart" width="' + w + '" height="' + (h + labelH) + '" viewBox="0 0 ' + w + " " + (h + labelH) + '" role="img" aria-label="' + esc(opts.label || "Crowd level through the day") + '">';
    cells.forEach(function (cell, i) {
      var level = cell.c == null ? "empty" : cell.c < 30 ? "quiet" : cell.c <= 70 ? "moderate" : "busy";
      out += '<rect x="' + (i * slot).toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + h + '" rx="' + radius + '" fill="' + colors[level] + '"' +
        (level === "empty" ? ' opacity="0.55"' : "") + "/>";
    });
    if (opts.labels) {
      var step = opts.labelStepHours || 6;
      cells.forEach(function (cell, i) {
        var hour = hourOf(cell, i);
        var minute = cell.t ? parseInt(String(cell.t).slice(3, 5), 10) : 0;
        if (minute !== 0 || hour % step !== 0) return;
        var lx = i * slot + cw / 2;
        out += '<text x="' + lx.toFixed(1) + '" y="' + (h + 12) + '" text-anchor="' + anchorFor(lx, w, 0) + '" font-size="' + (opts.fontSize || 10) + '" fill="' + (opts.textColor || "#888") + '">' + hourLabel(hour) + "</text>";
      });
    }
    out += "</svg>";
    return out;
  }

  /* -------------------------------------------------------------- projector */

  /** Equirectangular projector with aspect correction, for the map direction. */
  function projector(bounds, w, h, pad) {
    pad = pad || 0;
    var midLat = (bounds.latMin + bounds.latMax) / 2;
    var k = Math.cos((midLat * Math.PI) / 180);
    var spanX = (bounds.lngMax - bounds.lngMin) * k;
    var spanY = bounds.latMax - bounds.latMin;
    var availW = w - pad * 2, availH = h - pad * 2;
    var scale = Math.min(availW / spanX, availH / spanY);
    var offX = pad + (availW - spanX * scale) / 2;
    var offY = pad + (availH - spanY * scale) / 2;
    return function (lat, lng) {
      return {
        x: offX + (lng - bounds.lngMin) * k * scale,
        y: offY + (bounds.latMax - lat) * scale,
      };
    };
  }

  /* ------------------------------------------------------------------ mount */

  /**
   * Renders into el and re-renders whenever el changes width (including when a
   * hidden screen becomes visible). render(width) must return an HTML string.
   */
  function mount(el, render) {
    if (!el) return { redraw: function () {} };
    var frame = null;
    function draw() {
      frame = null;
      var w = el.clientWidth;
      if (!w) return;
      var html = render(w);
      if (el._rvbHtml !== html) {
        el.innerHTML = html;
        el._rvbHtml = html;
      }
    }
    function schedule() {
      if (frame) return;
      frame = requestAnimationFrame(draw);
    }
    if (window.ResizeObserver) new ResizeObserver(schedule).observe(el);
    window.addEventListener("resize", schedule);
    window.addEventListener("rvb:screen", schedule);
    window.addEventListener("rvb:viewport", schedule);
    schedule();
    return { redraw: schedule };
  }

  window.RevoCharts = {
    mount: mount,
    lineArea: lineArea,
    bars: bars,
    spark: spark,
    ring: ring,
    heat: heat,
    projector: projector,
    niceScale: niceScale,
    monotonePath: monotonePath,
    hourLabel: hourLabel,
  };
})();
