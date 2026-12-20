/*
 * Bisection method simulation.
 *
 * The root finder follows the procedure on the experiment page:
 *   c = (a + b) / 2; if f(a)·f(c) < 0 then b = c, else a = c.
 * It stops after the chosen number of iterations, when the error bound
 * (b − a) / 2 falls below the tolerance, or when f(c) is exactly zero.
 * Functions are parsed by VLab.compile, never by eval.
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
  var fnInput = $("fn");
  var stepRange = $("step-range");
  var stepPrev = $("step-prev");
  var stepNext = $("step-next");
  var stepLabel = $("step-label");
  var tableBody = $("table-body");
  var download = $("download");

  var run = null;          // result of the last successful run
  var shown = 0;
  var player = window.SimPlayer({ play: $("step-play"), prev: stepPrev, next: stepNext, range: stepRange, tbody: tableBody, noun: "iteration" });           // iteration shown on the graph (0 = starting interval)
  var stagePlot = null;
  var convPlot = null;

  function mode() {
    return form.querySelector("input[name='mode']:checked").value;
  }

  function view() {
    return document.querySelector("input[name='view']:checked").value;
  }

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

  function signed(n) {
    // coefficient formatting for the polynomial label
    return n < 0 ? " − " + V.fmt(-n, 6) : " + " + V.fmt(n, 6);
  }

  /* ---------- Build f(x) from the form ---------- */
  function buildFunction() {
    if (mode() === "poly") {
      var p = num("cp"), q = num("cq"), r = num("cr"), s = num("cs");
      if (![p, q, r, s].every(Number.isFinite)) throw new Error("Enter a number for every coefficient (use 0 for a missing term).");
      if (p === 0 && q === 0 && r === 0) throw new Error("At least one of p, q and r must be non-zero, or f(x) is a constant.");
      var terms = [[p, "x³"], [q, "x²"], [r, "x"], [s, ""]].filter(function (t) { return t[0] !== 0; });
      var label = terms
        .map(function (t, i) {
          var coef = Math.abs(t[0]) === 1 && t[1] ? "" : V.fmt(Math.abs(t[0]), 6);
          var body = coef + t[1];
          if (i === 0) return (t[0] < 0 ? "−" : "") + body;
          return (t[0] < 0 ? " − " : " + ") + body;
        })
        .join("");
      return {
        f: function (x) { return ((p * x + q) * x + r) * x + s; },
        label: label,
        csvLabel: p + "x^3" + signed(q).replace("−", "-") + "x^2" + signed(r).replace("−", "-") + "x" + signed(s).replace("−", "-")
      };
    }
    var source = fnInput.value.trim();
    var compiled;
    try {
      compiled = V.compile(source, ["x"]);
    } catch (err) {
      fnInput.setAttribute("aria-invalid", "true");
      throw new Error("Could not read the function. " + err.message);
    }
    fnInput.setAttribute("aria-invalid", "false");
    return { f: function (x) { return compiled(x); }, label: source, csvLabel: source };
  }

  /* ---------- The method ---------- */
  function bisect(f, a, b, maxIter, tol) {
    var fa = f(a);
    var fb = f(b);
    if (!Number.isFinite(fa)) throw new Error("f(a) is not a real number. Check that f is defined at a = " + V.fmt(a) + ".");
    if (!Number.isFinite(fb)) throw new Error("f(b) is not a real number. Check that f is defined at b = " + V.fmt(b) + ".");

    var start = { a: a, b: b, fa: fa, fb: fb };
    if (fa === 0) return { start: start, rows: [], root: a, froot: 0, reason: "f(a) is exactly zero, so a is a root." };
    if (fb === 0) return { start: start, rows: [], root: b, froot: 0, reason: "f(b) is exactly zero, so b is a root." };
    if ((fa > 0) === (fb > 0)) {
      var err = new Error(
        "f(a) = " + V.fmt(fa, 4) + " and f(b) = " + V.fmt(fb, 4) + " have the same sign, so this interval does not bracket a root. Try a different interval."
      );
      err.start = start;
      throw err;
    }

    var rows = [];
    var reason = "Iteration limit reached.";
    for (var i = 1; i <= maxIter; i++) {
      var c = a + (b - a) / 2;
      var fc = f(c);
      if (!Number.isFinite(fc)) {
        reason = "f(c) is not a real number at c = " + V.fmt(c) + ". The interval may contain a discontinuity.";
        break;
      }
      var errBound = (b - a) / 2;
      rows.push({ n: i, a: a, b: b, c: c, fa: fa, fb: fb, fc: fc, err: errBound });
      if (fc === 0) { reason = "f(c) is exactly zero."; break; }
      if (errBound < tol) { reason = "Error bound fell below " + V.fmt(tol) + "."; break; }
      if ((fa > 0) !== (fc > 0)) { b = c; fb = fc; }
      else { a = c; fa = fc; }
    }
    var last = rows[rows.length - 1];
    return {
      start: start,
      rows: rows,
      root: last ? last.c : NaN,
      froot: last ? last.fc : NaN,
      reason: reason
    };
  }

  /* ---------- Drawing ---------- */
  function bracketAt(k) {
    // Bracket shown at step k: k = 0 is the starting interval, k = n shows row n.
    if (!run) return null;
    if (k === 0) return { a: run.start.a, b: run.start.b, c: null, fc: null, err: (run.start.b - run.start.a) / 2 };
    var row = run.rows[k - 1];
    return { a: row.a, b: row.b, c: row.c, fc: row.fc, err: row.err };
  }

  function sample(f, x0, x1, n) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var x = x0 + ((x1 - x0) * i) / n;
      var y = f(x);
      pts.push([x, Number.isFinite(y) ? y : NaN]);
    }
    return pts;
  }

  function robustY(points) {
    // Clip the y range to the central 96% so poles do not flatten the curve.
    var ys = points.map(function (p) { return p[1]; }).filter(Number.isFinite).sort(function (x, y) { return x - y; });
    if (!ys.length) return {};
    var lo = ys[Math.floor(ys.length * 0.02)];
    var hi = ys[Math.ceil(ys.length * 0.98) - 1];
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
    var pad = (hi - lo) * 0.08 || 1;
    return { min: lo - pad, max: hi + pad };
  }

  function drawStage() {
    if (!run) return;
    var k = shown;
    var br = bracketAt(k);
    var x0, x1;
    if (view() === "bracket" && k > 0) {
      var w = br.b - br.a;
      x0 = br.a - w * 0.5;
      x1 = br.b + w * 0.5;
    } else {
      var span = run.start.b - run.start.a;
      x0 = run.start.a - span * 0.08;
      x1 = run.start.b + span * 0.08;
    }
    var curve = sample(run.f, x0, x1, 400);
    var marks = [];
    var mids = [];
    for (var i = 0; i < k; i++) {
      var r = run.rows[i];
      if (r.c >= x0 && r.c <= x1) mids.push([r.c, r.fc]);
    }
    if (br.c !== null) marks.push({ x: br.c, y: br.fc, label: "c" + k, color: 2 });

    var options = {
      label: "Graph of f(x) = " + run.label + " with the current bracket shaded",
      xLabel: "x",
      yLabel: "f(x)",
      x: { min: x0, max: x1 },
      y: robustY(curve),
      aspect: 0.56,
      series: [
        { name: "f(x)", points: curve, style: "line", color: 1 },
        { name: "Earlier midpoints", points: mids, style: "points", color: "muted", radius: 2.6 }
      ],
      bands: [{ x1: br.a, x2: br.b, color: 1 }],
      marks: marks
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);

    $("ro-bracket").textContent = "[" + V.fmt(br.a) + ", " + V.fmt(br.b) + "]";
    $("ro-c").textContent = br.c === null ? "–" : V.fmt(br.c, 8);
    $("ro-fc").textContent = br.c === null ? "–" : V.fmt(br.fc, 6);
    $("ro-err").textContent = V.fmt(br.err, 8);
    stepLabel.textContent = k === 0 ? "Start" : "Iteration " + k + " of " + run.rows.length;
    stepRange.value = String(k);
    V.syncRange(stepRange);
    stepPrev.disabled = k <= 0;
    stepNext.disabled = k >= run.rows.length;
    player.sync(k);
  }

  function drawConvergence() {
    var host = $("conv-plot");
    if (!run || !run.rows.length) {
      host.innerHTML = '<p class="sim-empty">The convergence plot appears after the first run.</p>';
      convPlot = null;
      return;
    }
    var pts = run.rows.map(function (r) { return [r.n, r.c]; });
    var options = {
      label: "Midpoint c against iteration number, converging to " + V.fmt(run.root),
      xLabel: "Iteration",
      yLabel: "c",
      aspect: 0.4,
      series: [
        { name: "Midpoint c", points: pts, style: "both", color: 1 },
        { name: "Root " + V.fmt(run.root, 6), points: [[1, run.root], [run.rows.length, run.root]], style: "line", color: 2, dashed: true, width: 1.5 }
      ]
    };
    if (convPlot) convPlot.update(options);
    else { host.innerHTML = ""; convPlot = V.plot(host, options); }
  }

  function fillTable() {
    tableBody.innerHTML = "";
    if (!run || !run.rows.length) {
      var tr = document.createElement("tr");
      tr.innerHTML = '<td colspan="8" class="t-left"><span class="field__hint">' +
        (run ? "The root was found at an end point, so no iterations were needed." : "Find a root to fill the table.") +
        "</span></td>";
      tableBody.appendChild(tr);
      return;
    }
    var frag = document.createDocumentFragment();
    run.rows.forEach(function (r, i) {
      var row = document.createElement("tr");
      if (i === run.rows.length - 1) row.className = "is-final";
      [r.n, V.fmt(r.a, 8), V.fmt(r.b, 8), V.fmt(r.c, 8), V.fmt(r.fa, 6), V.fmt(r.fb, 6), V.fmt(r.fc, 6), V.fmt(r.err, 8)].forEach(function (v) {
        var td = document.createElement("td");
        td.textContent = v;
        row.appendChild(td);
      });
      frag.appendChild(row);
    });
    tableBody.appendChild(frag);
    player.sync(shown);
  }

  function fillSummary() {
    $("sum-root").textContent = run ? V.fmt(run.root, 8) : "–";
    $("sum-froot").textContent = run ? V.fmt(run.froot, 6) : "–";
    $("sum-n").textContent = run ? String(run.rows.length) : "–";
    $("sum-why").textContent = run ? run.reason : "–";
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
    setStatus("");
    var fn;
    try {
      fn = buildFunction();
    } catch (err) {
      setStatus(err.message, "error");
      return;
    }
    var a = num("ia");
    var b = num("ib");
    var maxIter = num("iters");
    var tol = num("tol");
    if (!Number.isFinite(tol) || tol <= 0 || tol > 1) { $("tol").setAttribute("aria-invalid", "true"); setStatus("Tolerance must be greater than 0 and at most 1.", "error"); return; }
    if (!Number.isFinite(a) || !Number.isFinite(b)) { setStatus("Enter numbers for both ends of the interval.", "error"); return; }
    if (a === b) { setStatus("The two ends of the interval must be different.", "error"); return; }
    if (!Number.isInteger(maxIter) || maxIter < 1 || maxIter > 100) {
      $("iters").setAttribute("aria-invalid", "true");
      setStatus("Iterations must be a whole number from 1 to 100.", "error");
      return;
    }
    if (a > b) {
      var t = a; a = b; b = t;
      $("ia").value = String(a);
      $("ib").value = String(b);
    }

    var result;
    try {
      result = bisect(fn.f, a, b, maxIter, tol);
    } catch (err) {
      setStatus(err.message, "error");
      // Still draw the function so the student can see why the interval fails.
      run = { f: fn.f, label: fn.label, start: err.start || { a: a, b: b }, rows: [], root: NaN, froot: NaN, reason: "" };
      shown = 0;
      stepRange.max = "0";
      if (err.start) drawStage();
      run = null;
      fillTable();
      fillSummary();
      drawConvergence();
      download.disabled = true;
      return;
    }

    run = result;
    run.f = fn.f;
    run.label = fn.label;
    run.csvLabel = fn.csvLabel;
    $("stage-fn").textContent = "f(x) = " + fn.label;
    stepRange.max = String(run.rows.length);
    shown = 0;
    drawStage();
    fillTable();
    fillSummary();
    drawConvergence();
    download.disabled = !run.rows.length;

    // A sign change across a pole looks like convergence, but |f(c)| grows.
    var scale = Math.max(Math.abs(run.start.fa), Math.abs(run.start.fb));
    if (run.rows.length > 3 && Math.abs(run.froot) > scale) {
      setStatus("f(c) grows instead of shrinking, so the sign change is a discontinuity (a pole), not a root.", "warn");
    } else if (!Number.isFinite(run.root) || /not a real number/.test(run.reason)) {
      setStatus(run.reason, "error");
    } else if (/Iteration limit/.test(run.reason) && run.rows.length && run.rows[run.rows.length - 1].err >= tol) {
      setStatus("Approximation ≈ " + V.fmt(run.root, 8) + ". The tolerance was not reached; allow more iterations for more accuracy.", "warn");
    } else {
      setStatus("Root ≈ " + V.fmt(run.root, 8) + " after " + run.rows.length + " iteration" + (run.rows.length === 1 ? "" : "s") + ".", "ok");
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
      $("ia").value = parts[5]; $("ib").value = parts[6];
    } else {
      setMode("fn");
      fnInput.value = parts[1];
      $("ia").value = parts[2]; $("ib").value = parts[3];
    }
    solve();
    player.start();
  });

  form.addEventListener("reset", function () {
    // Let the browser restore the default values first.
    setTimeout(function () {
      setMode("poly");
      Array.prototype.forEach.call(form.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
      document.querySelector("input[name='view'][value='interval']").checked = true;
      solve();
      setStatus("");
    }, 0);
  });

  document.addEventListener("change", function (event) {
    if (event.target.name === "view") drawStage();
  });

  stepRange.addEventListener("input", function () {
    shown = Number(stepRange.value);
    drawStage();
  });
  stepPrev.addEventListener("click", function () {
    if (shown > 0) { shown -= 1; drawStage(); }
  });
  stepNext.addEventListener("click", function () {
    if (run && shown < run.rows.length) { shown += 1; drawStage(); }
  });

  download.addEventListener("click", function () {
    if (!run || !run.rows.length) return;
    var rows = [
      ["Bisection method, f(x) = " + run.csvLabel],
      ["Iteration", "a", "b", "c", "f(a)", "f(b)", "f(c)", "Error bound (b-a)/2"]
    ];
    run.rows.forEach(function (r) {
      rows.push([r.n, r.a, r.b, r.c, r.fa, r.fb, r.fc, r.err]);
    });
    rows.push([]);
    rows.push(["Root", run.root]);
    V.downloadCSV("bisection-method.csv", rows);
  });

  // Show the worked example from the experiment page straight away.
  solve();
  setStatus("");
})();
