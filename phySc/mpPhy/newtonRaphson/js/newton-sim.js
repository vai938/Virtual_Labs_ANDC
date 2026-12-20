/*
 * Newton-Raphson method simulation.
 *
 *   x[n+1] = x[n] − f(x[n]) / f'(x[n])
 *
 * The derivative is exact for the cubic, typed by the student, or estimated
 * by a central difference. The iteration stops when |x[n+1] − x[n]| falls
 * below the tolerance, when f(x[n]) is exactly zero, when f'(x[n]) is zero,
 * when the values run away, or at the iteration limit (with a check for a
 * repeating cycle). Functions are parsed by VLab.compile, never by eval.
 *
 * The application finds the secondary maxima of single-slit Fraunhofer
 * diffraction, the roots of x cos x − sin x = 0 (that is, x = tan x), and
 * their relative intensity (sin x / x)².
 */
(function () {
  "use strict";

  var V = Object.create(window.VLab);
  V.compile = function (source, variables) {
    if (String(source).length > 500) throw new Error("Keep expressions within 500 characters.");
    return window.VLab.compile(source, variables);
  };
  var $ = function (id) { return document.getElementById(id); };

  var form = $("setup");
  var status = $("status");
  var polyFields = $("poly-fields");
  var fnFields = $("fn-fields");
  var stepRange = $("step-range");
  var stepPrev = $("step-prev");
  var stepNext = $("step-next");
  var stepLabel = $("step-label");
  var tableBody = $("table-body");
  var download = $("download");

  var run = null;
  var shown = 0;
  var player = window.SimPlayer({ play: $("step-play"), prev: stepPrev, next: stepNext, range: stepRange, tbody: tableBody, noun: "iteration" });
  var stagePlot = null;
  var convPlot = null;
  var appPlot = null;
  var appRows = null;

  function mode() { return form.querySelector("input[name='mode']:checked").value; }
  function view() { return document.querySelector("input[name='view']:checked").value; }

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

  function polyLabel(c) {
    var terms = [[c[0], "x³"], [c[1], "x²"], [c[2], "x"], [c[3], ""]].filter(function (t) { return t[0] !== 0; });
    if (!terms.length) return "0";
    return terms.map(function (t, i) {
      var coef = Math.abs(t[0]) === 1 && t[1] ? "" : V.fmt(Math.abs(t[0]), 6);
      if (i === 0) return (t[0] < 0 ? "−" : "") + coef + t[1];
      return (t[0] < 0 ? " − " : " + ") + coef + t[1];
    }).join("");
  }

  function numericDerivative(f) {
    return function (x) {
      var h = 1e-6 * Math.max(1, Math.abs(x));
      return (f(x + h) - f(x - h)) / (2 * h);
    };
  }

  /* ---------- Build f and f' from the form ---------- */
  function buildFunction() {
    if (mode() === "poly") {
      var c = [num("cp"), num("cq"), num("cr"), num("cs")];
      if (!c.every(Number.isFinite)) throw new Error("Enter a number for every coefficient (use 0 for a missing term).");
      if (c[0] === 0 && c[1] === 0 && c[2] === 0) throw new Error("At least one of p, q and r must be non-zero, or f(x) is a constant.");
      return {
        f: function (x) { return ((c[0] * x + c[1]) * x + c[2]) * x + c[3]; },
        d: function (x) { return (3 * c[0] * x + 2 * c[1]) * x + c[2]; },
        label: polyLabel(c),
        dLabel: "exact",
        numeric: false
      };
    }
    var f, d = null;
    var src = $("fn").value.trim();
    var dsrc = $("dfn").value.trim();
    try {
      f = V.compile(src, ["x"]);
      $("fn").setAttribute("aria-invalid", "false");
    } catch (err) {
      $("fn").setAttribute("aria-invalid", "true");
      throw new Error("Could not read f(x). " + err.message);
    }
    if (dsrc) {
      try {
        d = V.compile(dsrc, ["x"]);
        $("dfn").setAttribute("aria-invalid", "false");
      } catch (err2) {
        $("dfn").setAttribute("aria-invalid", "true");
        throw new Error("Could not read f′(x). " + err2.message);
      }
    } else {
      $("dfn").removeAttribute("aria-invalid");
    }
    return { f: f, d: d || numericDerivative(f), label: src, dLabel: dsrc || "central difference", numeric: !d };
  }

  /* ---------- The method ---------- */
  function newton(f, d, x0, maxIter, tol) {
    var rows = [];
    var x = x0;
    var residualScale = Math.max(1, Math.abs(f(x0)));
    var reason = "";
    var tone = "ok";
    var converged = false;
    for (var n = 0; n < maxIter; n++) {
      var fx = f(x);
      if (!Number.isFinite(fx)) { reason = "f(x) is not a real number at x = " + V.fmt(x, 8) + "."; tone = "error"; break; }
      if (fx === 0) { reason = "f(x) is exactly zero."; converged = true; break; }
      var dx = d(x);
      if (!Number.isFinite(dx)) { reason = "f′(x) is not a real number at x = " + V.fmt(x, 8) + "."; tone = "error"; break; }
      if (dx === 0) { reason = "f′(x" + n + ") = 0: the tangent is horizontal and never meets the axis. Choose another starting value."; tone = "error"; break; }
      var next = x - fx / dx;
      if (!Number.isFinite(next) || Math.abs(next) > 1e12) {
        rows.push({ n: n, x: x, fx: fx, dx: dx, next: next, step: Math.abs(next - x) });
        reason = "The iterates are running away to infinity, so the method diverges from this start.";
        tone = "warn";
        break;
      }
      rows.push({ n: n, x: x, fx: fx, dx: dx, next: next, step: Math.abs(next - x) });
      var fNext = f(next);
      if (!Number.isFinite(fNext)) { reason = "f(x) is not a real number at the proposed next iterate."; tone = "error"; break; }
      if (fNext === 0 || (Math.abs(next - x) < tol && Math.abs(fNext) <= tol * residualScale)) { reason = "Zero residual, or step and scaled residual fell below " + V.fmt(tol) + "."; converged = true; x = next; break; }
      x = next;
    }
    if (!reason) {
      tone = "warn";
      reason = "Iteration limit reached without convergence.";
      var k = rows.length;
      if (k >= 4) {
        var a = rows[k - 1].next, b = rows[k - 2].next, c = rows[k - 3].next;
        var scale = Math.max(1, Math.abs(a));
        if (Math.abs(a - c) < 1e-9 * scale && Math.abs(a - b) > 1e-6 * scale) reason = "The values repeat in a cycle (" + V.fmt(b, 6) + ", " + V.fmt(a, 6) + ", …), so the method will never converge from this start.";
        else {
          var growing = rows.slice(-4).every(function (r, i, arr) { return i === 0 || Math.abs(r.next) > Math.abs(arr[i - 1].next); });
          if (growing && Math.abs(a) > 1e3 * Math.max(1, Math.abs(x0))) reason = "The iterates keep growing, so the method diverges from this start.";
        }
      }
    }
    var root = converged || !rows.length ? x : rows[rows.length - 1].next;
    return { rows: rows, root: root, froot: f(root), converged: converged, reason: reason, tone: tone };
  }

  /* ---------- Drawing ---------- */
  function sample(f, x0, x1, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var x = x0 + ((x1 - x0) * i) / n;
      var y = f(x);
      pts.push([x, Number.isFinite(y) ? y : NaN]);
    }
    return pts;
  }

  function robustY(points, extra) {
    var ys = points.map(function (p) { return p[1]; }).concat(extra || []).filter(Number.isFinite).sort(function (a, b) { return a - b; });
    if (!ys.length) return {};
    var lo = Math.min(ys[Math.floor(ys.length * 0.02)], 0);
    var hi = Math.max(ys[Math.ceil(ys.length * 0.98) - 1], 0);
    var pad = (hi - lo) * 0.08 || 1;
    return { min: lo - pad, max: hi + pad };
  }

  function drawStage() {
    if (!run) return;
    var k = shown;
    var rows = run.rows;
    var xs = [run.x0];
    for (var i = 0; i < k; i++) xs.push(rows[i].next);
    var x0, x1;
    if (view() === "step" && k > 0) {
      var r0 = rows[k - 1];
      var w = Math.abs(r0.next - r0.x) || Math.max(1e-6, Math.abs(r0.x) * 1e-3);
      x0 = Math.min(r0.x, r0.next) - w * 0.6;
      x1 = Math.max(r0.x, r0.next) + w * 0.6;
    } else {
      var finite = xs.filter(Number.isFinite);
      var lo = Math.min.apply(null, finite), hi = Math.max.apply(null, finite);
      var span = hi - lo || Math.max(1, Math.abs(lo));
      x0 = lo - span * 0.15;
      x1 = hi + span * 0.15;
    }
    var curve = sample(run.f, x0, x1, 400);
    var series = [{ name: "f(x)", points: curve, style: "line", color: 1 }];
    var older = [];
    for (var j = 0; j < k; j++) {
      var r = rows[j];
      var seg = [[r.x, r.fx], [r.next, 0], [NaN, NaN]];
      if (j < k - 1) older.push.apply(older, seg.concat([[r.next, 0], [r.next, run.f(r.next)], [NaN, NaN]]));
    }
    if (older.length) series.push({ name: "Earlier tangents", points: older, style: "line", color: "muted", width: 1.2 });
    var marks = [];
    if (k > 0) {
      var cur = rows[k - 1];
      series.push({ name: "Tangent at x" + (k - 1), points: [[cur.x, cur.fx], [cur.next, 0]], style: "line", color: 2, width: 2 });
      series.push({ points: [[cur.next, 0], [cur.next, run.f(cur.next)]], style: "line", color: 2, dashed: true, width: 1.2 });
      marks.push({ x: cur.x, y: cur.fx, label: "x" + (k - 1), color: 3 });
      marks.push({ x: cur.next, y: 0, label: "x" + k, color: 2 });
    } else {
      marks.push({ x: run.x0, y: run.f(run.x0), label: "x0", color: 3 });
    }
    var options = {
      label: "Graph of f(x) = " + run.label + " with the Newton-Raphson tangent lines",
      xLabel: "x",
      yLabel: "f(x)",
      x: { min: x0, max: x1 },
      y: robustY(curve, marks.map(function (m) { return m.y; })),
      aspect: 0.56,
      series: series,
      marks: marks
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);

    var row = k > 0 ? rows[k - 1] : null;
    $("ro-x").textContent = row ? V.fmt(row.x, 10) : V.fmt(run.x0, 10);
    $("ro-f").textContent = row ? V.fmt(row.fx, 6) : V.fmt(run.f(run.x0), 6);
    $("ro-d").textContent = row ? V.fmt(row.dx, 6) : V.fmt(run.d(run.x0), 6);
    $("ro-next").textContent = row ? V.fmt(row.next, 10) : "–";
    stepLabel.textContent = k === 0 ? "Start" : "Iteration " + k + " of " + rows.length;
    stepRange.value = String(k);
    V.syncRange(stepRange);
    stepPrev.disabled = k <= 0;
    stepNext.disabled = k >= rows.length;
    player.sync(k);
  }

  function cell(tr, text) {
    var td = document.createElement("td");
    td.textContent = text;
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
    if (!run || !run.rows.length) {
      emptyRow(tableBody, 6, run ? "No iteration could be completed from this starting value." : "Find a root to fill the table.");
      return;
    }
    tableBody.innerHTML = "";
    run.rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (i === run.rows.length - 1) tr.className = "is-final";
      [r.n, V.fmt(r.x, 10), V.fmt(r.fx, 6), V.fmt(r.dx, 6), V.fmt(r.next, 10), V.fmt(r.step, 4)].forEach(function (v) { cell(tr, v); });
      tableBody.appendChild(tr);
    });
    player.sync(shown);
  }

  function fillSummary() {
    var ok = run && run.converged;
    $("sum-root").textContent = ok ? V.fmt(run.root, 10) : "–";
    $("sum-froot").textContent = ok ? V.fmt(run.froot, 4) : "–";
    $("sum-n").textContent = run ? String(run.rows.length) : "–";
    $("sum-why").textContent = run ? run.reason : "–";
  }

  function drawConvergence() {
    var host = $("conv-plot");
    var pts = run ? run.rows.filter(function (r) { return r.step > 0 && Number.isFinite(r.step); })
      .map(function (r) { return [r.n + 1, Math.log10(r.step)]; }) : [];
    if (pts.length < 2) {
      host.innerHTML = '<p class="sim-empty">' + (run ? "Too few iterations to plot." : "The convergence plot appears after the first run.") + "</p>";
      convPlot = null;
      return;
    }
    var options = {
      label: "Base-10 logarithm of the step size |x(n+1) − x(n)| against iteration number",
      xLabel: "Iteration n + 1",
      yLabel: "log₁₀ |x(n+1) − x(n)|",
      aspect: 0.4,
      series: [{ name: "Step size", points: pts, style: "both", color: 1 }]
    };
    if (convPlot) convPlot.update(options);
    else { host.innerHTML = ""; convPlot = V.plot(host, options); }
  }

  /* ---------- Events ---------- */
  function clearRun() {
    player.stop();
    run = null;
    shown = 0;
    stepRange.max = "0";
    stepRange.value = "0";
    stepPrev.disabled = true;
    stepNext.disabled = true;
    stepLabel.textContent = "Start";
    if (stagePlot) stagePlot.update({ series: [], label: "Set up a valid problem to begin" });
    Array.prototype.forEach.call(document.querySelectorAll('[id^="ro-"]'), function (element) { element.textContent = "–"; });
    fillTable(); fillSummary(); drawConvergence();
    download.disabled = true;
    player.sync(0);
  }

  function solve(event) {
    if (event) event.preventDefault();
    clearRun();
    player.stop();
    setStatus("");
    var fn;
    try {
      fn = buildFunction();
    } catch (err) {
      setStatus(err.message, "error");
      run = null; fillTable(); fillSummary(); drawConvergence(); download.disabled = true;
      return;
    }
    var x0 = num("x0");
    var maxIter = num("iters");
    var tol = num("tol");
    if (!Number.isFinite(tol) || tol <= 0 || tol > 1) { $("tol").setAttribute("aria-invalid", "true"); setStatus("Tolerance must be greater than 0 and at most 1.", "error"); return; }
    if (!Number.isFinite(x0)) { setStatus("Enter a number for the initial guess x₀.", "error"); return; }
    if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 100) {
      $("iters").setAttribute("aria-invalid", "true");
      setStatus("Iterations must be a whole number from 1 to 100.", "error");
      return;
    }
    var res = newton(fn.f, fn.d, x0, maxIter, tol);
    run = res;
    run.f = fn.f; run.d = fn.d; run.label = fn.label; run.dLabel = fn.dLabel; run.x0 = x0; run.numeric = fn.numeric;
    $("stage-fn").textContent = "f(x) = " + fn.label;
    stepRange.max = String(res.rows.length);
    shown = 0;
    drawStage();
    fillTable();
    fillSummary();
    drawConvergence();
    download.disabled = !res.rows.length;
    if (res.converged) {
      var msg = "Root ≈ " + V.fmt(res.root, 10) + " after " + res.rows.length + " iteration" + (res.rows.length === 1 ? "" : "s") + ".";
      // Linear convergence (ratio of successive steps near a constant) points to a multiple root.
      var r = res.rows;
      if (r.length >= 6) {
        var q1 = r[r.length - 3].step / r[r.length - 4].step;
        var q2 = r[r.length - 2].step / r[r.length - 3].step;
        if (q1 > 0.2 && q1 < 0.9 && Math.abs(q1 - q2) < 0.1) msg += " Convergence was only linear (each step about " + V.fmt(q2, 2) + " of the last), a sign of a multiple root.";
      }
      setStatus(msg, "ok");
    } else {
      setStatus(res.reason, res.tone);
    }
  }

  function setMode(value) {
    var poly = value === "poly";
    polyFields.hidden = !poly;
    fnFields.hidden = poly;
    form.querySelector("input[name='mode'][value='" + value + "']").checked = true;
  }

  form.addEventListener("submit", function (event) { solve(event); player.start(); });
  form.addEventListener("change", function (event) {
    if (event.target.name === "mode") setMode(event.target.value);
  });

  $("example").addEventListener("change", function (event) {
    var v = event.target.value;
    if (!v) return;
    var parts = v.split("|");
    if (parts[0] === "poly") {
      setMode("poly");
      $("cp").value = parts[1]; $("cq").value = parts[2]; $("cr").value = parts[3]; $("cs").value = parts[4];
      $("x0").value = parts[5];
    } else {
      setMode("fn");
      $("fn").value = parts[1];
      $("dfn").value = parts[2];
      $("x0").value = parts[3];
    }
    solve();
    player.start();
  });

  form.addEventListener("reset", function () {
    setTimeout(function () {
      setMode("poly");
      Array.prototype.forEach.call(form.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
      document.querySelector("input[name='view'][value='all']").checked = true;
      solve();
      setStatus("");
    }, 0);
  });

  document.addEventListener("change", function (event) {
    if (event.target.name === "view") drawStage();
  });

  stepRange.addEventListener("input", function () { shown = Number(stepRange.value); drawStage(); });
  stepPrev.addEventListener("click", function () { if (shown > 0) { shown -= 1; drawStage(); } });
  stepNext.addEventListener("click", function () { if (run && shown < run.rows.length) { shown += 1; drawStage(); } });

  download.addEventListener("click", function () {
    if (!run || !run.rows.length) return;
    var rows = [
      ["Newton-Raphson method, f(x) = " + run.label + ", f'(x): " + run.dLabel + ", x0 = " + run.x0],
      ["n", "x[n]", "f(x[n])", "f'(x[n])", "x[n+1]", "|x[n+1] - x[n]|"]
    ];
    run.rows.forEach(function (r) { rows.push([r.n, r.x, r.fx, r.dx, r.next, r.step]); });
    rows.push([]);
    rows.push(["Result", run.converged ? run.root : "not converged", run.reason]);
    V.downloadCSV("newton-raphson-method.csv", rows);
  });

  /* ---------- Application: single-slit diffraction ---------- */
  function slitMaxima(count) {
    var h = function (x) { return x * Math.cos(x) - Math.sin(x); };
    var dh = function (x) { return -x * Math.sin(x); };
    var out = [];
    for (var m = 1; m <= count; m++) {
      var start = (m + 0.5) * Math.PI - 0.1;
      var res = newton(h, dh, start, 50, 1e-12);
      var x = res.root;
      out.push({ m: m, start: start, x: x, iters: res.rows.length, I: Math.pow(Math.sin(x) / x, 2), ok: res.converged });
    }
    return out;
  }

  function intensity(x) {
    if (Math.abs(x) < 1e-9) return 1;
    var s = Math.sin(x) / x;
    return s * s;
  }

  function runApplication(event) {
    if (event) event.preventDefault();
    var count = Number($("app-count").value);
    appRows = slitMaxima(count);
    var body = $("app-body");
    body.innerHTML = "";
    var central = document.createElement("tr");
    ["0", "–", "0", "–", "1"].forEach(function (v) { cell(central, v); });
    body.appendChild(central);
    appRows.forEach(function (r) {
      var tr = document.createElement("tr");
      [r.m, V.fmt(r.start, 6), V.fmt(r.x, 8), r.iters, V.fmt(r.I, 6)].forEach(function (v) { cell(tr, v); });
      body.appendChild(tr);
    });
    var lim = (count + 1) * Math.PI;
    var curve = sample(intensity, -lim, lim, 1600);
    var peaks = [];
    appRows.forEach(function (r) { peaks.push([r.x, r.I], [-r.x, r.I]); });
    var top = appRows.length ? appRows[0].I * 1.25 : 1;
    var options = {
      label: "Relative intensity (sin x / x) squared from −" + V.fmt(lim, 3) + " to " + V.fmt(lim, 3) + ", vertical axis cut at " + V.fmt(top, 3) + " to show the secondary maxima",
      xLabel: "x = πa sin θ / λ",
      yLabel: "I / I₀",
      x: { min: -lim, max: lim },
      y: { min: 0, max: top },
      aspect: 0.62,
      series: [
        { name: "(sin x / x)²", points: curve, style: "line", color: 1 },
        { name: "Maxima found", points: peaks, style: "points", color: 2, radius: 3.6 }
      ],
      marks: appRows.length ? [{ x: appRows[0].x, y: appRows[0].I, label: V.fmt(appRows[0].I, 4), color: 2 }] : []
    };
    var host = $("app-plot");
    if (appPlot) appPlot.update(options);
    else { host.innerHTML = ""; appPlot = V.plot(host, options); }
    $("app-download").disabled = false;
  }

  $("app-form").addEventListener("submit", runApplication);
  $("app-download").addEventListener("click", function () {
    if (!appRows) return;
    var rows = [["Single-slit diffraction maxima: roots of x cos x - sin x = 0 by Newton-Raphson"], ["m", "Start", "Root x", "Iterations", "I/I0 = (sin x / x)^2"], [0, "", 0, "", 1]];
    appRows.forEach(function (r) { rows.push([r.m, r.start, r.x, r.iters, r.I]); });
    V.downloadCSV("single-slit-maxima.csv", rows);
  });

  solve();
  setStatus("");
  runApplication();
})();
