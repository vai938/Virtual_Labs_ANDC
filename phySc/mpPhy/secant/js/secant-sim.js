/*
 * Secant method simulation.
 *
 *   x[n+1] = x[n] − f(x[n]) (x[n−1] − x[n]) / (f(x[n−1]) − f(x[n]))
 *
 * Starts from two values that need not bracket the root. Stops when
 * |x[n+1] − x[n]| falls below the tolerance, when f(x[n]) is exactly zero,
 * when f(x[n−1]) = f(x[n]) (a horizontal chord), when the values run away,
 * or at the iteration limit. Functions are parsed by VLab.compile, never eval.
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
    return terms.map(function (t, i) {
      var coef = Math.abs(t[0]) === 1 && t[1] ? "" : V.fmt(Math.abs(t[0]), 6);
      if (i === 0) return (t[0] < 0 ? "−" : "") + coef + t[1];
      return (t[0] < 0 ? " − " : " + ") + coef + t[1];
    }).join("");
  }

  function buildFunction() {
    if (mode() === "poly") {
      var c = [num("cp"), num("cq"), num("cr"), num("cs")];
      if (!c.every(Number.isFinite)) throw new Error("Enter a number for every coefficient (use 0 for a missing term).");
      if (c[0] === 0 && c[1] === 0 && c[2] === 0) throw new Error("At least one of p, q and r must be non-zero, or f(x) is a constant.");
      return { f: function (x) { return ((c[0] * x + c[1]) * x + c[2]) * x + c[3]; }, label: polyLabel(c) };
    }
    var src = $("fn").value.trim();
    try {
      var f = V.compile(src, ["x"]);
      $("fn").setAttribute("aria-invalid", "false");
      return { f: f, label: src };
    } catch (err) {
      $("fn").setAttribute("aria-invalid", "true");
      throw new Error("Could not read f(x). " + err.message);
    }
  }

  /* ---------- The method ---------- */
  function secant(f, a, b, maxIter, tol) {
    var rows = [];
    var xPrev = a, x = b;
    var fPrev = f(a), fx = f(b);
    var residualScale = Math.max(1, Math.abs(fPrev), Math.abs(fx));
    var reason = "", tone = "ok", converged = false, root = NaN;
    if (!Number.isFinite(fPrev)) return { rows: rows, converged: false, reason: "f(x₀) is not a real number at x₀ = " + V.fmt(a) + ".", tone: "error", root: NaN };
    if (!Number.isFinite(fx)) return { rows: rows, converged: false, reason: "f(x₁) is not a real number at x₁ = " + V.fmt(b) + ".", tone: "error", root: NaN };
    if (fPrev === 0) return { rows: rows, converged: true, reason: "f(x₀) is exactly zero, so x₀ is a root.", tone: "ok", root: a };
    for (var n = 1; n <= maxIter; n++) {
      if (fx === 0) { reason = "f(x) is exactly zero."; converged = true; root = x; break; }
      if (fx === fPrev) {
        reason = "f(x" + (n - 1) + ") = f(x" + n + "), so the secant line is horizontal and never meets the axis. Choose other starting values.";
        tone = "error";
        break;
      }
      var slope = (fx - fPrev) / (x - xPrev);
      var next = x - fx * (xPrev - x) / (fPrev - fx);
      var row = { n: n, xPrev: xPrev, x: x, fPrev: fPrev, fx: fx, slope: slope, next: next, step: Math.abs(next - x) };
      if (!Number.isFinite(next) || Math.abs(next) > 1e12) {
        rows.push(row);
        reason = "The iterates are running away to infinity, so the method diverges from these starting values.";
        tone = "warn";
        break;
      }
      rows.push(row);
      var fNext = f(next);
      if (!Number.isFinite(fNext)) { reason = "f(x) is not a real number at x = " + V.fmt(next, 8) + "."; tone = "error"; break; }
      if (fNext === 0 || (row.step < tol && Math.abs(fNext) <= tol * residualScale)) { reason = "Zero residual, or step and scaled residual fell below " + V.fmt(tol) + "."; converged = true; root = next; break; }
      xPrev = x; fPrev = fx;
      x = next; fx = fNext;
    }
    if (!reason) { reason = "Iteration limit reached without convergence. The function may have no real root near the starting values."; tone = "warn"; }
    return { rows: rows, converged: converged, reason: reason, tone: tone, root: root };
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
    var x0, x1;
    if (view() === "step" && k > 0) {
      var c = rows[k - 1];
      var lo0 = Math.min(c.xPrev, c.x, c.next), hi0 = Math.max(c.xPrev, c.x, c.next);
      var w = hi0 - lo0 || Math.max(1e-6, Math.abs(c.x) * 1e-3);
      x0 = lo0 - w * 0.2; x1 = hi0 + w * 0.2;
    } else {
      var xs = [run.a, run.b];
      for (var i = 0; i < k; i++) xs.push(rows[i].next);
      xs = xs.filter(Number.isFinite);
      var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs);
      var span = hi - lo || Math.max(1, Math.abs(lo));
      x0 = lo - span * 0.15; x1 = hi + span * 0.15;
    }
    var curve = sample(run.f, x0, x1, 400);
    var series = [{ name: "f(x)", points: curve, style: "line", color: 1 }];
    var older = [];
    for (var j = 0; j < k - 1; j++) {
      var r = rows[j];
      older.push([r.xPrev, r.fPrev], [r.next, 0], [NaN, NaN]);
    }
    if (older.length) series.push({ name: "Earlier secants", points: older, style: "line", color: "muted", width: 1.2 });
    var marks = [];
    if (k > 0) {
      var cur = rows[k - 1];
      // The chord through both points, extended to where it meets the axis.
      var ends = [[cur.xPrev, cur.fPrev], [cur.x, cur.fx], [cur.next, 0]].sort(function (p, q) { return p[0] - q[0]; });
      series.push({ name: "Secant " + k, points: [ends[0], ends[2]], style: "line", color: 2, width: 2 });
      series.push({ points: [[cur.next, 0], [cur.next, run.f(cur.next)]], style: "line", color: 2, dashed: true, width: 1.2 });
      series.push({ points: [[cur.xPrev, cur.fPrev], [cur.x, cur.fx]], style: "points", color: 3, radius: 4 });
      marks.push({ x: cur.next, y: 0, label: "x" + (k + 1), color: 2 });
    } else {
      series.push({ points: [[run.a, run.f(run.a)], [run.b, run.f(run.b)]], style: "points", color: 3, radius: 4 });
    }
    var options = {
      label: "Graph of f(x) = " + run.label + " with the secant lines",
      xLabel: "x",
      yLabel: "f(x)",
      x: { min: x0, max: x1 },
      y: robustY(curve, [0]),
      aspect: 0.56,
      series: series,
      marks: marks
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);

    var row = k > 0 ? rows[k - 1] : null;
    $("ro-x").textContent = row ? V.fmt(row.xPrev, 8) + ", " + V.fmt(row.x, 8) : V.fmt(run.a, 8) + ", " + V.fmt(run.b, 8);
    $("ro-f").textContent = row ? V.fmt(row.fx, 6) : V.fmt(run.f(run.b), 6);
    $("ro-d").textContent = row ? V.fmt(row.slope, 6) : "–";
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

  function fillTable() {
    tableBody.innerHTML = "";
    if (!run || !run.rows.length) {
      var tr0 = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 7;
      td.className = "t-left";
      var span = document.createElement("span");
      span.className = "field__hint";
      span.textContent = run ? "No iteration could be completed from these starting values." : "Find a root to fill the table.";
      td.appendChild(span);
      tr0.appendChild(td);
      tableBody.appendChild(tr0);
      return;
    }
    run.rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (i === run.rows.length - 1) tr.className = "is-final";
      [r.n, V.fmt(r.xPrev, 10), V.fmt(r.x, 10), V.fmt(r.fPrev, 6), V.fmt(r.fx, 6), V.fmt(r.next, 10), V.fmt(r.step, 4)].forEach(function (v) { cell(tr, v); });
      tableBody.appendChild(tr);
    });
    player.sync(shown);
  }

  function fillSummary() {
    var ok = run && run.converged;
    $("sum-root").textContent = ok ? V.fmt(run.root, 10) : "–";
    $("sum-froot").textContent = ok ? V.fmt(run.f(run.root), 4) : "–";
    $("sum-n").textContent = run ? String(run.rows.length) : "–";
    $("sum-why").textContent = run ? run.reason : "–";
  }

  function drawConvergence() {
    var host = $("conv-plot");
    var pts = run ? run.rows.filter(function (r) { return r.step > 0 && Number.isFinite(r.step); })
      .map(function (r) { return [r.n, Math.log10(r.step)]; }) : [];
    if (pts.length < 2) {
      host.innerHTML = '<p class="sim-empty">' + (run ? "Too few iterations to plot." : "The convergence plot appears after the first run.") + "</p>";
      convPlot = null;
      return;
    }
    var options = {
      label: "Base-10 logarithm of the step size |x(n+1) − x(n)| against iteration number",
      xLabel: "Iteration",
      yLabel: "log₁₀ |x(n+1) − x(n)|",
      aspect: 0.4,
      series: [{ name: "Step size", points: pts, style: "both", color: 1 }]
    };
    if (convPlot) convPlot.update(options);
    else { host.innerHTML = ""; convPlot = V.plot(host, options); }
  }

  function clearRun() {
    player.stop();
    stepRange.value = "0";
    stepPrev.disabled = true;
    stepNext.disabled = true;
    stepLabel.textContent = "Start";
    if (stagePlot) stagePlot.update({ series: [], label: "Set up a valid problem to begin" });
    Array.prototype.forEach.call(document.querySelectorAll('[id^="ro-"]'), function (element) { element.textContent = "–"; });
    run = null;
    stepRange.max = "0";
    fillTable(); fillSummary(); drawConvergence();
    download.disabled = true;
  }

  /* ---------- Events ---------- */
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
      clearRun();
      return;
    }
    var a = num("x0"), b = num("x1"), maxIter = num("iters");
    var tol = num("tol");
    if (!Number.isFinite(tol) || tol <= 0 || tol > 1) { $("tol").setAttribute("aria-invalid", "true"); setStatus("Tolerance must be greater than 0 and at most 1.", "error"); return; }
    if (!Number.isFinite(a) || !Number.isFinite(b)) { setStatus("Enter numbers for both starting values.", "error"); clearRun(); return; }
    if (a === b) { $("x1").setAttribute("aria-invalid", "true"); setStatus("The two starting values must be different.", "error"); clearRun(); return; }
    if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 100) {
      $("iters").setAttribute("aria-invalid", "true");
      setStatus("Iterations must be a whole number from 1 to 100.", "error");
      clearRun();
      return;
    }
    var res = secant(fn.f, a, b, maxIter, tol);
    run = res;
    run.f = fn.f; run.label = fn.label; run.a = a; run.b = b;
    $("stage-fn").textContent = "f(x) = " + fn.label;
    stepRange.max = String(res.rows.length);
    shown = 0;
    drawStage();
    fillTable();
    fillSummary();
    drawConvergence();
    download.disabled = !res.rows.length;
    if (res.converged) setStatus("Root ≈ " + V.fmt(res.root, 10) + " after " + res.rows.length + " iteration" + (res.rows.length === 1 ? "" : "s") + ".", "ok");
    else setStatus(res.reason, res.tone);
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
    var p = v.split("|");
    if (p[0] === "poly") {
      setMode("poly");
      $("cp").value = p[1]; $("cq").value = p[2]; $("cr").value = p[3]; $("cs").value = p[4];
      $("x0").value = p[5]; $("x1").value = p[6];
    } else {
      setMode("fn");
      $("fn").value = p[1];
      $("x0").value = p[2]; $("x1").value = p[3];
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
      ["Secant method, f(x) = " + run.label + ", x0 = " + run.a + ", x1 = " + run.b],
      ["Iteration", "x[n-1]", "x[n]", "f(x[n-1])", "f(x[n])", "x[n+1]", "|x[n+1] - x[n]|"]
    ];
    run.rows.forEach(function (r) { rows.push([r.n, r.xPrev, r.x, r.fPrev, r.fx, r.next, r.step]); });
    rows.push([]);
    rows.push(["Result", run.converged ? run.root : "not converged", run.reason]);
    V.downloadCSV("secant-method.csv", rows);
  });

  solve();
  setStatus("");
})();
