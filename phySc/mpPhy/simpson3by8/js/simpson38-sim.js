/*
 * Simpson’s 3/8 rule simulation.
 *
 * Simpson’s 3/8 rule:  ∫ ≈ 3h/8 [y0 + 3y1 + 3y2 + 2y3 + 3y4 + … + yn], n a multiple of 3
 * The integrand is sampled at n + 1 equally spaced nodes x[i] = a + i h,
 * h = (b − a) / n, or taken from a typed table of equally spaced values.
 * The answer is compared with an exact value when one is given, otherwise
 * with an adaptive Simpson reference (tolerance 1e-11). The same integral
 * is then repeated with 2n, 4n, 8n and 16n panels to show the order of the
 * error. Functions are parsed by VLab.compile, never by eval.
 *
 * The three integration experiments share this file; RULE selects the rule.
 */
(function () {
  "use strict";

  var RULE = "simpson38";

  var V = Object.create(window.VLab);
  V.compile = function (source, variables) {
    if (String(source).length > 500) throw new Error("Keep expressions within 500 characters.");
    return window.VLab.compile(source, variables);
  };
  var $ = function (id) { return document.getElementById(id); };

  var RULES = {
    trapezoidal: {
      name: "Trapezoidal rule",
      file: "trapezoidal-rule.csv",
      group: 1,
      order: 2,
      ok: function (n) { return n >= 1; },
      need: "n can be any whole number from 1 upwards",
      fix: function (n) { return Math.max(1, n); },
      weight: function (i, n) { return i === 0 || i === n ? 1 / 2 : 1; }
    },
    simpson13: {
      name: "Simpson’s 1/3 rule",
      file: "simpson-1-3-rule.csv",
      group: 2,
      order: 4,
      ok: function (n) { return n >= 2 && n % 2 === 0; },
      need: "Simpson’s 1/3 rule needs an even number of intervals",
      fix: function (n) { return Math.max(2, n + (n % 2)); },
      weight: function (i, n) { return i === 0 || i === n ? 1 / 3 : (i % 2 ? 4 / 3 : 2 / 3); }
    },
    simpson38: {
      name: "Simpson’s 3/8 rule",
      file: "simpson-3-8-rule.csv",
      group: 3,
      order: 4,
      ok: function (n) { return n >= 3 && n % 3 === 0; },
      need: "Simpson’s 3/8 rule needs a number of intervals that is a multiple of 3",
      fix: function (n) { return Math.max(3, Math.ceil(n / 3) * 3); },
      weight: function (i, n) { return i === 0 || i === n ? 3 / 8 : (i % 3 === 0 ? 6 / 8 : 9 / 8); }
    }
  };
  var R = RULES[RULE];

  var form = $("setup");
  var status = $("status");
  var fnFields = $("fn-fields");
  var dataFields = $("data-fields");
  var tableBody = $("table-body");
  var convBody = $("conv-body");
  var download = $("download");
  var stepRange = $("step-range");
  var stepPrev = $("step-prev");
  var stepNext = $("step-next");
  var stepLabel = $("step-label");

  var run = null;
  var shown = 0;
  var player = window.SimPlayer({ play: $("step-play"), prev: stepPrev, next: stepNext, range: stepRange, tbody: tableBody, noun: RULE === "trapezoidal" ? "trapezium" : RULE === "simpson13" ? "panel pair" : "panel group" });
  var stagePlot = null;
  var convPlot = null;

  function mode() { return form.querySelector("input[name='mode']:checked").value; }

  function setStatus(message, tone) {
    status.textContent = message || "";
    if (tone) status.setAttribute("data-tone", tone);
    else status.removeAttribute("data-tone");
  }

  function num(id) {
    var input = $(id);
    var raw = input.value.trim();
    var value = raw === "" ? NaN : Number(raw);
    input.setAttribute("aria-invalid", String(!Number.isFinite(value)));
    return value;
  }

  /* ---------- The rule ---------- */
  // Weighted sum of equally spaced ordinates ys with spacing h.
  function integrate(ys, h) {
    var n = ys.length - 1;
    var sum = 0;
    var terms = ys.map(function (y, i) {
      var w = R.weight(i, n);
      sum += w * y;
      return w;
    });
    return { value: h * sum, weights: terms };
  }

  function nodes(f, a, b, n) {
    var h = (b - a) / n;
    var xs = [], ys = [];
    for (var i = 0; i <= n; i++) {
      var x = i === n ? b : a + i * h;
      xs.push(x);
      ys.push(f(x));
    }
    return { xs: xs, ys: ys, h: h };
  }

  // Adaptive Simpson reference for the comparison column.
  function adaptive(f, a, b, tol) {
    var calls = 0;
    function simpson(fa, fm, fb, a0, b0) { return ((b0 - a0) / 6) * (fa + 4 * fm + fb); }
    function rec(a0, b0, fa, fm, fb, whole, eps, depth) {
      var m = (a0 + b0) / 2;
      var lm = (a0 + m) / 2, rm = (m + b0) / 2;
      var flm = f(lm), frm = f(rm);
      calls += 2;
      if (!Number.isFinite(flm) || !Number.isFinite(frm) || calls > 20000) return NaN;
      var left = simpson(fa, flm, fm, a0, m);
      var right = simpson(fm, frm, fb, m, b0);
      var diff = left + right - whole;
      if (Math.abs(diff) <= 15 * eps) return left + right + diff / 15;
      if (depth <= 0) return NaN;
      return rec(a0, m, fa, flm, fm, left, eps / 2, depth - 1) + rec(m, b0, fm, frm, fb, right, eps / 2, depth - 1);
    }
    var fa = f(a), fb = f(b), fm = f((a + b) / 2);
    if (![fa, fb, fm].every(Number.isFinite)) return NaN;
    return rec(a, b, fa, fm, fb, simpson(fa, fm, fb, a, b), tol, 20);
  }

  // The curve the rule integrates exactly over each group of panels:
  // a straight line (trapezoidal), a parabola (1/3) or a cubic (3/8).
  // Returns one list of points per group.
  function interpolant(xs, ys) {
    var g = R.group;
    var groups = [];
    for (var s = 0; s + g < xs.length; s += g) {
      var px = xs.slice(s, s + g + 1), py = ys.slice(s, s + g + 1);
      var steps = g === 1 ? 1 : 24;
      var pts = [];
      for (var k = 0; k <= steps; k++) {
        var x = px[0] + ((px[g] - px[0]) * k) / steps;
        var y = 0;
        for (var i = 0; i <= g; i++) {
          var L = 1;
          for (var j = 0; j <= g; j++) if (j !== i) L *= (x - px[j]) / (px[i] - px[j]);
          y += L * py[i];
        }
        pts.push([x, y]);
      }
      groups.push(pts);
    }
    return groups;
  }

  // Closed outline of the area under one group's curve, for shading.
  function outline(pts) {
    return [[pts[0][0], 0]].concat(pts, [[pts[pts.length - 1][0], 0], [pts[0][0], 0], [NaN, NaN]]);
  }

  // Area of group g alone: h times the basic rule's weights.
  var LOCAL = { 1: [1 / 2, 1 / 2], 2: [1 / 3, 4 / 3, 1 / 3], 3: [3 / 8, 9 / 8, 9 / 8, 3 / 8] }[R.group];
  function groupArea(ys, h, g) {
    var sum = 0;
    for (var i = 0; i <= R.group; i++) sum += LOCAL[i] * ys[g * R.group + i];
    return h * sum;
  }

  // VLab.plot draws outlines only. Fill the shading series after every redraw
  // (the plot also redraws itself when the window is resized).
  var fills = [];
  function applyFills() {
    var paths = $("stage-plot").querySelectorAll("svg g[clip-path] > path");
    fills.forEach(function (f) {
      var path = paths[f.index];
      if (!path) return;
      path.setAttribute("fill", path.getAttribute("stroke"));
      path.setAttribute("fill-opacity", String(f.opacity));
      path.setAttribute("fill-rule", "nonzero");
    });
  }
  new MutationObserver(applyFills).observe($("stage-plot"), { childList: true, subtree: true });

  /* ---------- Read the form ---------- */
  function readExact() {
    var src = $("exact").value.trim();
    if (!src) { $("exact").removeAttribute("aria-invalid"); return null; }
    var v;
    try {
      v = V.compile(src, [])();
    } catch (err) {
      $("exact").setAttribute("aria-invalid", "true");
      throw new Error("Could not read the exact value. " + err.message);
    }
    if (!Number.isFinite(v)) { $("exact").setAttribute("aria-invalid", "true"); throw new Error("The exact value is not a finite number."); }
    $("exact").setAttribute("aria-invalid", "false");
    return { value: v, src: src };
  }

  function readFunctionProblem() {
    var src = $("fn").value.trim();
    var f;
    try {
      f = V.compile(src, ["x"]);
      $("fn").setAttribute("aria-invalid", "false");
    } catch (err) {
      $("fn").setAttribute("aria-invalid", "true");
      throw new Error("Could not read f(x). " + err.message);
    }
    var a = num("a"), b = num("b"), n = num("n");
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error("Enter numbers for both limits a and b.");
    if (a === b) { $("b").setAttribute("aria-invalid", "true"); throw new Error("The limits must be different; the integral over a single point is 0."); }
    if (!Number.isInteger(n) || n < 1 || n > 10000) { $("n").setAttribute("aria-invalid", "true"); throw new Error("The number of intervals must be a whole number from 1 to 10000."); }
    if (!R.ok(n)) { $("n").setAttribute("aria-invalid", "true"); throw new Error(R.need + ". Try n = " + R.fix(n) + "."); }
    if (!Number.isFinite((b - a) / n) || (b - a) / n === 0) throw new Error("The interval cannot be represented with this spacing.");
    var nd = nodes(f, a, b, n);
    var bad = nd.xs.filter(function (x, i) { return !Number.isFinite(nd.ys[i]); });
    if (bad.length) {
      throw new Error("f(x) is not a finite number at x = " + bad.slice(0, 3).map(function (x) { return V.fmt(x, 6); }).join(", ") + (bad.length > 3 ? " …" : "") + ". The rule needs f at every node; choose limits that avoid the singularity.");
    }
    return { kind: "fn", f: f, src: src, a: a, b: b, n: n, xs: nd.xs, ys: nd.ys, h: nd.h };
  }

  function readDataProblem() {
    var raw = $("ys").value.trim();
    var parts = raw.split(/[\s,;]+/).filter(Boolean);
    if (parts.length > 10001) throw new Error("Use at most 10001 ordinates.");
    var ys = parts.map(Number);
    if (!parts.length || ys.some(function (v) { return !Number.isFinite(v); })) {
      $("ys").setAttribute("aria-invalid", "true");
      throw new Error("Enter the values of y as numbers separated by commas or spaces.");
    }
    $("ys").setAttribute("aria-invalid", "false");
    var n = ys.length - 1;
    if (n < 1) throw new Error("Enter at least two values of y.");
    if (!R.ok(n)) {
      $("ys").setAttribute("aria-invalid", "true");
      throw new Error(R.need + ", so the number of values must be " + (RULE === "simpson13" ? "odd" : RULE === "simpson38" ? "one more than a multiple of 3" : "at least 2") + ". You entered " + ys.length + ".");
    }
    var x0 = num("dx0"), h = num("dh");
    if (!Number.isFinite(x0)) throw new Error("Enter a number for the first value of x.");
    if (!Number.isFinite(h) || h === 0) { $("dh").setAttribute("aria-invalid", "true"); throw new Error("Enter a non-zero spacing h."); }
    var xs = ys.map(function (y, i) { return x0 + i * h; });
    if (!xs.every(Number.isFinite) || xs[n] === xs[0]) throw new Error("The data coordinates must be finite and distinct.");
    return { kind: "data", ys: ys, xs: xs, h: h, n: n, a: xs[0], b: xs[n], src: "tabulated data" };
  }

  /* ---------- Drawing ---------- */
  function groupsAt(k) { return run ? Math.min(run.G, k * run.chunk) : 0; }

  function drawStage() {
    if (!run) return;
    var p = run.p;
    var k = shown;
    var done = groupsAt(k);
    var prev = groupsAt(k - 1);
    var lo = Math.min(p.a, p.b), hi = Math.max(p.a, p.b);
    var span = hi - lo;
    var series = [];
    fills = [];
    var lineIndex = 0; // index among series that draw a path, for applyFills
    function add(se, fill) {
      series.push(se);
      if (se.style !== "points") {
        if (fill) fills.push({ index: lineIndex, opacity: fill });
        lineIndex += 1;
      }
    }
    // Shaded area already added: earlier groups, then the newest step.
    var older = [], newest = [];
    for (var g = 0; g < done; g++) (g < prev ? older : newest).push.apply(g < prev ? older : newest, outline(run.pieces[g]));
    if (older.length) add({ points: older, style: "line", color: 1, width: 1 }, 0.14);
    if (newest.length) add({ name: "Newest " + (run.chunk > 1 ? "panels" : "panel"), points: newest, style: "line", color: 3, width: 1.6 }, 0.26);
    if (p.kind === "fn") {
      var curve = [];
      for (var i = 0; i <= 400; i++) {
        var x = lo - span * 0.04 + (span * 1.08 * i) / 400;
        var y = p.f(x);
        curve.push([x, Number.isFinite(y) ? y : NaN]);
      }
      add({ name: "f(x)", points: curve, style: "line", color: 1 });
    }
    var ords = [];
    p.xs.forEach(function (x, j) { ords.push([x, 0], [x, p.ys[j]], [NaN, NaN]); });
    add({ points: ords, style: "line", color: "muted", width: 1, dashed: true });
    var fitted = [];
    for (var q = 0; q < done; q++) fitted.push.apply(fitted, run.pieces[q].concat([[NaN, NaN]]));
    if (fitted.length) add({ name: RULE === "trapezoidal" ? "Trapezium tops" : RULE === "simpson13" ? "Parabola through 3 nodes" : "Cubic through 4 nodes", points: fitted, style: "line", color: 2, dashed: true, width: 1.8 });
    var used = done * R.group;
    if (done) add({ name: "Nodes used", points: p.xs.slice(0, used + 1).map(function (x, j) { return [x, p.ys[j]]; }), style: "points", color: 2, radius: p.n > 60 ? 1.8 : 3.2 });
    if (used < p.n) add({ points: p.xs.slice(used + (done ? 1 : 0)).map(function (x, j) { var i = j + used + (done ? 1 : 0); return [x, p.ys[i]]; }), style: "points", color: "muted", hollow: true, radius: p.n > 60 ? 1.6 : 2.8 });

    var all = [0];
    series.forEach(function (se) { se.points.forEach(function (pt) { if (Number.isFinite(pt[1])) all.push(pt[1]); }); });
    all.sort(function (u, v) { return u - v; });
    var ylo = all[Math.floor(all.length * 0.01)], yhi = all[Math.ceil(all.length * 0.99) - 1];
    ylo = Math.min(ylo, 0); yhi = Math.max(yhi, 0);
    var pad = (yhi - ylo) * 0.08 || 1;
    var options = {
      label: R.name + " for " + (p.kind === "fn" ? "f(x) = " + p.src : "tabulated data") + " from " + V.fmt(p.a) + " to " + V.fmt(p.b) + " with n = " + p.n + ", " + done + " of " + run.G + " panel groups added",
      xLabel: "x",
      yLabel: p.kind === "fn" ? "f(x)" : "y",
      x: { min: lo - span * 0.04, max: hi + span * 0.04 },
      y: { min: ylo - pad, max: yhi + pad },
      aspect: 0.56,
      series: series
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);
    applyFills();

    var total = run.partial[done];
    $("ro-total").textContent = V.fmt(total, 10);
    $("ro-panel").textContent = done ? V.fmt(run.partial[done] - run.partial[prev], 8) : "–";
    var unit = RULE === "trapezoidal" ? "Trapezium" : RULE === "simpson13" ? "Pair of strips" : "Group of three strips";
    stepLabel.textContent = k === 0 ? "Start" : unit + " " + (run.chunk > 1 ? (prev + 1) + "–" + done : done) + " of " + run.G;
    stepRange.max = String(run.steps);
    stepRange.value = String(k);
    V.syncRange(stepRange);
    stepPrev.disabled = k <= 0;
    stepNext.disabled = k >= run.steps;
    player.sync(k);
  }

  function cell(tr, text, cls) {
    var td = document.createElement("td");
    td.textContent = text;
    if (cls) td.className = cls;
    tr.appendChild(td);
  }

  function emptyRow(body, cols, text) {
    body.innerHTML = "";
    var tr = document.createElement("tr");
    var td = document.createElement("td");
    td.colSpan = cols;
    td.className = "t-left";
    var span = document.createElement("span");
    span.className = "field__hint";
    span.textContent = text;
    td.appendChild(span);
    tr.appendChild(td);
    body.appendChild(tr);
  }

  function fillTable() {
    if (!run) { emptyRow(tableBody, 5, "Evaluate an integral to fill the table."); return; }
    var p = run.p;
    tableBody.innerHTML = "";
    var frag = document.createDocumentFragment();
    p.xs.forEach(function (x, i) {
      var tr = document.createElement("tr");
      var group = i === 0 ? 1 : Math.ceil(i / R.group);
      tr.setAttribute("data-step", String(Math.ceil(group / run.chunk)));
      var w = run.weights[i];
      [i, V.fmt(x, 8), V.fmt(p.ys[i], 8), V.fmt(w, 6), V.fmt(w * p.ys[i], 8)].forEach(function (v) { cell(tr, v); });
      frag.appendChild(tr);
    });
    var total = document.createElement("tr");
    total.setAttribute("data-step", String(run.steps));
    cell(total, "Sum", "t-left");
    cell(total, "");
    cell(total, "");
    cell(total, "");
    cell(total, V.fmt(run.value / p.h, 8));
    frag.appendChild(total);
    var result = document.createElement("tr");
    result.className = "is-final";
    result.setAttribute("data-step", String(run.steps));
    cell(result, "Integral = h × sum", "t-left");
    result.firstChild.colSpan = 4;
    cell(result, V.fmt(run.value, 10));
    frag.appendChild(result);
    tableBody.appendChild(frag);
    player.sync(shown);
  }

  function fillSummary() {
    $("sum-ref").textContent = run && Number.isFinite(run.ref) ? V.fmt(run.ref, 10) : "–";
    $("sum-ref-label").textContent = run && run.refKind === "adaptive" ? "Reference (adaptive Simpson)" : "Exact value";
    $("sum-err").textContent = run && Number.isFinite(run.ref) ? V.fmt(Math.abs(run.value - run.ref), 4) : "–";
  }

  function fillConvergence() {
    var data = run ? run.conv : [];
    var host = $("conv-plot");
    if (!data.length) {
      emptyRow(convBody, 4, run ? (run.p.kind === "data" ? "Not available for tabulated data: more points cannot be added." : "Not available: there is no finite reference value.") : "Appears after the first run.");
      host.innerHTML = '<p class="sim-empty">The error plot appears after the first run with a function.</p>';
      convPlot = null;
      return;
    }
    convBody.innerHTML = "";
    data.forEach(function (d, i) {
      var tr = document.createElement("tr");
      cell(tr, d.n);
      cell(tr, V.fmt(d.value, 10));
      cell(tr, V.fmt(d.err, 4));
      var prev = i ? data[i - 1].err : NaN;
      cell(tr, i && d.err > 1e-15 && Number.isFinite(prev) ? V.fmt(prev / d.err, 3) : "–");
      convBody.appendChild(tr);
    });
    var pts = data.filter(function (d) { return d.err > 1e-15; }).map(function (d) { return [Math.log10(d.n), Math.log10(d.err)]; });
    if (pts.length < 2) {
      host.innerHTML = '<p class="sim-empty">The rule is exact (to rounding) for this function, so there is no error to plot.</p>';
      convPlot = null;
      return;
    }
    var first = pts[0];
    var guide = [first, [pts[pts.length - 1][0], first[1] - R.order * (pts[pts.length - 1][0] - first[0])]];
    var options = {
      label: "Base-10 logarithm of the error against base-10 logarithm of n",
      xLabel: "log₁₀ n",
      yLabel: "log₁₀ error",
      aspect: 0.62,
      series: [
        { name: "Error", points: pts, style: "both", color: 1 },
        { name: "Slope −" + R.order, points: guide, style: "line", color: "muted", dashed: true, width: 1.4 }
      ]
    };
    if (convPlot) convPlot.update(options);
    else { host.innerHTML = ""; convPlot = V.plot(host, options); }
  }

  /* ---------- Events ---------- */
  function clearRun() {
    player.stop();
    stepRange.value = "0";
    stepPrev.disabled = true;
    stepNext.disabled = true;
    stepLabel.textContent = "Start";
    if (stagePlot) stagePlot.update({ series: [], label: "Set up a valid problem to begin" });
    Array.prototype.forEach.call(document.querySelectorAll('[id^="ro-"]'), function (element) { element.textContent = "–"; });
    run = null;
    shown = 0;
    stepRange.max = "0";
    stepLabel.textContent = "Start";
    $("ro-total").textContent = "–";
    $("ro-panel").textContent = "–";
    fillTable(); fillSummary(); fillConvergence();
    player.stop();
    download.disabled = true;
  }

  function evaluate(event) {
    if (event) event.preventDefault();
    clearRun();
    player.stop();
    setStatus("");
    var p, exact;
    try {
      p = mode() === "fn" ? readFunctionProblem() : readDataProblem();
      exact = readExact();
    } catch (err) {
      setStatus(err.message, "error");
      clearRun();
      return;
    }
    var res = integrate(p.ys, p.h);
    if (!Number.isFinite(res.value)) { setStatus("The weighted sum overflowed. Reduce the limits or ordinate magnitudes.", "error"); clearRun(); return; }
    var ref = NaN, refKind = "none";
    if (exact) { ref = exact.value; refKind = "exact"; }
    else if (p.kind === "fn") {
      ref = adaptive(p.f, p.a, p.b, 1e-11 * Math.max(1, Math.abs(res.value)));
      refKind = Number.isFinite(ref) ? "adaptive" : "none";
    }
    var conv = [];
    if (p.kind === "fn" && Number.isFinite(ref)) {
      for (var k = 0; k < 5; k++) {
        var n = p.n * Math.pow(2, k);
        if (n > 20000) break;
        var nd = nodes(p.f, p.a, p.b, n);
        if (!nd.ys.every(Number.isFinite)) break;
        var v = integrate(nd.ys, nd.h).value;
        if (!Number.isFinite(v)) break;
        conv.push({ n: n, value: v, err: Math.abs(v - ref) });
      }
    }
    var G = p.n / R.group;
    var chunk = Math.ceil(G / 40);
    var partial = [0];
    for (var g = 0; g < G; g++) partial.push(partial[g] + groupArea(p.ys, p.h, g));
    run = {
      p: p, value: res.value, weights: res.weights, ref: ref, refKind: refKind, conv: conv, exactSrc: exact ? exact.src : "",
      pieces: interpolant(p.xs, p.ys), G: G, chunk: chunk, steps: Math.ceil(G / chunk), partial: partial
    };
    shown = 0;
    $("stage-fn").textContent = p.kind === "fn" ? "f(x) = " + p.src : "tabulated data";
    drawStage();
    fillTable();
    fillSummary();
    fillConvergence();
    download.disabled = false;
    var msg = "∫ ≈ " + V.fmt(res.value, 10) + " with n = " + p.n + " and h = " + V.fmt(p.h, 6) + ".";
    if (Number.isFinite(ref)) {
      var rel = Math.abs(res.value - ref) / Math.max(Math.abs(ref), 1e-12);
      msg += " Error " + V.fmt(Math.abs(res.value - ref), 3) + " against the " + (refKind === "exact" ? "exact value" : "reference") + ".";
      setStatus(msg, rel > 0.05 ? "warn" : "ok");
    } else if (p.kind === "fn") {
      setStatus(msg + " No reference could be computed: f may be singular inside the interval, so treat the answer with care.", "warn");
    } else {
      setStatus(msg, "ok");
    }
  }

  function setMode(value) {
    var fn = value === "fn";
    fnFields.hidden = !fn;
    dataFields.hidden = fn;
    form.querySelector("input[name='mode'][value='" + value + "']").checked = true;
  }

  form.addEventListener("submit", function (event) { evaluate(event); player.start(); });
  form.addEventListener("change", function (event) {
    if (event.target.name === "mode") setMode(event.target.value);
  });

  $("example").addEventListener("change", function (event) {
    var v = event.target.value;
    if (!v) return;
    var p = v.split("|");
    if (p[0] === "fn") {
      setMode("fn");
      $("fn").value = p[1]; $("a").value = p[2]; $("b").value = p[3]; $("n").value = p[4];
      $("exact").value = p[5] || "";
    } else {
      setMode("data");
      $("ys").value = p[1]; $("dx0").value = p[2]; $("dh").value = p[3];
      $("exact").value = p[4] || "";
    }
    evaluate();
    player.start();
  });

  form.addEventListener("reset", function () {
    setTimeout(function () {
      setMode("fn");
      Array.prototype.forEach.call(form.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
      evaluate();
      setStatus("");
    }, 0);
  });

  stepRange.addEventListener("input", function () { shown = Number(stepRange.value); drawStage(); });
  stepPrev.addEventListener("click", function () { if (shown > 0) { shown -= 1; drawStage(); } });
  stepNext.addEventListener("click", function () { if (run && shown < run.steps) { shown += 1; drawStage(); } });

  download.addEventListener("click", function () {
    if (!run) return;
    var p = run.p;
    var rows = [
      [R.name + ", " + (p.kind === "fn" ? "f(x) = " + p.src : "tabulated data") + ", a = " + p.a + ", b = " + p.b + ", n = " + p.n + ", h = " + p.h],
      ["i", "x[i]", "f(x[i])", "Weight (x h)", "Weight x f(x[i])"]
    ];
    p.xs.forEach(function (x, i) { rows.push([i, x, p.ys[i], run.weights[i], run.weights[i] * p.ys[i]]); });
    rows.push([]);
    rows.push(["Integral", run.value]);
    if (Number.isFinite(run.ref)) rows.push([run.refKind === "exact" ? "Exact value" : "Adaptive Simpson reference", run.ref], ["Absolute error", Math.abs(run.value - run.ref)]);
    V.downloadCSV(R.file, rows);
  });

  evaluate();
  setStatus("");
})();
