/*
 * Prime finder: the nth prime number by trial division.
 *
 * The algorithm is the one in the experiment's program:
 *
 *     count = 0; num = 1
 *     while count < n:
 *         num += 1
 *         for i in range(2, num + 1):
 *             if num % i == 0: break
 *         if i == num: count += 1
 *
 * Every remainder (modulo) operation is counted. A prime p costs p − 1
 * operations (i = 2 … p); a composite number costs (smallest divisor − 1).
 *
 * For comparison only, the same candidates are also tested with divisors
 * i = 2, 3, … while i·i ≤ num, which is enough because a composite number
 * always has a divisor no larger than its square root.
 *
 * Large n needs hundreds of millions of operations (about 4.97 × 10⁸ for
 * n = 10 000), so the search runs in short slices between animation frames
 * to keep the page responsive.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var N_MAX = 10000;
  var GRID_MAX_N = 100;      // grid and stepper are shown up to the 100th prime (541)
  var SLICE_MS = 14;
  var TABLE_HEAD = 100;      // rows shown at each end of a long table
  var CHIPS_HEAD = 6;

  var state = null;          // the current run, or null before the first run
  var job = null;            // the run in progress
  var plotOps = null;
  var plotPi = null;

  /* ---------- Algorithm ---------- */
  // Tests one candidate the way the program does. Returns the first divisor
  // found (num itself when num is prime) and the number of modulo operations.
  function testProgram(num) {
    var i;
    for (i = 2; i <= num; i++) {
      if (num % i === 0) break;
    }
    return { divisor: i, mods: i - 1, prime: i === num };
  }

  // The square-root improvement, for comparison only.
  function testSqrt(num) {
    var mods = 0;
    for (var i = 2; i * i <= num; i++) {
      mods++;
      if (num % i === 0) return { divisor: i, mods: mods, prime: false };
    }
    return { divisor: num, mods: mods, prime: true };
  }

  function parseN(raw) {
    var text = String(raw).trim();
    if (text === "") return { error: "Enter n, a whole number from 1 to 10 000." };
    var n = Number(text);
    if (!Number.isFinite(n)) return { error: "n must be a number. Enter a whole number from 1 to 10 000." };
    if (Math.floor(n) !== n) return { error: "n must be a whole number: the position of a prime cannot be " + V.fmt(n, 4) + ". Enter 1, 2, 3, …" };
    if (n < 1) return { error: "n must be at least 1: there is no prime at position " + V.fmt(n, 0) + "." };
    if (n > N_MAX) return { error: "n can be at most 10 000 here. The program’s method needs about 497 million operations at n = 10 000 and grows quickly beyond it." };
    return { n: n };
  }

  function newRun(n, withSqrt) {
    return {
      n: n,
      withSqrt: withSqrt,
      trace: n <= GRID_MAX_N,
      num: 1,
      count: 0,
      cands: 0,
      mods: 0,
      sqrtMods: 0,
      primes: [],        // { k, p, cost, total, sqrtTotal }
      steps: [],         // per candidate, only when trace is on
      done: false
    };
  }

  // Advances the run until it finishes or the time slice is used up.
  function advance(run, deadline) {
    while (run.count < run.n) {
      run.num += 1;
      run.cands += 1;
      var t = testProgram(run.num);
      run.mods += t.mods;
      if (run.withSqrt) run.sqrtMods += testSqrt(run.num).mods;
      if (t.prime) {
        run.count += 1;
        run.primes.push({ k: run.count, p: run.num, cost: t.mods, total: run.mods, sqrtTotal: run.sqrtMods });
      }
      if (run.trace) run.steps.push({ num: run.num, divisor: t.divisor, prime: t.prime, count: run.count });
      if (performance.now() > deadline) return;
    }
    run.done = true;
  }

  /* ---------- Rendering helpers ---------- */
  function text(el, value) { el.textContent = value; }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function count(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");   // 3 712 627
  }

  function ordinal(n) {
    var s = ["th", "st", "nd", "rd"];
    var v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  function cell(tag, value, cls) {
    var el = document.createElement(tag);
    el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }

  /* ---------- Grid and stepper ---------- */
  function buildGrid(run) {
    var grid = $("grid");
    grid.innerHTML = "";
    var last = run.primes[run.primes.length - 1].p;
    grid.classList.toggle("pgrid--dense", last > 120);
    var frag = document.createDocumentFragment();
    for (var v = 1; v <= last; v++) {
      var li = document.createElement("li");
      li.className = "pgrid__cell";
      li.id = "cell-" + v;
      li.textContent = String(v);
      frag.appendChild(li);
    }
    grid.appendChild(frag);
    $("grid-wrap").hidden = false;
    $("grid-key").hidden = false;
    $("trial").hidden = false;
    $("grid-empty").hidden = true;
  }

  // step 0 = nothing tested yet; step k = after testing steps[k − 1].
  function showStep(k) {
    var run = state;
    if (!run || !run.trace) return;
    var steps = run.steps;
    k = Math.max(0, Math.min(steps.length, k));
    run.at = k;
    var cells = $("grid").children;
    // cell index v − 1 holds the number v; candidates start at 2 (steps[0])
    for (var idx = 0; idx < cells.length; idx++) {
      var v = idx + 1;
      var cls = "pgrid__cell";
      if (v === 1) cls += " is-skipped";
      else {
        var si = v - 2;                       // index into steps
        if (si < k) cls += steps[si].prime ? " is-prime" : " is-composite";
        if (si === k - 1) cls += " is-current";
      }
      cells[idx].className = cls;
      cells[idx].removeAttribute("aria-current");
    }
    var range = $("step-range");
    range.value = String(k);
    V.syncRange(range);
    $("step-prev").disabled = k === 0;
    $("step-next").disabled = k === steps.length;

    var chips = $("trial-chips");
    chips.innerHTML = "";
    if (k === 0) {
      text($("step-label"), "Start");
      text($("trial-text"), "1 is neither prime nor composite, so the program starts testing at 2. Select the next button to test the first candidate.");
      text($("ro-num"), "–");
      text($("ro-div"), "–");
      text($("ro-count"), "0");
      text($("ro-prime"), "–");
      text($("stage-state"), "Ready to step through " + steps.length + " candidates");
      return;
    }
    var s = steps[k - 1];
    var current = $("cell-" + s.num);
    current.setAttribute("aria-current", "true");
    scrollCellIntoView(current);
    text($("step-label"), "Candidate " + k + " of " + steps.length);
    text($("ro-num"), String(s.num));
    text($("ro-div"), String(s.divisor));
    text($("ro-count"), String(s.count));
    text($("ro-prime"), s.count ? String(lastPrimeUpTo(run, k)) : "–");

    var tried = s.divisor - 1;
    var msg = "Candidate " + s.num + ": tried " + tried + (tried === 1 ? " divisor" : " divisors") +
      " (i = 2" + (s.divisor > 2 ? (s.divisor > 3 ? ", …, " : ", ") + s.divisor : "") + "). " +
      s.num + " % " + s.divisor + " = 0 at i = " + s.divisor;
    if (s.prime) {
      msg += ", which equals num, so " + s.num + " is prime. It is the " + ordinal(s.count) + " prime" +
        (s.count === run.n ? ": the answer." : ".");
    } else {
      msg += ", which is less than " + s.num + ", so " + s.num + " is composite (" + s.num + " = " + s.divisor + " × " + (s.num / s.divisor) + ").";
    }
    text($("trial-text"), msg);
    text($("stage-state"), s.prime ? s.num + " is prime" : s.num + " is composite");

    // Divisor chips: the first few remainders and the one that is 0.
    var list = [];
    for (var i = 2; i <= s.divisor; i++) {
      if (i - 2 < CHIPS_HEAD || i > s.divisor - 2) list.push(i);
      else if (list[list.length - 1] !== "…") list.push("…");
    }
    list.forEach(function (d) {
      if (d === "…") {
        chips.appendChild(cell("li", "…", "trial__chip trial__chip--gap"));
        return;
      }
      var r = s.num % d;
      chips.appendChild(cell("li", s.num + " % " + d + " = " + r, "trial__chip" + (r === 0 ? " trial__chip--hit" : "")));
    });
  }

  function lastPrimeUpTo(run, k) {
    for (var j = k - 1; j >= 0; j--) if (run.steps[j].prime) return run.steps[j].num;
    return null;
  }

  function scrollCellIntoView(el) {
    var wrap = $("grid-wrap");
    var top = el.offsetTop - wrap.offsetTop;
    if (top < wrap.scrollTop || top + el.offsetHeight > wrap.scrollTop + wrap.clientHeight) {
      wrap.scrollTop = Math.max(0, top - wrap.clientHeight / 2);
    }
  }

  function setStepper(enabled, max) {
    var range = $("step-range");
    range.max = String(max || 0);
    range.disabled = !enabled;
    $("step-prev").disabled = !enabled;
    $("step-next").disabled = !enabled;
    if (!enabled) {
      range.value = "0";
      V.syncRange(range);
    }
  }

  /* ---------- Results ---------- */
  function renderResults() {
    var run = state;
    var body = $("table-body");
    var showSqrt = !!(run && run.withSqrt);
    Array.prototype.forEach.call(document.querySelectorAll(".col-sqrt"), function (th) { th.hidden = !showSqrt; });
    $("sum-sqrt-box").hidden = !showSqrt;
    body.innerHTML = "";

    if (!run || !run.done) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 5;
      td.className = "t-left";
      td.appendChild(cell("span", run ? "Searching…" : "Find a prime to fill the table.", "field__hint"));
      tr.appendChild(td);
      body.appendChild(tr);
      text($("sum-prime"), "–");
      text($("sum-cands"), "–");
      text($("sum-mods"), "–");
      text($("sum-sqrt"), "–");
      $("download").disabled = true;
      drawPlots();
      return;
    }

    var rows = run.primes;
    var frag = document.createDocumentFragment();
    function addRow(r) {
      var row = document.createElement("tr");
      if (r.k === run.n) row.className = "is-final";
      [r.k, r.p, count(r.cost), count(r.total)].forEach(function (v) { row.appendChild(cell("td", String(v))); });
      if (showSqrt) row.appendChild(cell("td", count(r.sqrtTotal)));
      frag.appendChild(row);
    }
    if (rows.length <= TABLE_HEAD * 2) rows.forEach(addRow);
    else {
      rows.slice(0, TABLE_HEAD).forEach(addRow);
      var gap = document.createElement("tr");
      var gtd = document.createElement("td");
      gtd.colSpan = showSqrt ? 5 : 4;
      gtd.className = "t-left";
      gtd.appendChild(cell("span", count(rows.length - TABLE_HEAD * 2) + " rows not shown. Download the CSV file for every prime.", "field__hint"));
      gap.appendChild(gtd);
      frag.appendChild(gap);
      rows.slice(rows.length - TABLE_HEAD).forEach(addRow);
    }
    body.appendChild(frag);

    var last = rows[rows.length - 1];
    text($("sum-prime"), String(last.p));
    text($("sum-cands"), count(run.cands));
    text($("sum-mods"), count(run.mods));
    text($("sum-sqrt"), count(run.sqrtMods));
    $("download").disabled = false;
    drawPlots();
  }

  function thin(points, max) {
    if (points.length <= max) return points;
    var step = Math.ceil(points.length / max);
    var out = [];
    for (var i = 0; i < points.length; i += step) out.push(points[i]);
    if (out[out.length - 1] !== points[points.length - 1]) out.push(points[points.length - 1]);
    return out;
  }

  function drawPlots() {
    var hostO = $("plot-ops");
    var hostP = $("plot-pi");
    if (!state || !state.done) {
      hostO.innerHTML = '<p class="sim-empty">Find a prime to plot the operation count.</p>';
      hostP.innerHTML = '<p class="sim-empty">Find a prime to plot π(x).</p>';
      plotOps = plotPi = null;
      return;
    }
    var rows = state.primes;
    var series = [{ name: "Program", points: thin(rows.map(function (r) { return [r.k, r.total]; }), 400), style: rows.length > 30 ? "line" : "both", color: 1 }];
    if (state.withSqrt) series.push({ name: "Up to √num", points: thin(rows.map(function (r) { return [r.k, r.sqrtTotal]; }), 400), style: rows.length > 30 ? "line" : "both", color: 2, dashed: true });
    var optsO = {
      label: "Total number of modulo operations against the number of primes found",
      xLabel: "k (primes found)",
      yLabel: "modulo operations",
      x: { min: 0, max: Math.max(rows.length, 1) },
      y: { min: 0 },
      aspect: 0.7,
      series: series
    };
    var pi = [[0, 0]];
    rows.forEach(function (r) { pi.push([r.p, r.k]); });
    var optsP = {
      label: "Prime counting function pi of x: the number of primes up to x",
      xLabel: "x",
      yLabel: "π(x)",
      x: { min: 0, max: rows[rows.length - 1].p },
      y: { min: 0, max: rows.length * 1.05 },
      aspect: 0.7,
      series: [{ name: "π(x)", points: thin(pi, 500), style: "step", color: 3 }]
    };
    if (plotOps) plotOps.update(optsO);
    else { hostO.innerHTML = ""; plotOps = V.plot(hostO, optsO); }
    if (plotPi) plotPi.update(optsP);
    else { hostP.innerHTML = ""; plotPi = V.plot(hostP, optsP); }
  }

  function clearStage() {
    $("grid").innerHTML = "";
    $("grid-wrap").hidden = true;
    $("grid-key").hidden = true;
    $("trial").hidden = true;
    $("grid-empty").hidden = false;
    $("trial-chips").innerHTML = "";
    text($("trial-text"), "");
    ["ro-num", "ro-div", "ro-count", "ro-prime"].forEach(function (id) { text($(id), "–"); });
    text($("step-label"), "Start");
    setStepper(false, 0);
  }

  /* ---------- Actions ---------- */
  function stopJob() {
    if (job && job.timer) clearTimeout(job.timer);
    job = null;
    $("run").disabled = false;
  }

  function finish(run) {
    stopJob();
    var last = run.primes[run.primes.length - 1];
    var msg = "The " + ordinal(run.n) + " prime is " + last.p + ". " + count(run.cands) + " candidates tested with " + count(run.mods) + " modulo operations";
    if (run.withSqrt) {
      msg += "; testing only up to √num needs " + count(run.sqrtMods) + " (" + V.fmt(100 * run.sqrtMods / run.mods, 1) + "%).";
    } else msg += ".";
    setStatus(msg, "ok");
    renderResults();
    if (run.trace) {
      buildGrid(run);
      setStepper(true, run.steps.length);
      showStep(0);
    } else {
      text($("grid-empty"), "The grid and stepper are shown for n up to 100, where the candidates fit on one grid. The result, table and graphs below cover all " + count(run.cands) + " candidates.");
      text($("stage-state"), "The " + ordinal(run.n) + " prime is " + last.p);
      text($("ro-num"), String(run.num));
      text($("ro-div"), String(run.num));
      text($("ro-count"), String(run.count));
      text($("ro-prime"), String(last.p));
    }
  }

  function tick() {
    if (!job) return;
    var run = job.run;
    advance(run, performance.now() + SLICE_MS);
    if (run.done) { finish(run); return; }
    setStatus("Testing candidates: " + count(run.count) + " of " + count(run.n) + " primes found, now at num = " + count(run.num) + "…");
    job.timer = setTimeout(tick, 0);
  }

  function start(event) {
    if (event) event.preventDefault();
    var parsed = parseN($("n").value);
    if (parsed.error) {
      setStatus(parsed.error, "error");
      $("n").setAttribute("aria-invalid", "true");
      $("n").focus();
      return;
    }
    $("n").removeAttribute("aria-invalid");
    stopJob();
    state = newRun(parsed.n, $("sqrt").checked);
    clearStage();
    text($("stage-state"), "Searching…");
    renderResults();
    $("run").disabled = true;
    job = { run: state, timer: null };
    tick();
  }

  function reset() {
    stopJob();
    state = null;
    $("n").value = "10";
    $("n").removeAttribute("aria-invalid");
    $("sqrt").checked = false;
    clearStage();
    text($("grid-empty"), "Enter n and select “Find the nth prime” to see the candidates.");
    text($("stage-state"), "Not started");
    setStatus("");
    renderResults();
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", start);
  $("reset").addEventListener("click", reset);
  $("step-prev").addEventListener("click", function () { showStep(state.at - 1); });
  $("step-next").addEventListener("click", function () { showStep(state.at + 1); });
  $("step-range").addEventListener("input", function (e) { showStep(Number(e.target.value)); });
  $("download").addEventListener("click", function () {
    if (!state || !state.done) return;
    var head = ["k", "kth prime", "modulo operations to test it", "total modulo operations"];
    if (state.withSqrt) head.push("total modulo operations, divisors up to sqrt(num)");
    var rows = [head];
    state.primes.forEach(function (r) {
      var row = [r.k, r.p, r.cost, r.total];
      if (state.withSqrt) row.push(r.sqrtTotal);
      rows.push(row);
    });
    V.downloadCSV("nth-prime-" + state.n + ".csv", rows);
  });

  reset();
})();
