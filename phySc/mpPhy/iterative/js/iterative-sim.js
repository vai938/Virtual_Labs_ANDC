/*
 * Fixed-point iteration (iterative method) simulation.
 *
 *   x[n] = g(x[n−1])
 *
 * For a cubic p x³ + q x² + r x + s = 0 the equation is rearranged as
 *   x = cbrt(−(q x² + r x + s) / p)        (p ≠ 0)
 *   x = sqrt(−(r x + s) / q)                (p = 0, quadratic: positive root)
 *   x = −s / r                               (linear)
 * Math.cbrt is used so that negative values have a real cube root (the old
 * script used ** (1/3), which returns NaN for them). Any other g(x) can be
 * typed; it is parsed by VLab.compile, never by eval. g′ is estimated by a
 * central difference to test the convergence condition |g′| < 1.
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

  function derivative(g) {
    return function (x) {
      var h = 1e-6 * Math.max(1, Math.abs(x));
      return (g(x + h) - g(x - h)) / (2 * h);
    };
  }

  /* ---------- Build g (and f) from the form ---------- */
  function buildProblem() {
    if (mode() === "poly") {
      var c = [num("cp"), num("cq"), num("cr"), num("cs")];
      var p = c[0], q = c[1], r = c[2], s = c[3];
      if (!c.every(Number.isFinite)) throw new Error("Enter a number for every coefficient (use 0 for a missing term).");
      var f = function (x) { return ((p * x + q) * x + r) * x + s; };
      var g, gLabel;
      if (p !== 0) {
        g = function (x) { return Math.cbrt(-((q * x + r) * x + s) / p); };
        gLabel = "∛(−(" + polyLabel([0, q, r, s]).replace(/^$/, "0") + ") / " + V.fmt(p) + ")";
        $("poly-g").textContent = "Rearranged as x = ∛(−(qx² + rx + s)/p).";
      } else if (q !== 0) {
        g = function (x) { return Math.sqrt(-(r * x + s) / q); };
        gLabel = "√(−(" + polyLabel([0, 0, r, s]).replace(/^$/, "0") + ") / " + V.fmt(q) + ")";
        $("poly-g").textContent = "Quadratic: rearranged as x = √(−(rx + s)/q), which can only find a non-negative root.";
      } else if (r !== 0) {
        g = function () { return -s / r; };
        gLabel = V.fmt(-s / r);
        $("poly-g").textContent = "Linear: x = −s/r, reached in one step.";
      } else {
        throw new Error("At least one of p, q and r must be non-zero, or there is no equation to solve.");
      }
      return { g: g, f: f, gLabel: gLabel, fLabel: polyLabel(c) + " = 0" };
    }
    var gsrc = $("gfn").value.trim();
    var fsrc = $("ffn").value.trim();
    var gfn, ffn = null;
    try {
      gfn = V.compile(gsrc, ["x"]);
      $("gfn").setAttribute("aria-invalid", "false");
    } catch (err) {
      $("gfn").setAttribute("aria-invalid", "true");
      throw new Error("Could not read g(x). " + err.message);
    }
    if (fsrc) {
      try {
        ffn = V.compile(fsrc, ["x"]);
        $("ffn").setAttribute("aria-invalid", "false");
      } catch (err2) {
        $("ffn").setAttribute("aria-invalid", "true");
        throw new Error("Could not read f(x). " + err2.message);
      }
    } else {
      $("ffn").removeAttribute("aria-invalid");
    }
    return {
      g: gfn,
      f: ffn || function (x) { return x - gfn(x); },
      gLabel: gsrc,
      fLabel: fsrc ? fsrc + " = 0" : "x − g(x) = 0"
    };
  }

  /* ---------- The method ---------- */
  function iterate(g, x0, maxIter, tol) {
    var rows = [];
    var x = x0;
    var reason = "", tone = "ok", converged = false;
    for (var n = 1; n <= maxIter; n++) {
      var next = g(x);
      if (!Number.isFinite(next)) {
        reason = "g(x) is not a real number at x = " + V.fmt(x, 8) + ", so the iteration cannot continue. Choose another starting value or another rearrangement.";
        tone = "error";
        break;
      }
      var row = { n: n, x: x, next: next, step: Math.abs(next - x) };
      rows.push(row);
      if (Math.abs(next) > 1e12) { reason = "The iterates are running away to infinity: |g′| > 1 here, so this rearrangement diverges."; tone = "warn"; break; }
      var check = g(next);
      if (!Number.isFinite(check)) { reason = "g(x) is not finite at the proposed next iterate."; tone = "error"; break; }
      if (check === next || (row.step < tol && Math.abs(check - next) <= tol)) { reason = "Exact fixed point, or step and residual fell below " + V.fmt(tol) + "."; converged = true; x = next; break; }
      x = next;
    }
    if (!reason) {
      tone = "warn";
      reason = "Iteration limit reached without convergence.";
      var k = rows.length;
      if (k >= 4) {
        var a = rows[k - 1].next, b = rows[k - 2].next, c = rows[k - 3].next;
        var sc = Math.max(1, Math.abs(a));
        if (Math.abs(a - c) < 1e-9 * sc && Math.abs(a - b) > 1e-6 * sc) reason = "The values alternate between " + V.fmt(b, 6) + " and " + V.fmt(a, 6) + " for ever: |g′| = 1 at the fixed point, so the iteration neither converges nor diverges.";
      }
    }
    return { rows: rows, converged: converged, root: converged ? x : NaN, reason: reason, tone: tone };
  }

  /* ---------- Drawing ---------- */
  function drawStage() {
    if (!run) return;
    var k = shown;
    var rows = run.rows;
    var pts = [run.x0];
    for (var i = 0; i < k; i++) pts.push(rows[i].next);
    var lo, hi;
    if (view() === "zoom" && k > 0) {
      var tail = pts.slice(-3);
      lo = Math.min.apply(null, tail); hi = Math.max.apply(null, tail);
    } else {
      var finite = pts.filter(function (v) { return Number.isFinite(v) && Math.abs(v) < 1e6; });
      lo = Math.min.apply(null, finite); hi = Math.max.apply(null, finite);
    }
    var span = hi - lo || Math.max(0.5, Math.abs(lo) * 0.2);
    var x0 = lo - span * 0.35, x1 = hi + span * 0.35;
    var curve = [];
    for (var j = 0; j <= 400; j++) {
      var x = x0 + ((x1 - x0) * j) / 400;
      var y = run.g(x);
      curve.push([x, Number.isFinite(y) ? y : NaN]);
    }
    // Cobweb: (x0, 0) up to (x0, g(x0)), across to (g(x0), g(x0)), up to the curve again …
    var web = [[run.x0, Math.min(Math.max(0, x0), x1)]];
    for (var m = 0; m < k; m++) {
      var r = rows[m];
      web.push([r.x, r.next], [r.next, r.next]);
    }
    var series = [
      { name: "y = x", points: [[x0, x0], [x1, x1]], style: "line", color: "muted", width: 1.5, dashed: true },
      { name: "y = g(x)", points: curve, style: "line", color: 1 },
      { name: "Cobweb", points: web, style: "line", color: 2, width: 1.6 }
    ];
    var marks = [];
    if (k > 0) marks.push({ x: rows[k - 1].next, y: rows[k - 1].next, label: "x" + k, color: 2 });
    else marks.push({ x: run.x0, y: run.x0, label: "x0", color: 3 });
    var options = {
      label: "Cobweb diagram for x = " + run.gLabel + ", starting at x0 = " + V.fmt(run.x0),
      xLabel: "x",
      yLabel: "y",
      x: { min: x0, max: x1 },
      y: { min: x0, max: x1 },
      aspect: 0.56,
      series: series,
      marks: marks
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);

    var row = k > 0 ? rows[k - 1] : null;
    $("ro-x").textContent = row ? V.fmt(row.x, 10) : V.fmt(run.x0, 10);
    $("ro-next").textContent = row ? V.fmt(row.next, 10) : "–";
    $("ro-step").textContent = row ? V.fmt(row.step, 4) : "–";
    $("ro-slope").textContent = V.fmt(run.dg(row ? row.x : run.x0), 4);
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
      td.colSpan = 5;
      td.className = "t-left";
      var span = document.createElement("span");
      span.className = "field__hint";
      span.textContent = run ? "g(x₀) is not a real number, so there are no iterations to show." : "Run the iteration to fill the table.";
      td.appendChild(span);
      tr0.appendChild(td);
      tableBody.appendChild(tr0);
      return;
    }
    run.rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (i === run.rows.length - 1) tr.className = "is-final";
      [r.n, V.fmt(r.x, 10), V.fmt(r.next, 10), V.fmt(r.step, 4), V.fmt(run.f(r.next), 4)].forEach(function (v) { cell(tr, v); });
      tableBody.appendChild(tr);
    });
    player.sync(shown);
  }

  function fillSummary() {
    var ok = run && run.converged;
    $("sum-root").textContent = ok ? V.fmt(run.root, 10) : "–";
    $("sum-froot").textContent = ok ? V.fmt(run.f(run.root), 4) : "–";
    $("sum-slope").textContent = ok ? V.fmt(Math.abs(run.dg(run.root)), 4) : "–";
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
      label: "Base-10 logarithm of |x(n) − x(n−1)| against iteration number",
      xLabel: "Iteration n",
      yLabel: "log₁₀ |x(n) − x(n−1)|",
      aspect: 0.4,
      series: [{ name: "Step size", points: pts, style: "both", color: 1, radius: 2.6 }]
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
    var pr;
    try {
      pr = buildProblem();
    } catch (err) {
      setStatus(err.message, "error");
      clearRun();
      return;
    }
    var x0 = num("x0"), maxIter = num("iters");
    var tol = num("tol");
    if (!Number.isFinite(tol) || tol <= 0 || tol > 1) { $("tol").setAttribute("aria-invalid", "true"); setStatus("Tolerance must be greater than 0 and at most 1.", "error"); return; }
    if (!Number.isFinite(x0)) { setStatus("Enter a number for the initial guess x₀.", "error"); clearRun(); return; }
    if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 200) {
      $("iters").setAttribute("aria-invalid", "true");
      setStatus("Iterations must be a whole number from 1 to 200.", "error");
      clearRun();
      return;
    }
    var res = iterate(pr.g, x0, maxIter, tol);
    run = res;
    run.g = pr.g; run.f = pr.f; run.dg = derivative(pr.g); run.gLabel = pr.gLabel; run.fLabel = pr.fLabel; run.x0 = x0;
    $("stage-fn").textContent = "x = " + pr.gLabel;
    stepRange.max = String(res.rows.length);
    shown = 0;
    drawStage();
    fillTable();
    fillSummary();
    drawConvergence();
    download.disabled = !res.rows.length;
    if (res.converged) {
      var slope = Math.abs(run.dg(res.root));
      setStatus("Fixed point ≈ " + V.fmt(res.root, 10) + " after " + res.rows.length + " iteration" + (res.rows.length === 1 ? "" : "s") +
        ". |g′| = " + V.fmt(slope, 3) + " there, so each error shrinks by about that factor.", "ok");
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
    var p = v.split("|");
    if (p[0] === "poly") {
      setMode("poly");
      $("cp").value = p[1]; $("cq").value = p[2]; $("cr").value = p[3]; $("cs").value = p[4];
      $("x0").value = p[5];
    } else {
      setMode("fn");
      $("gfn").value = p[1];
      $("ffn").value = p[2];
      $("x0").value = p[3];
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
      ["Fixed-point iteration, x = g(x) with g(x) = " + run.gLabel + ", equation " + run.fLabel + ", x0 = " + run.x0],
      ["n", "x[n-1]", "x[n] = g(x[n-1])", "|x[n] - x[n-1]|", "f(x[n])"]
    ];
    run.rows.forEach(function (r) { rows.push([r.n, r.x, r.next, r.step, run.f(r.next)]); });
    rows.push([]);
    rows.push(["Result", run.converged ? run.root : "not converged", run.reason]);
    V.downloadCSV("iterative-method.csv", rows);
  });

  solve();
  setStatus("");
})();
