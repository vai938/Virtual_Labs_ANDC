/*
 * Euler and modified Euler ODE solver.
 *
 * Solves y' = f(x, y), y(x0) = y0 on [x0, xEnd] with n equal steps.
 *   Euler:          y[i+1] = y[i] + h f(x[i], y[i])
 *   Modified Euler: predictor y* = y[i] + h f(x[i], y[i])
 *                   corrector y[i+1] = y[i] + h/2 [f(x[i], y[i]) + f(x[i+1], y*)]
 *                   (the corrector may be repeated, feeding each result back in)
 * The answer is compared with the exact solution when the student gives one,
 * otherwise with a classical fourth-order Runge–Kutta solution using at least
 * 2000 steps. Functions are parsed by VLab.compile, never by eval.
 *
 * The same file drives both experiments; METHOD selects the scheme.
 */
(function () {
  "use strict";

  var METHOD = "euler";

  var V = Object.create(window.VLab);
  V.compile = function (source, variables) {
    if (String(source).length > 500) throw new Error("Keep expressions within 500 characters.");
    return window.VLab.compile(source, variables);
  };
  var $ = function (id) { return document.getElementById(id); };
  var HEUN = METHOD === "heun";
  var ORDER = HEUN ? 2 : 1;
  var NAME = HEUN ? "Modified Euler" : "Euler";
  var LIMIT = 1e12;            // treat |y| beyond this as a blow-up

  var form = $("setup");
  var status = $("status");
  var stepRange = $("step-range");
  var stepPrev = $("step-prev");
  var stepNext = $("step-next");
  var stepLabel = $("step-label");
  var tableBody = $("table-body");
  var convBody = $("conv-body");
  var download = $("download");

  var run = null;
  var shown = 0;
  var player = window.SimPlayer({ play: $("step-play"), prev: stepPrev, next: stepNext, range: stepRange, tbody: tableBody, noun: "step" });
  var stagePlot = null;
  var convPlot = null;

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

  function compileField(id, vars, what) {
    var input = $(id);
    try {
      var fn = V.compile(input.value, vars);
      input.setAttribute("aria-invalid", "false");
      return fn;
    } catch (err) {
      input.setAttribute("aria-invalid", "true");
      throw new Error("Could not read " + what + ". " + err.message);
    }
  }

  /* ---------- The methods ---------- */
  function eulerStep(f, x, y, h) {
    var k1 = f(x, y);
    return { k1: k1, next: y + h * k1 };
  }

  function heunStep(f, x, y, h, passes) {
    var k1 = f(x, y);
    var yp = y + h * k1;                 // predictor (an Euler step)
    var next = yp;
    var k2 = NaN;
    for (var p = 0; p < passes; p++) {   // corrector, repeated if asked
      k2 = f(x + h, next);
      next = y + (h / 2) * (k1 + k2);
    }
    return { k1: k1, yp: yp, k2: k2, next: next };
  }

  function integrate(f, x0, y0, xEnd, n, passes) {
    var h = (xEnd - x0) / n;
    var rows = [];
    var y = y0;
    var blown = null;
    for (var i = 0; i < n; i++) {
      var x = x0 + i * h;                // no accumulated rounding in x
      var s = HEUN ? heunStep(f, x, y, h, passes) : eulerStep(f, x, y, h);
      if (!Number.isFinite(s.k1) || !Number.isFinite(s.next) || Math.abs(s.next) > LIMIT) {
        blown = { i: i, x: x, y: y };
        break;
      }
      rows.push({ i: i, x: x, y: y, k1: s.k1, yp: s.yp, k2: s.k2, xNext: x0 + (i + 1) * h, next: s.next });
      y = s.next;
    }
    return { h: h, rows: rows, blown: blown, yEnd: rows.length === n ? y : NaN };
  }

  // Classical RK4 from x0 to each grid point, with m sub-steps per grid step.
  function rk4Grid(f, x0, y0, h, n, m) {
    var out = [y0];
    var y = y0;
    var k = h / m;
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < m; j++) {
        var x = x0 + i * h + j * k;
        var a = f(x, y);
        var b = f(x + k / 2, y + (k / 2) * a);
        var c = f(x + k / 2, y + (k / 2) * b);
        var d = f(x + k, y + k * c);
        y = y + (k / 6) * (a + 2 * b + 2 * c + d);
      }
      out.push(Number.isFinite(y) && Math.abs(y) < LIMIT ? y : NaN);
      if (!Number.isFinite(out[out.length - 1])) y = NaN;
    }
    return out;
  }

  /* ---------- Build the problem from the form ---------- */
  function readForm() {
    var f = compileField("fn", ["x", "y"], "f(x, y)");
    var exactSrc = $("exact").value.trim();
    var exact = exactSrc ? compileField("exact", ["x"], "the exact solution") : null;
    if (!exactSrc) $("exact").removeAttribute("aria-invalid");
    var x0 = num("x0");
    var y0 = num("y0");
    var xEnd = num("xend");
    var n = num("steps");
    var passes = HEUN ? Number($("passes").value) : 1;
    if (!Number.isFinite(x0) || !Number.isFinite(y0)) throw new Error("Enter numbers for x₀ and y₀.");
    if (!Number.isFinite(xEnd)) throw new Error("Enter a number for the final x.");
    if (xEnd === x0) { $("xend").setAttribute("aria-invalid", "true"); throw new Error("The final x must differ from x₀."); }
    if (!Number.isInteger(n) || n < 1 || n > 1000) {
      $("steps").setAttribute("aria-invalid", "true");
      throw new Error("The number of steps must be a whole number from 1 to 1000.");
    }
    if (!Number.isFinite((xEnd - x0) / n) || (xEnd - x0) / n === 0) throw new Error("The interval cannot be represented with this step size.");
    if (!Number.isInteger(passes) || passes < 1 || passes > 10) throw new Error("Choose 1 to 10 corrector passes.");
    if (exact) {
      var initialExact = exact(x0);
      if (!Number.isFinite(initialExact) || Math.abs(initialExact - y0) > 1e-8 * Math.max(1, Math.abs(y0))) {
        $("exact").setAttribute("aria-invalid", "true");
        throw new Error("The exact solution must satisfy the initial value y(x₀) = y₀.");
      }
    }
    var probe = f(x0, y0);
    if (!Number.isFinite(probe)) throw new Error("f(x₀, y₀) is not a real number. Check the function and the initial values.");
    return { f: f, exact: exact, exactSrc: exactSrc, x0: x0, y0: y0, xEnd: xEnd, n: n, passes: passes, src: $("fn").value.trim() };
  }

  function referenceFor(p, h, n) {
    if (p.exact) {
      var out = [];
      for (var i = 0; i <= n; i++) {
        var v = p.exact(p.x0 + i * h);
        out.push(Number.isFinite(v) ? v : NaN);
      }
      return out;
    }
    return rk4Grid(p.f, p.x0, p.y0, h, n, Math.max(1, Math.ceil(2000 / n)));
  }

  // First point where the exact solution is undefined or jumps across a pole.
  function singularity(p) {
    if (!p.exact) return null;
    var N = 2000, prev = null;
    for (var i = 0; i <= N; i++) {
      var x = p.x0 + ((p.xEnd - p.x0) * i) / N;
      var v = p.exact(x);
      if (!Number.isFinite(v) || Math.abs(v) > 1e8) return x;
      if (prev !== null && prev * v < 0 && Math.abs(prev) > 1e3 && Math.abs(v) > 1e3) return x;
      prev = v;
    }
    return null;
  }

  /* ---------- Drawing ---------- */
  function robustRange(values) {
    var ys = values.filter(Number.isFinite).sort(function (a, b) { return a - b; });
    if (!ys.length) return { min: -1, max: 1 };
    var lo = ys[Math.floor(ys.length * 0.02)];
    var hi = ys[Math.ceil(ys.length * 0.98) - 1];
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    var pad = (hi - lo) * 0.1;
    return { min: lo - pad, max: hi + pad };
  }

  function slopeField(f, xr, yr, aspect) {
    var cols = 18, rowsN = 11;
    var xs = xr.max - xr.min, ys = yr.max - yr.min;
    var sx = 1 / xs, sy = aspect / ys;           // data -> screen (width = 1)
    var half = 0.36 / cols;
    var pts = [];
    for (var r = 0; r < rowsN; r++) {
      for (var c = 0; c < cols; c++) {
        var x = xr.min + (c + 0.5) * xs / cols;
        var y = yr.min + (r + 0.5) * ys / rowsN;
        var m = f(x, y);
        if (!Number.isFinite(m)) continue;
        var vx = 1, vy = m * sy / sx;
        var len = Math.sqrt(vx * vx + vy * vy);
        var dx = (half * vx / len) / sx, dy = (half * vy / len) / sy;
        pts.push([x - dx, y - dy], [x + dx, y + dy], [NaN, NaN]);
      }
    }
    return pts;
  }

  function drawStage() {
    if (!run) return;
    var k = shown;
    var rows = run.rows;
    var lo = Math.min(run.p.x0, run.p.xEnd), hi = Math.max(run.p.x0, run.p.xEnd);
    var span = hi - lo;
    var xr = { min: lo - span * 0.03, max: hi + span * 0.03 };

    var path = [[run.p.x0, run.p.y0]];
    rows.forEach(function (r) { path.push([r.xNext, r.next]); });
    var refCurve = [];
    var dense = 300;
    if (run.p.exact) {
      for (var i = 0; i <= dense; i++) {
        var x = lo + (span * i) / dense;
        var v = run.p.exact(x);
        refCurve.push([x, Number.isFinite(v) ? v : NaN]);
      }
    } else {
      run.ref.forEach(function (v, j) { refCurve.push([run.p.x0 + j * run.h, v]); });
    }
    var yr = robustRange(path.map(function (q) { return q[1]; }).concat(refCurve.map(function (q) { return q[1]; })));
    var aspect = 0.56;
    // Shape of the plotting area, so the slope marks come out the same length.
    var W = Math.max(260, ($("stage-plot").clientWidth || 600) - 16);
    var H = W < 420 ? W * 0.82 : W * aspect;
    var areaAspect = (H - 58) / (W - 74);
    var series = [];
    if (document.querySelector("input[name='field']:checked").value === "on") {
      series.push({ points: slopeField(run.p.f, xr, yr, areaAspect), style: "line", color: "muted", width: 1 });
    }
    series.push({ name: run.p.exact ? "Exact solution" : "RK4 reference", points: refCurve, style: "line", color: 2, dashed: true, width: 1.5 });
    series.push({ name: NAME, points: path.slice(0, k + 1), style: "both", color: 1, radius: 2.8 });

    var marks = [];
    if (k > 0) {
      var r = rows[k - 1];
      series.push({ name: "Step " + k, points: [[r.x, r.y], [r.xNext, r.next]], style: "line", color: 3, width: 2.5 });
      if (HEUN) series.push({ name: "Predictor y*", points: [[r.xNext, r.yp]], style: "points", color: 4, hollow: true, radius: 4 });
      marks.push({ x: r.xNext, y: r.next, label: "y" + k, color: 3 });
    } else {
      marks.push({ x: run.p.x0, y: run.p.y0, label: "y0", color: 1 });
    }

    var options = {
      label: NAME + " solution of y′ = " + run.p.src + " from x = " + V.fmt(run.p.x0) + " to " + V.fmt(run.p.xEnd),
      xLabel: "x",
      yLabel: "y",
      x: xr,
      y: yr,
      aspect: aspect,
      series: series,
      marks: marks
    };
    if (stagePlot) stagePlot.update(options);
    else stagePlot = V.plot($("stage-plot"), options);

    if (k === 0 || !rows.length) {
      $("ro-point").textContent = "(" + V.fmt(run.p.x0) + ", " + V.fmt(run.p.y0) + ")";
      $("ro-slope").textContent = rows.length && !HEUN ? V.fmt(rows[0].k1, 6) : "–";
      $("ro-next").textContent = "–";
      $("ro-err").textContent = "–";
    } else {
      var row = rows[k - 1];
      var refv = run.ref[k];
      $("ro-point").textContent = "(" + V.fmt(row.x, 6) + ", " + V.fmt(row.y, 6) + ")";
      $("ro-slope").textContent = HEUN ? V.fmt(row.yp, 8) : V.fmt(row.k1, 6);
      $("ro-next").textContent = V.fmt(row.next, 8);
      $("ro-err").textContent = Number.isFinite(refv) ? V.fmt(Math.abs(row.next - refv), 6) : "–";
    }
    stepLabel.textContent = k === 0 ? "Start" : "Step " + k + " of " + rows.length;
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
    var cols = HEUN ? 9 : 7;
    if (!run || !run.rows.length) { emptyRow(tableBody, cols, "Solve an equation to fill the table."); return; }
    tableBody.innerHTML = "";
    var frag = document.createDocumentFragment();
    run.rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (i === run.rows.length - 1) tr.className = "is-final";
      var refv = run.ref[i + 1];
      cell(tr, r.i);
      cell(tr, V.fmt(r.x, 6));
      cell(tr, V.fmt(r.y, 8));
      cell(tr, V.fmt(r.k1, 6));
      if (HEUN) { cell(tr, V.fmt(r.yp, 8)); cell(tr, V.fmt(r.k2, 6)); }
      cell(tr, V.fmt(r.next, 8));
      cell(tr, V.fmt(refv, 8));
      cell(tr, Number.isFinite(refv) ? V.fmt(Math.abs(r.next - refv), 6) : "–");
      frag.appendChild(tr);
    });
    tableBody.appendChild(frag);
    player.sync(shown);
  }

  function fillSummary() {
    var ok = run && Number.isFinite(run.yEnd);
    var refEnd = run ? run.ref[run.p.n] : NaN;
    $("sum-x").textContent = run ? V.fmt(run.p.xEnd) : "x";
    $("sum-y").textContent = ok ? V.fmt(run.yEnd, 8) : "–";
    $("sum-ref").textContent = run ? V.fmt(refEnd, 8) : "–";
    $("sum-err").textContent = ok && Number.isFinite(refEnd) ? V.fmt(Math.abs(run.yEnd - refEnd), 6) : "–";
    $("sum-h").textContent = run ? V.fmt(run.h, 8) : "–";
    var label = run && !run.p.exact ? "RK4 reference" : "Exact value";
    $("sum-ref-label").textContent = label;
    $("th-ref").innerHTML = run && !run.p.exact ? "RK4 reference" : "Exact <var>y</var>(<var>x</var><sub><var>i</var>+1</sub>)";
  }

  function convergence() {
    var out = [];
    if (!run || !Number.isFinite(run.yEnd)) return out;
    var p = run.p;
    var refEnd = run.ref[p.n];
    if (!Number.isFinite(refEnd)) return out;
    for (var k = 0; k < 5; k++) {
      var n = p.n * Math.pow(2, k);
      var res = integrate(p.f, p.x0, p.y0, p.xEnd, n, p.passes);
      var err = Number.isFinite(res.yEnd) ? Math.abs(res.yEnd - refEnd) : NaN;
      out.push({ n: n, h: res.h, err: err });
    }
    return out;
  }

  function fillConvergence() {
    var data = run ? run.conv : [];
    if (!data.length) {
      emptyRow(convBody, 4, run ? "Not available: the solution has a singularity or is not finite at the end point." : "Appears after the first run.");
      $("conv-plot").innerHTML = '<p class="sim-empty">The error plot appears after the first run.</p>';
      convPlot = null;
      return;
    }
    convBody.innerHTML = "";
    data.forEach(function (d, i) {
      var tr = document.createElement("tr");
      cell(tr, d.n);
      cell(tr, V.fmt(d.h, 6));
      cell(tr, V.fmt(d.err, 6));
      var prev = i ? data[i - 1].err : NaN;
      cell(tr, i && d.err > 0 && Number.isFinite(prev) ? V.fmt(prev / d.err, 3) : "–");
      convBody.appendChild(tr);
    });
    var pts = data.filter(function (d) { return Number.isFinite(d.err); })
      .map(function (d) { return [Math.pow(Math.abs(d.h), ORDER), d.err]; });
    var options = {
      label: "Error at the end point against h" + (ORDER === 2 ? " squared" : ""),
      xLabel: ORDER === 2 ? "h²" : "|h|",
      yLabel: "Error",
      aspect: 0.62,
      x: { min: 0 },
      y: { min: 0 },
      series: [{ name: "Error", points: pts, style: "both", color: 1 }]
    };
    if (convPlot) convPlot.update(options);
    else { $("conv-plot").innerHTML = ""; convPlot = V.plot($("conv-plot"), options); }
  }

  function updateHint() {
    var x0 = Number($("x0").value), xe = Number($("xend").value), n = Number($("steps").value);
    var h = (xe - x0) / n;
    $("h-value").textContent = Number.isFinite(h) && n >= 1 ? V.fmt(h, 8) : "–";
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
    fillTable();
    fillSummary();
    fillConvergence();
    download.disabled = true;
  }

  function solve(event) {
    if (event) event.preventDefault();
    clearRun();
    player.stop();
    setStatus("");
    var p;
    try {
      p = readForm();
    } catch (err) {
      setStatus(err.message, "error");
      clearRun();
      return;
    }
    var res = integrate(p.f, p.x0, p.y0, p.xEnd, p.n, p.passes);
    run = res;
    run.p = p;
    run.ref = referenceFor(p, res.h, p.n);
    run.sing = singularity(p);
    run.conv = run.sing === null ? convergence() : [];
    $("stage-fn").textContent = "y′ = " + p.src;
    stepRange.max = String(res.rows.length);
    shown = 0;
    drawStage();
    fillTable();
    fillSummary();
    fillConvergence();
    download.disabled = !res.rows.length;

    var refEnd = run.ref[p.n];
    if (res.blown) {
      setStatus("The solution blew up at x = " + V.fmt(res.blown.x, 6) + " (y or f(x, y) is no longer a finite number). The table stops there.", "warn");
    } else if (run.sing !== null) {
      setStatus("The exact solution has a singularity near x = " + V.fmt(run.sing, 4) + ", inside the interval, so no step size can follow it past that point. Choose a final x before it.", "warn");
    } else if (!Number.isFinite(refEnd)) {
      setStatus("y(" + V.fmt(p.xEnd) + ") ≈ " + V.fmt(res.yEnd, 8) + ", but the " + (p.exact ? "exact solution" : "reference") + " is not finite there, so the error cannot be measured. The true solution may have a singularity in the interval.", "warn");
    } else if (Math.abs(res.yEnd - refEnd) > 0.5 * Math.max(Math.abs(refEnd), Math.abs(p.y0), 1e-3)) {
      setStatus("y(" + V.fmt(p.xEnd) + ") ≈ " + V.fmt(res.yEnd, 8) + ", far from the " + (p.exact ? "exact" : "reference") + " value " + V.fmt(refEnd, 6) + ". The step is too large for this equation: increase n.", "warn");
    } else {
      setStatus("y(" + V.fmt(p.xEnd) + ") ≈ " + V.fmt(res.yEnd, 8) + " with " + p.n + " step" + (p.n === 1 ? "" : "s") + " of h = " + V.fmt(res.h, 6) + ".", "ok");
    }
  }

  form.addEventListener("submit", function (event) { solve(event); player.start(); });
  form.addEventListener("input", updateHint);

  $("example").addEventListener("change", function (event) {
    var v = event.target.value;
    if (!v) return;
    var parts = v.split("|");
    $("fn").value = parts[0];
    $("x0").value = parts[1];
    $("y0").value = parts[2];
    $("xend").value = parts[3];
    $("steps").value = parts[4];
    $("exact").value = parts[5] || "";
    updateHint();
    solve();
    player.start();
  });

  form.addEventListener("reset", function () {
    setTimeout(function () {
      Array.prototype.forEach.call(form.querySelectorAll("[aria-invalid]"), function (el) { el.removeAttribute("aria-invalid"); });
      document.querySelector("input[name='field'][value='on']").checked = true;
      updateHint();
      solve();
      setStatus("");
    }, 0);
  });

  document.addEventListener("change", function (event) {
    if (event.target.name === "field") drawStage();
  });

  stepRange.addEventListener("input", function () { shown = Number(stepRange.value); drawStage(); });
  stepPrev.addEventListener("click", function () { if (shown > 0) { shown -= 1; drawStage(); } });
  stepNext.addEventListener("click", function () { if (run && shown < run.rows.length) { shown += 1; drawStage(); } });

  download.addEventListener("click", function () {
    if (!run || !run.rows.length) return;
    var refName = run.p.exact ? "Exact y(x[i+1])" : "RK4 reference";
    var head = HEUN
      ? ["i", "x[i]", "y[i]", "f(x[i], y[i])", "Predictor y*", "f(x[i+1], y*)", "y[i+1]", refName, "Error"]
      : ["i", "x[i]", "y[i]", "f(x[i], y[i])", "y[i+1]", refName, "Error"];
    var rows = [[NAME + " method, y' = " + run.p.src + ", y(" + run.p.x0 + ") = " + run.p.y0 + ", h = " + run.h], head];
    run.rows.forEach(function (r, i) {
      var refv = run.ref[i + 1];
      var line = [r.i, r.x, r.y, r.k1];
      if (HEUN) line.push(r.yp, r.k2);
      line.push(r.next, Number.isFinite(refv) ? refv : "", Number.isFinite(refv) ? Math.abs(r.next - refv) : "");
      rows.push(line);
    });
    V.downloadCSV(HEUN ? "modified-euler-method.csv" : "euler-method.csv", rows);
  });

  updateHint();
  solve();
  setStatus("");
})();
