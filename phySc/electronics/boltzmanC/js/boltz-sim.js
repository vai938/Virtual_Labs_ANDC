/*
 * Boltzmann's constant from the forward characteristic of a p-n junction diode.
 *
 * Circuit: a DC supply E drives a series rheostat R, a milliammeter and a
 * forward-biased diode; a voltmeter reads the diode voltage V. The diode
 * follows the Shockley equation
 *
 *     I = Is(T) · [exp(qV / nkT) − 1]
 *
 * with Is(T) = Is0 · (T/300)^(3/n) · exp((T/300 − 1) · Eg / (n·kT/q)),
 * the usual temperature law for the saturation current. The circuit equation
 * E = I·R + V is solved for V by bisection (E − V − R·I(V) falls steadily
 * with V, so the root is unique).
 *
 * The meters quantise like the digital meters in the lab: 1 mV on the 0–2 V
 * voltmeter and 0.01 mA on the 0–20 mA milliammeter. The analysis uses those
 * displayed values, exactly as a student would: a least-squares line of
 * log10 I against V through readings with I ≥ 0.1 mA, then
 *
 *     k = q / (ln 10 · n · T · slope).
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };

  var Q = 1.602176634e-19;      // C
  var K_TRUE = 1.380649e-23;    // J/K
  var LN10 = Math.LN10;
  var I_FULL = 20;              // mA, milliammeter full scale
  var V_FULL = 2;               // V, voltmeter full scale
  var FIT_MIN = 0.1;            // mA, smallest current used in the fit

  var DIODES = {
    si: { name: "Silicon", n: 2, is0: 1.5e-8, eg: 1.11 },
    ge: { name: "Germanium", n: 1, is0: 1e-6, eg: 0.67 }
  };

  var DEFAULTS = { diode: "si", temp: 300, supply: 0, rheo: 470 };

  var state = {
    diode: DEFAULTS.diode,
    temp: DEFAULTS.temp,
    supply: DEFAULTS.supply,
    rheo: DEFAULTS.rheo,
    readings: []
  };

  var plotIV = null;
  var overWarned = false;
  var plotLog = null;

  /* ---------- Physics ---------- */
  function thermalVoltage(T) {
    return (K_TRUE * T) / Q;
  }

  function saturationCurrent(d, T) {
    var r = T / 300;
    return d.is0 * Math.pow(r, 3 / d.n) * Math.exp(((r - 1) * d.eg) / (d.n * thermalVoltage(T)));
  }

  function diodeCurrent(v, d, T) {
    return saturationCurrent(d, T) * (Math.exp(v / (d.n * thermalVoltage(T))) - 1);
  }

  // Solve E = I(V)·R + V for the diode voltage V by bisection.
  function solveCircuit(E, R, d, T) {
    if (!(E > 0)) return { v: 0, i: 0 };
    var lo = 0;
    var hi = E;
    for (var k = 0; k < 100; k++) {
      var mid = (lo + hi) / 2;
      if (E - mid - R * diodeCurrent(mid, d, T) > 0) lo = mid;
      else hi = mid;
    }
    var v = (lo + hi) / 2;
    return { v: v, i: (E - v) / R };
  }

  // What the digital meters display.
  function meterReading(sol) {
    var mA = Math.round(sol.i * 1e5) / 100;          // 0.01 mA
    var volts = Math.round(sol.v * 1000) / 1000;     // 1 mV
    return {
      v: volts,
      mA: mA,
      overI: mA > I_FULL - 0.005,
      overV: volts > V_FULL
    };
  }

  function linearFit(points) {
    var n = points.length;
    if (n < 3) return null;
    var sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    points.forEach(function (p) {
      sx += p[0]; sy += p[1]; sxx += p[0] * p[0]; sxy += p[0] * p[1]; syy += p[1] * p[1];
    });
    var den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-15) return null;
    var m = (n * sxy - sx * sy) / den;
    var c = (sy - m * sx) / n;
    var ssTot = syy - (sy * sy) / n;
    var ssRes = 0;
    points.forEach(function (p) {
      var r = p[1] - (m * p[0] + c);
      ssRes += r * r;
    });
    return { m: m, c: c, r2: ssTot > 0 ? 1 - ssRes / ssTot : 1 };
  }

  function boltzmannFromSlope(slope, n, T) {
    return Q / (LN10 * n * T * slope);
  }

  function analyse(readings, d, T) {
    var used = readings.filter(function (r) { return r.mA >= FIT_MIN; });
    var fit = linearFit(used.map(function (r) { return [r.v, Math.log10(r.mA / 1000)]; }));
    if (!fit || !(fit.m > 0)) return { used: used.length, fit: null };
    var k = boltzmannFromSlope(fit.m, d.n, T);
    return { used: used.length, fit: fit, k: k, err: ((k - K_TRUE) / K_TRUE) * 100 };
  }

  /* ---------- Helpers ---------- */
  function diode() {
    return DIODES[state.diode];
  }

  function current() {
    return meterReading(solveCircuit(state.supply, state.rheo, diode(), state.temp));
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function setUnit(el, value, unit) {
    el.textContent = value;
    var small = document.createElement("small");
    small.textContent = unit;
    el.appendChild(small);
  }

  function minus(s) {
    return String(s).replace("-", "−");
  }

  function sci(x, digits) {
    var parts = x.toExponential(digits).split("e");
    return minus(parts[0]) + " × 10" + toSup(parts[1]);
  }

  function toSup(exp) {
    var map = { "-": "⁻", "+": "", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
    return exp.split("").map(function (ch) { return map[ch]; }).join("");
  }

  /* ---------- Render ---------- */
  function render() {
    var m = current();
    var d = diode();

    $("supply-out").textContent = state.supply.toFixed(2) + " V";
    $("rheo-out").textContent = state.rheo + " Ω";
    $("temp-out").textContent = state.temp + " K";
    $("supply").value = String(state.supply);
    $("rheo").value = String(state.rheo);
    $("temp").value = String(state.temp);
    $("diode").value = state.diode;
    V.syncRange($("supply"));
    V.syncRange($("rheo"));
    V.syncRange($("temp"));

    var iText = m.overI ? "OL" : m.mA.toFixed(2);
    $("svg-i").textContent = m.overI ? "Over range" : iText + " mA";
    $("svg-v").textContent = m.v.toFixed(3) + " V";
    $("svg-e").textContent = "E = " + state.supply.toFixed(2) + " V";
    $("stage-state").textContent = d.name + " diode, " + state.temp + " K";

    setUnit($("ro-e"), state.supply.toFixed(2), "V");
    setUnit($("ro-v"), m.v.toFixed(3), "V");
    if (m.overI) $("ro-i").textContent = "Over range";
    else setUnit($("ro-i"), iText, "mA");
    $("ro-log").textContent = !m.overI && m.mA > 0 ? minus(Math.log10(m.mA / 1000).toFixed(3)) : "–";

    var circuit = $("circuit");
    circuit.classList.toggle("is-live", m.mA > 0);
    circuit.classList.toggle("is-over", m.overI);

    $("record").disabled = m.overI;
    $("clear").disabled = !state.readings.length;
    $("download").disabled = !state.readings.length;
  }

  function renderResults() {
    var d = diode();
    var body = $("table-body");
    body.textContent = "";
    if (!state.readings.length) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 6;
      td.className = "t-left";
      var hint = document.createElement("span");
      hint.className = "field__hint";
      hint.textContent = "Record readings to fill the table.";
      td.appendChild(hint);
      tr.appendChild(td);
      body.appendChild(tr);
    } else {
      var frag = document.createDocumentFragment();
      state.readings.forEach(function (r, i) {
        var row = document.createElement("tr");
        var amps = r.mA / 1000;
        var cells = [
          i + 1,
          r.v.toFixed(3),
          r.mA.toFixed(2),
          r.mA > 0 ? sci(amps, 2) : "0",
          r.mA > 0 ? minus(Math.log10(amps).toFixed(3)) : "–",
          r.mA >= FIT_MIN ? "Yes" : "No"
        ];
        cells.forEach(function (v) {
          var c = document.createElement("td");
          c.textContent = v;
          row.appendChild(c);
        });
        if (r.mA < FIT_MIN) row.className = "is-excluded";
        frag.appendChild(row);
      });
      body.appendChild(frag);
    }

    var a = analyse(state.readings, d, state.temp);
    $("sum-n").textContent = String(a.used);
    if (a.fit) {
      setUnit($("sum-slope"), a.fit.m.toFixed(3), "V⁻¹");
      $("sum-int").textContent = minus(a.fit.c.toFixed(3));
      $("sum-r2").textContent = a.fit.r2.toFixed(5);
      setUnit($("sum-k"), sci(a.k, 3), "J K⁻¹");
      setUnit($("sum-err"), minus((a.err >= 0 ? "+" : "") + a.err.toFixed(2)), "%");
    } else {
      ["sum-slope", "sum-int", "sum-r2", "sum-k", "sum-err"].forEach(function (id) { $(id).textContent = "–"; });
    }
    drawPlots(a);
    return a;
  }

  function drawPlots(a) {
    var hostIV = $("plot-iv");
    var hostLog = $("plot-log");
    if (!state.readings.length) {
      hostIV.textContent = "";
      hostLog.textContent = "";
      hostIV.appendChild(emptyNote("Record readings to plot the forward characteristic."));
      hostLog.appendChild(emptyNote("Record readings to plot log₁₀ I against V."));
      hostIV.classList.remove("plot");
      hostLog.classList.remove("plot");
      plotIV = plotLog = null;
      return;
    }
    var d = diode();
    var sorted = state.readings.slice().sort(function (p, q) { return p.v - q.v; });
    var vMax = Math.max(sorted[sorted.length - 1].v, 0.1) * 1.04;
    var curve = [];
    for (var i = 0; i <= 120; i++) {
      var v = (vMax * i) / 120;
      var mA = diodeCurrent(v, d, state.temp) * 1000;
      curve.push([v, mA <= I_FULL * 1.2 ? mA : NaN]);
    }
    var optsIV = {
      label: "Recorded diode current against diode voltage, with the diode equation",
      xLabel: "V (V)",
      yLabel: "I (mA)",
      x: { min: 0, max: vMax },
      y: { min: 0, max: Math.max(1, sorted.reduce(function (mx, r) { return Math.max(mx, r.mA); }, 0) * 1.1) },
      aspect: 0.72,
      series: [
        { name: "Diode equation", points: curve, style: "line", color: "muted", dashed: true, width: 1.5 },
        { name: "Recorded", points: sorted.map(function (r) { return [r.v, r.mA]; }), style: "points", color: 1 }
      ]
    };

    var logPts = sorted.filter(function (r) { return r.mA > 0; });
    var inFit = logPts.filter(function (r) { return r.mA >= FIT_MIN; }).map(function (r) { return [r.v, Math.log10(r.mA / 1000)]; });
    var outFit = logPts.filter(function (r) { return r.mA < FIT_MIN; }).map(function (r) { return [r.v, Math.log10(r.mA / 1000)]; });
    var seriesLog = [];
    if (a.fit && inFit.length) {
      var x0 = inFit[0][0];
      var x1 = inFit[inFit.length - 1][0];
      var pad = (x1 - x0) * 0.08 || 0.02;
      seriesLog.push({ name: "Least-squares line", points: [[x0 - pad, a.fit.m * (x0 - pad) + a.fit.c], [x1 + pad, a.fit.m * (x1 + pad) + a.fit.c]], style: "line", color: 2, width: 1.75 });
    }
    seriesLog.push({ name: "In the fit", points: inFit, style: "points", color: 1 });
    if (outFit.length) seriesLog.push({ name: "Below 0.1 mA", points: outFit, style: "points", color: "muted", hollow: true });
    var optsLog = {
      label: "log10 of the recorded current against diode voltage, with the least-squares line",
      xLabel: "V (V)",
      yLabel: "log₁₀ I (I in A)",
      aspect: 0.72,
      series: seriesLog
    };

    if (!logPts.length) {
      hostLog.textContent = "";
      hostLog.classList.remove("plot");
      hostLog.appendChild(emptyNote("No reading has a current above zero yet."));
      plotLog = null;
    } else if (plotLog) plotLog.update(optsLog);
    else { hostLog.textContent = ""; plotLog = V.plot(hostLog, optsLog); }

    if (plotIV) plotIV.update(optsIV);
    else { hostIV.textContent = ""; plotIV = V.plot(hostIV, optsIV); }
  }

  function emptyNote(text) {
    var p = document.createElement("p");
    p.className = "sim-empty";
    p.textContent = text;
    return p;
  }

  /* ---------- Actions ---------- */
  function setSupply(value) {
    var v = Math.min(5, Math.max(0, Math.round(value * 100) / 100));
    state.supply = v;
    var m = current();
    if (m.overI) {
      setStatus("The current is above the 20 mA range of the milliammeter. Lower the supply or raise the rheostat before the diode is damaged.", "warn");
      overWarned = true;
    } else if (overWarned) {
      setStatus("The current is back within the range of the milliammeter.");
      overWarned = false;
    }
    render();
  }

  function clearForChange(what) {
    var had = state.readings.length > 0;
    state.readings = [];
    if (had) setStatus("Readings cleared because the " + what + " changed. Take a new set of readings.", "warn");
    render();
    renderResults();
  }

  function record() {
    var m = current();
    if (m.overI) {
      setStatus("The milliammeter is over range, so this reading cannot be recorded.", "warn");
      return;
    }
    state.readings.push({ e: state.supply, r: state.rheo, v: m.v, mA: m.mA });
    var a = renderResults();
    var msg = "Reading " + state.readings.length + " recorded: V = " + m.v.toFixed(3) + " V, I = " + m.mA.toFixed(2) + " mA.";
    if (m.mA < FIT_MIN) msg += " It is below 0.1 mA, so it is not used in the fit.";
    else if (!a.fit) msg += " Record at least " + (3 - a.used) + " more reading" + (3 - a.used === 1 ? "" : "s") + " above 0.1 mA for the fit.";
    setStatus(msg, "ok");
    render();
  }

  function sweep() {
    var d = diode();
    var added = 0;
    var skipped = 0;
    for (var s = 10; s <= 500; s += 10) {
      var E = s / 100;
      var m = meterReading(solveCircuit(E, state.rheo, d, state.temp));
      if (m.overI) { skipped++; continue; }
      state.readings.push({ e: E, r: state.rheo, v: m.v, mA: m.mA });
      added++;
    }
    var a = renderResults();
    var msg = added + " readings recorded for E = 0.1 V to 5 V in 0.1 V steps";
    msg += skipped ? "; " + skipped + " steps above 20 mA were skipped." : ".";
    if (!a.fit) msg += " Fewer than three readings are above 0.1 mA: lower the rheostat to reach larger currents.";
    setStatus(msg, a.fit ? "ok" : "warn");
    render();
  }

  function reset() {
    state.diode = DEFAULTS.diode;
    state.temp = DEFAULTS.temp;
    state.supply = DEFAULTS.supply;
    state.rheo = DEFAULTS.rheo;
    state.readings = [];
    overWarned = false;
    setStatus("Raise the supply voltage to forward-bias the diode.");
    render();
    renderResults();
  }

  /* ---------- Wiring ---------- */
  $("supply").addEventListener("input", function (e) { setSupply(Number(e.target.value)); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-step]"), function (btn) {
    btn.addEventListener("click", function () {
      setSupply(state.supply + Number(btn.getAttribute("data-step")));
    });
  });
  $("rheo").addEventListener("input", function (e) {
    state.rheo = Number(e.target.value);
    setSupply(state.supply);
  });
  $("temp").addEventListener("input", function (e) {
    state.temp = Number(e.target.value);
    clearForChange("temperature");
    setSupply(state.supply);
  });
  $("diode").addEventListener("change", function (e) {
    state.diode = e.target.value === "ge" ? "ge" : "si";
    clearForChange("diode");
    setSupply(state.supply);
  });
  $("record").addEventListener("click", record);
  $("sweep").addEventListener("click", sweep);
  $("reset").addEventListener("click", reset);
  $("clear").addEventListener("click", function () {
    state.readings = [];
    setStatus("Readings cleared.");
    render();
    renderResults();
  });
  $("download").addEventListener("click", function () {
    var d = diode();
    var a = analyse(state.readings, d, state.temp);
    var rows = [
      ["Boltzmann constant from the diode forward characteristic"],
      ["Diode", d.name, "n", d.n, "T (K)", state.temp],
      ["S. no.", "E (V)", "R (ohm)", "V (V)", "I (mA)", "I (A)", "log10 I", "In fit"]
    ];
    state.readings.forEach(function (r, i) {
      rows.push([i + 1, r.e.toFixed(2), r.r, r.v.toFixed(3), r.mA.toFixed(2), (r.mA / 1000).toExponential(4),
        r.mA > 0 ? Math.log10(r.mA / 1000).toFixed(4) : "", r.mA >= FIT_MIN ? "yes" : "no"]);
    });
    if (a.fit) {
      rows.push([]);
      rows.push(["Slope (1/V)", a.fit.m.toFixed(5), "Intercept log10 Is", a.fit.c.toFixed(5), "R^2", a.fit.r2.toFixed(6)]);
      rows.push(["k (J/K)", a.k.toExponential(5), "Error (%)", a.err.toFixed(3)]);
    }
    V.downloadCSV("boltzmann-constant.csv", rows);
  });

  render();
  renderResults();
})();
