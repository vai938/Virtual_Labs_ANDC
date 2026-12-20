/*
 * Zener diode simulation: V–I characteristic and voltage regulator.
 *
 * Diode model (junction voltage Vj, current I positive in the forward
 * direction, VT = kT/q at 300 K):
 *
 *     I(Vj) = Is·[exp(Vj/VT) − 1] − IZT·exp((−Vj − Vbv)/VT) + GL·Vj
 *
 * The first term is the ordinary forward diode (Is = 2 × 10⁻¹⁵ A, so the
 * forward voltage is about 0.7 V at 1 mA). The second is reverse breakdown,
 * with Vbv = VZ − IZT·rz so that the terminal voltage Vj + I·rz equals the
 * rated VZ at the test current IZT = 20 mA. GL is a small leakage
 * conductance. The Zener resistance rz is in series with the junction.
 *
 * Every circuit is solved by bisection on the junction voltage: the
 * mismatch in the circuit equation falls steadily as the junction voltage
 * rises, so the root is unique.
 *
 * Characteristic circuit: supply E (applied with either polarity), series
 * resistor Rs, milliammeter and diode, voltmeter across the diode.
 * Regulator: input Vi, series resistor Rs, then the reverse-biased diode in
 * parallel with the load RL.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };

  var VT = (1.380649e-23 * 300) / 1.602176634e-19;
  var IS = 2e-15;          // A
  var IZT = 0.02;          // A, test current for the rated VZ
  var GL = 1e-8;           // S, reverse leakage
  var I_FULL = 20;         // mA, milliammeter range in the characteristic circuit
  var P_RATED = 1;         // W, assumed power rating
  var ZENERS = {
    "9.1": { vz: 9.1, rz: 5 },
    "5.1": { vz: 5.1, rz: 7 }
  };

  var DEFAULTS = { mode: "char", zener: "9.1", bias: "fwd", supply: 0, rsChar: 1000, rsReg: 100, vi: 0, rl: 1000 };

  var state = {};
  var charReadings = [];   // { bias, v, mA } with v and mA as positive magnitudes
  var lineReadings = [];   // { vi, vo, iz }
  var loadReadings = [];   // { rl, vo, il, iz }
  var lineCond = null;
  var loadCond = null;
  var plots = { vi: null, line: null, load: null };
  var powerWarned = false;

  /* ---------- Physics ---------- */
  function ex(x) {
    return Math.exp(Math.min(x, 700));
  }

  function deviceCurrent(vj, z) {
    var vbv = z.vz - IZT * z.rz;
    return IS * (ex(vj / VT) - 1) - IZT * ex((-vj - vbv) / VT) + GL * vj;
  }

  // Characteristic circuit. s is the supply as seen by the diode:
  // positive in forward bias, negative in reverse bias.
  function solveSeries(s, rs, z) {
    var lo = Math.min(0, s);
    var hi = Math.max(0, s);
    for (var k = 0; k < 120; k++) {
      var mid = (lo + hi) / 2;
      if (s - mid - deviceCurrent(mid, z) * (rs + z.rz) > 0) lo = mid;
      else hi = mid;
    }
    var vj = (lo + hi) / 2;
    var i = deviceCurrent(vj, z);
    return { v: vj + i * z.rz, i: i };
  }

  // Regulator. Unknown: reverse junction voltage vr ≥ 0.
  function solveRegulator(vi, rs, rl, z) {
    function at(vr) {
      var iz = -deviceCurrent(-vr, z);
      var vo = vr + iz * z.rz;
      return { f: (vi - vo) / rs - iz - vo / rl, vo: vo, iz: iz };
    }
    if (!(vi > 0)) return { vo: 0, iz: 0, is: 0, il: 0 };
    var lo = 0;
    var hi = vi;
    for (var k = 0; k < 120; k++) {
      var mid = (lo + hi) / 2;
      if (at(mid).f > 0) lo = mid;
      else hi = mid;
    }
    var r = at((lo + hi) / 2);
    return { vo: r.vo, iz: r.iz, is: (vi - r.vo) / rs, il: r.vo / rl };
  }

  function interpolateAt(points, target) {
    // points: [[current mA, voltage]] sorted by current
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1];
      var b = points[i];
      if (a[0] <= target && b[0] >= target && b[0] > a[0]) {
        return a[1] + ((target - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
      }
    }
    return null;
  }

  function slopeFit(points) {
    var n = points.length;
    if (n < 2) return null;
    var sx = 0, sy = 0, sxx = 0, sxy = 0;
    points.forEach(function (p) { sx += p[0]; sy += p[1]; sxx += p[0] * p[0]; sxy += p[0] * p[1]; });
    var den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-15) return null;
    return (n * sxy - sx * sy) / den;
  }

  function characteristicSummary(readings) {
    function sortedPts(bias) {
      return readings.filter(function (r) { return r.bias === bias; })
        .map(function (r) { return [r.mA, r.v]; })
        .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    }
    var fwd = sortedPts("fwd");
    var rev = sortedPts("rev");
    var high = rev.filter(function (p) { return p[0] >= 5; }).map(function (p) { return [p[0] / 1000, p[1]]; });
    return {
      knee: interpolateAt(fwd, 1),
      vz: interpolateAt(rev, 1),
      rz: slopeFit(high)
    };
  }

  /* ---------- Meters ---------- */
  function charMeter() {
    var z = ZENERS[state.zener];
    var s = state.bias === "fwd" ? state.supply : -state.supply;
    var sol = solveSeries(s, state.rsChar, z);
    var mag = Math.abs(sol.v);
    var mA = Math.round(Math.abs(sol.i) * 1e5) / 100;
    var res = state.bias === "fwd" ? 1000 : 100;       // 2 V range: 1 mV, 30 V range: 10 mV
    return {
      v: Math.round(mag * res) / res,
      digits: state.bias === "fwd" ? 3 : 2,
      mA: mA,
      over: mA > I_FULL - 0.005,
      power: Math.abs(sol.v * sol.i)
    };
  }

  function regMeter() {
    var z = ZENERS[state.zener];
    var sol = solveRegulator(state.vi, state.rsReg, state.rl, z);
    function r2(x) { return Math.round(x * 100) / 100; }
    return {
      vo: r2(sol.vo),
      is: r2(sol.is * 1000),
      iz: r2(sol.iz * 1000),
      il: r2(sol.il * 1000),
      power: sol.vo * sol.iz
    };
  }

  /* ---------- Small helpers ---------- */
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

  function emptyRow(body, cols, text) {
    var tr = document.createElement("tr");
    var td = document.createElement("td");
    td.colSpan = cols;
    td.className = "t-left";
    var hint = document.createElement("span");
    hint.className = "field__hint";
    hint.textContent = text;
    td.appendChild(hint);
    tr.appendChild(td);
    body.appendChild(tr);
  }

  function fillTable(body, rows, cols, emptyText) {
    body.textContent = "";
    if (!rows.length) { emptyRow(body, cols, emptyText); return; }
    var frag = document.createDocumentFragment();
    rows.forEach(function (cells) {
      var tr = document.createElement("tr");
      cells.forEach(function (v) {
        var td = document.createElement("td");
        td.textContent = v;
        tr.appendChild(td);
      });
      frag.appendChild(tr);
    });
    body.appendChild(frag);
  }

  function emptyPlot(key, host, text) {
    host.textContent = "";
    host.classList.remove("plot");
    var p = document.createElement("p");
    p.className = "sim-empty";
    p.textContent = text;
    host.appendChild(p);
    plots[key] = null;
  }

  function showPlot(key, host, opts) {
    if (plots[key]) plots[key].update(opts);
    else { host.textContent = ""; plots[key] = V.plot(host, opts); }
  }

  // One running warning at a time: over range (characteristic circuit only)
  // or over the power rating. Clears itself when the condition goes away.
  function alertCheck(over, p) {
    if (over) {
      setStatus("The current is above the 20 mA range of the milliammeter. Lower the supply or raise the series resistor.", "warn");
      powerWarned = true;
    } else if (p > P_RATED) {
      setStatus("The diode is dissipating " + p.toFixed(2) + " W, above its assumed 1 W rating. In the laboratory it would overheat: lower the supply or raise the series resistor.", "warn");
      powerWarned = true;
    } else if (powerWarned) {
      setStatus("The current and the diode power are back within range.");
      powerWarned = false;
    }
  }

  /* ---------- Render ---------- */
  function renderControls() {
    $("supply-out").textContent = state.supply.toFixed(2) + " V";
    $("rs-char-out").textContent = state.rsChar + " Ω";
    $("rs-reg-out").textContent = state.rsReg + " Ω";
    $("vi-out").textContent = state.vi.toFixed(1) + " V";
    $("rl-out").textContent = state.rl + " Ω";
    [["supply", state.supply], ["rs-char", state.rsChar], ["rs-reg", state.rsReg], ["vi", state.vi], ["rl", state.rl]].forEach(function (p) {
      $(p[0]).value = String(p[1]);
      V.syncRange($(p[0]));
    });
    $("zener").value = state.zener;
    Array.prototype.forEach.call(document.querySelectorAll('input[name="bias"]'), function (r) { r.checked = r.value === state.bias; });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'), function (r) { r.checked = r.value === state.mode; });
  }

  function renderMode() {
    var reg = state.mode === "reg";
    // SVG elements have no hidden property, so set the attribute.
    $("char-svg").toggleAttribute("hidden", reg);
    $("reg-svg").toggleAttribute("hidden", !reg);
    $("char-controls").hidden = reg;
    $("reg-controls").hidden = !reg;
    $("char-results").hidden = reg;
    $("reg-results").hidden = !reg;
    Array.prototype.forEach.call(document.querySelectorAll(".readout[data-mode]"), function (el) {
      el.hidden = el.getAttribute("data-mode") !== state.mode;
    });
    $("stage-title").textContent = reg ? "Regulator circuit" : "Characteristic circuit";
    $("panel-help").textContent = reg
      ? "Raise the input for line regulation, or keep the input above VZ and change the load for load regulation."
      : "Choose the bias, raise the supply in small steps and record the voltmeter and milliammeter readings.";
  }

  function renderStage() {
    var circuit = $("circuit");
    if (state.mode === "char") {
      var m = charMeter();
      var fwd = state.bias === "fwd";
      $("zener-sym").setAttribute("transform", fwd ? "" : "matrix(-1 0 0 1 924 0)");
      $("svg-c-bias").textContent = fwd ? "forward bias" : "reverse bias";
      $("svg-c-e").textContent = "E = " + state.supply.toFixed(2) + " V";
      $("svg-c-v").textContent = m.v.toFixed(m.digits) + " V";
      $("svg-c-i").textContent = m.over ? "Over range" : m.mA.toFixed(2) + " mA";
      setUnit($("ro-e"), state.supply.toFixed(2), "V");
      setUnit($("ro-v"), m.v.toFixed(m.digits), "V");
      if (m.over) $("ro-i").textContent = "Over range";
      else setUnit($("ro-i"), m.mA.toFixed(2), "mA");
      setUnit($("ro-p"), (m.power * 1000).toFixed(m.power < 0.01 ? 2 : 0), "mW");
      circuit.classList.toggle("is-live", m.mA > 0);
      circuit.classList.toggle("is-over", m.over || m.power > P_RATED);
      $("record-char").disabled = m.over;
    } else {
      var r = regMeter();
      $("svg-r-vi").textContent = "Vi = " + state.vi.toFixed(1) + " V";
      $("svg-r-vo").textContent = r.vo.toFixed(2) + " V";
      $("svg-r-is").textContent = "Is = " + r.is.toFixed(2) + " mA";
      $("svg-r-iz").textContent = "IZ = " + r.iz.toFixed(2) + " mA";
      $("svg-r-il").textContent = "IL = " + r.il.toFixed(2) + " mA";
      setUnit($("ro-vi"), state.vi.toFixed(1), "V");
      setUnit($("ro-vo"), r.vo.toFixed(2), "V");
      setUnit($("ro-is"), r.is.toFixed(2), "mA");
      setUnit($("ro-iz"), r.iz.toFixed(2), "mA");
      setUnit($("ro-il"), r.il.toFixed(2), "mA");
      setUnit($("ro-p"), (r.power * 1000).toFixed(r.power < 0.01 ? 2 : 0), "mW");
      circuit.classList.toggle("is-live", state.vi > 0);
      circuit.classList.toggle("is-over", r.power > P_RATED);
      circuit.classList.toggle("is-zener-on", r.iz >= 1);

      var z = ZENERS[state.zener];
      var viMin = z.vz * (1 + state.rsReg / state.rl);
      setUnit($("sum-vimin"), viMin.toFixed(2), "V");
      if (state.vi > z.vz) setUnit($("sum-rlmin"), (z.vz * state.rsReg / (state.vi - z.vz)).toFixed(0), "Ω");
      else $("sum-rlmin").textContent = "Raise Vi above VZ";
      $("sum-state").textContent = r.iz >= 1 ? "In breakdown: regulating" : "Not conducting: Vo follows the divider";
    }
    $("clear-char").disabled = !charReadings.length;
    $("download-char").disabled = !charReadings.length;
    $("clear-reg").disabled = !lineReadings.length && !loadReadings.length;
    $("download-reg").disabled = !lineReadings.length && !loadReadings.length;
  }

  function renderCharResults() {
    var fwd = charReadings.filter(function (r) { return r.bias === "fwd"; });
    var rev = charReadings.filter(function (r) { return r.bias === "rev"; });
    fillTable($("fwd-body"), fwd.map(function (r, i) { return [i + 1, r.v.toFixed(3), r.mA.toFixed(2)]; }), 3, "Record forward-bias readings to fill the table.");
    fillTable($("rev-body"), rev.map(function (r, i) { return [i + 1, r.v.toFixed(2), r.mA.toFixed(2)]; }), 3, "Record reverse-bias readings to fill the table.");

    var s = characteristicSummary(charReadings);
    if (s.knee !== null) setUnit($("sum-knee"), s.knee.toFixed(3), "V");
    else $("sum-knee").textContent = "Need forward readings on both sides of 1 mA";
    if (s.vz !== null) setUnit($("sum-vz"), s.vz.toFixed(2), "V");
    else $("sum-vz").textContent = "Need reverse readings on both sides of 1 mA";
    if (s.rz !== null && s.rz > 0) setUnit($("sum-rz"), s.rz.toFixed(1), "Ω");
    else $("sum-rz").textContent = "Need two reverse readings above 5 mA";
    ["sum-knee", "sum-vz", "sum-rz"].forEach(function (id) {
      $(id).parentNode.classList.toggle("readout--text", !$(id).querySelector("small"));
    });

    var host = $("plot-vi");
    if (!charReadings.length) { emptyPlot("vi", host, "Record readings to plot the characteristic."); return; }
    var z = ZENERS[state.zener];
    var curve = [];
    var vbv = z.vz - IZT * z.rz;
    for (var k = 0; k <= 400; k++) {
      var vj = -vbv - 0.25 + ((vbv + 0.25 + 0.85) * k) / 400;
      var i = deviceCurrent(vj, z);
      if (Math.abs(i) * 1000 <= 24) curve.push([vj + i * z.rz, i * 1000]);
      else curve.push([NaN, NaN]);
    }
    var vMax = Math.max(z.vz + 1, rev.reduce(function (m, r) { return Math.max(m, r.v); }, 0) + 0.5);
    var opts = {
      label: "Zener diode current against voltage: forward readings in the first quadrant and reverse readings in the third, with the diode model",
      xLabel: "V (V)",
      yLabel: "I (mA)",
      x: { min: -vMax, max: 1.5 },
      y: { min: -22, max: 22 },
      aspect: 0.55,
      series: [
        { name: "Diode model", points: curve, style: "line", color: "muted", dashed: true, width: 1.5 },
        { name: "Forward", points: fwd.map(function (r) { return [r.v, r.mA]; }), style: "points", color: 1 },
        { name: "Reverse", points: rev.map(function (r) { return [-r.v, -r.mA]; }), style: "points", color: 2 }
      ]
    };
    showPlot("vi", host, opts);
  }

  function renderRegResults() {
    fillTable($("line-body"), lineReadings.map(function (r, i) { return [i + 1, r.vi.toFixed(1), r.vo.toFixed(2), r.iz.toFixed(2)]; }), 4, "Record line-regulation readings to fill the table.");
    fillTable($("load-body"), loadReadings.map(function (r, i) { return [i + 1, r.rl, r.vo.toFixed(2), r.il.toFixed(2), r.iz.toFixed(2)]; }), 5, "Record load-regulation readings to fill the table.");
    $("line-cond").textContent = lineCond
      ? "Taken with RL = " + lineCond.rl + " Ω and Rs = " + lineCond.rs + " Ω, " + lineCond.zener + " V Zener. Changing RL, Rs or the diode clears them."
      : "Readings are taken at one load; changing RL, Rs or the diode clears them.";
    $("load-cond").textContent = loadCond
      ? "Taken with Vi = " + loadCond.vi.toFixed(1) + " V and Rs = " + loadCond.rs + " Ω, " + loadCond.zener + " V Zener. Changing Vi, Rs or the diode clears them."
      : "Readings are taken at one input; changing Vi, Rs or the diode clears them.";

    var z = ZENERS[state.zener];
    if (!lineReadings.length) emptyPlot("line", $("plot-line"), "Record line-regulation readings to plot Vo against Vi.");
    else {
      var rl = lineCond.rl;
      var rs = lineCond.rs;
      var maxVi = Math.max(20, lineReadings.reduce(function (m, r) { return Math.max(m, r.vi); }, 0));
      showPlot("line", $("plot-line"), {
        label: "Recorded output voltage against input voltage, with the potential divider line without the diode",
        xLabel: "Vi (V)",
        yLabel: "Vo (V)",
        x: { min: 0, max: maxVi },
        y: { min: 0, max: Math.max(z.vz * 1.6, 1) },
        aspect: 0.72,
        series: [
          { name: "Without the diode", points: [[0, 0], [maxVi, (maxVi * rl) / (rs + rl)]], style: "line", color: "muted", dashed: true, width: 1.5 },
          { name: "Recorded", points: lineReadings.map(function (r) { return [r.vi, r.vo]; }).sort(function (a, b) { return a[0] - b[0]; }), style: "both", color: 1 }
        ]
      });
    }
    if (!loadReadings.length) emptyPlot("load", $("plot-load"), "Record load-regulation readings to plot Vo against RL.");
    else {
      var vi = loadCond.vi;
      var rs2 = loadCond.rs;
      var div = [];
      for (var r = 50; r <= 2000; r += 25) div.push([r, (vi * r) / (rs2 + r)]);
      showPlot("load", $("plot-load"), {
        label: "Recorded output voltage against load resistance, with the potential divider curve without the diode",
        xLabel: "RL (Ω)",
        yLabel: "Vo (V)",
        x: { min: 0, max: 2000 },
        y: { min: 0, max: Math.max(vi, z.vz) * 1.1 },
        aspect: 0.72,
        series: [
          { name: "Without the diode", points: div, style: "line", color: "muted", dashed: true, width: 1.5 },
          { name: "Recorded", points: loadReadings.map(function (x) { return [x.rl, x.vo]; }).sort(function (a, b) { return a[0] - b[0]; }), style: "both", color: 1 }
        ]
      });
    }
  }

  function renderAll() {
    renderControls();
    renderMode();
    renderStage();
    renderCharResults();
    renderRegResults();
  }

  /* ---------- Actions ---------- */
  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function setSupply(v) {
    state.supply = clamp(Math.round(v * 100) / 100, 0, 30);
    var m = charMeter();
    alertCheck(m.over, m.power);
    renderControls();
    renderStage();
  }

  function clearLine(reason) {
    if (lineReadings.length) setStatus("Line-regulation readings cleared because " + reason + " changed.", "warn");
    lineReadings = [];
    lineCond = null;
  }

  function clearLoad(reason) {
    if (loadReadings.length) setStatus("Load-regulation readings cleared because " + reason + " changed.", "warn");
    loadReadings = [];
    loadCond = null;
  }

  function regChanged() {
    var r = regMeter();
    alertCheck(false, r.power);
    renderControls();
    renderStage();
    renderRegResults();
  }

  function recordChar() {
    var m = charMeter();
    if (m.over) { setStatus("The milliammeter is over range, so this reading cannot be recorded.", "warn"); return; }
    charReadings.push({ bias: state.bias, v: m.v, mA: m.mA });
    setStatus((state.bias === "fwd" ? "Forward" : "Reverse") + " reading recorded: " + m.v.toFixed(m.digits) + " V, " + m.mA.toFixed(2) + " mA.", "ok");
    renderStage();
    renderCharResults();
  }

  function sweepChar() {
    var z = ZENERS[state.zener];
    var list = [];
    var e;
    if (state.bias === "fwd") {
      for (e = 1; e <= 10; e++) list.push(e / 10);
      [1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30].forEach(function (x) { list.push(x); });
    } else {
      for (e = 1; e <= 30; e++) list.push(e);
      for (e = Math.round((z.vz - 0.5) * 10); e <= Math.round((z.vz + 1.5) * 10); e++) list.push(e / 10);
      list = list.filter(function (x, i, a) { return a.indexOf(x) === i; }).sort(function (a, b) { return a - b; });
    }
    var saved = state.supply;
    var added = 0;
    var skipped = 0;
    list.forEach(function (x) {
      state.supply = x;
      var m = charMeter();
      if (m.over) { skipped++; return; }
      charReadings.push({ bias: state.bias, v: m.v, mA: m.mA });
      added++;
    });
    state.supply = saved;
    setStatus(added + " " + (state.bias === "fwd" ? "forward" : "reverse") + " readings recorded" + (skipped ? "; " + skipped + " supply steps above 20 mA were skipped." : "."), "ok");
    renderStage();
    renderCharResults();
  }

  function recordLine() {
    var r = regMeter();
    if (!lineCond) lineCond = { rl: state.rl, rs: state.rsReg, zener: state.zener };
    lineReadings.push({ vi: state.vi, vo: r.vo, iz: r.iz });
    setStatus("Line reading recorded: Vi = " + state.vi.toFixed(1) + " V, Vo = " + r.vo.toFixed(2) + " V.", "ok");
    renderStage();
    renderRegResults();
  }

  function recordLoad() {
    var r = regMeter();
    if (!loadCond) loadCond = { vi: state.vi, rs: state.rsReg, zener: state.zener };
    loadReadings.push({ rl: state.rl, vo: r.vo, il: r.il, iz: r.iz });
    var msg = "Load reading recorded: RL = " + state.rl + " Ω, Vo = " + r.vo.toFixed(2) + " V.";
    if (state.vi <= ZENERS[state.zener].vz) msg += " The input is below VZ, so the diode cannot regulate: raise Vi for load regulation.";
    setStatus(msg, state.vi <= ZENERS[state.zener].vz ? "warn" : "ok");
    renderStage();
    renderRegResults();
  }

  function sweepLine() {
    var saved = state.vi;
    lineReadings = [];
    lineCond = { rl: state.rl, rs: state.rsReg, zener: state.zener };
    for (var k = 0; k <= 40; k++) {
      state.vi = k / 2;
      var r = regMeter();
      lineReadings.push({ vi: state.vi, vo: r.vo, iz: r.iz });
    }
    state.vi = saved;
    setStatus("41 line-regulation readings recorded for Vi = 0 to 20 V at RL = " + state.rl + " Ω.", "ok");
    renderStage();
    renderRegResults();
  }

  function sweepLoad() {
    var saved = state.rl;
    loadReadings = [];
    loadCond = { vi: state.vi, rs: state.rsReg, zener: state.zener };
    var list = [50, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700, 800, 1000, 1200, 1500, 2000];
    list.forEach(function (rl) {
      state.rl = rl;
      var r = regMeter();
      loadReadings.push({ rl: rl, vo: r.vo, il: r.il, iz: r.iz });
    });
    state.rl = saved;
    var msg = list.length + " load-regulation readings recorded for RL = 50 to 2000 Ω at Vi = " + state.vi.toFixed(1) + " V.";
    var low = state.vi <= ZENERS[state.zener].vz;
    if (low) msg += " Vi is below VZ, so the output never regulates: raise Vi and sweep again.";
    setStatus(msg, low ? "warn" : "ok");
    renderStage();
    renderRegResults();
  }

  function reset() {
    Object.keys(DEFAULTS).forEach(function (k) { state[k] = DEFAULTS[k]; });
    charReadings = [];
    lineReadings = [];
    loadReadings = [];
    lineCond = loadCond = null;
    powerWarned = false;
    setStatus("Choose the bias and raise the supply in small steps.");
    renderAll();
  }

  /* ---------- Wiring ---------- */
  Array.prototype.forEach.call(document.querySelectorAll('input[name="mode"]'), function (r) {
    r.addEventListener("change", function () {
      if (!r.checked) return;
      state.mode = r.value === "reg" ? "reg" : "char";
      powerWarned = false;
      setStatus(state.mode === "reg"
        ? "Raise the input voltage and watch the output settle at VZ."
        : "Choose the bias and raise the supply in small steps.");
      renderMode();
      renderStage();
    });
  });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="bias"]'), function (r) {
    r.addEventListener("change", function () {
      if (!r.checked) return;
      state.bias = r.value === "rev" ? "rev" : "fwd";
      state.supply = 0;
      powerWarned = false;
      setStatus(state.bias === "rev"
        ? "Reverse bias: the cathode is now positive. Raise the supply slowly through the breakdown."
        : "Forward bias: the anode is positive. Raise the supply slowly through the knee.");
      renderControls();
      renderStage();
    });
  });
  $("zener").addEventListener("change", function (e) {
    state.zener = ZENERS[e.target.value] ? e.target.value : "9.1";
    var had = charReadings.length || lineReadings.length || loadReadings.length;
    charReadings = [];
    lineReadings = [];
    loadReadings = [];
    lineCond = loadCond = null;
    setStatus(had ? "Readings cleared because the diode changed." : "", had ? "warn" : null);
    renderStage();
    renderCharResults();
    renderRegResults();
  });
  $("supply").addEventListener("input", function (e) { setSupply(Number(e.target.value)); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-step]"), function (b) {
    b.addEventListener("click", function () { setSupply(state.supply + Number(b.getAttribute("data-step"))); });
  });
  $("rs-char").addEventListener("input", function (e) {
    state.rsChar = Number(e.target.value);
    setSupply(state.supply);
  });
  $("rs-reg").addEventListener("input", function (e) {
    state.rsReg = Number(e.target.value);
    clearLine("Rs");
    clearLoad("Rs");
    regChanged();
  });
  function setVi(v) {
    state.vi = clamp(Math.round(v * 10) / 10, 0, 20);
    if (loadCond && loadCond.vi !== state.vi) clearLoad("Vi");
    regChanged();
  }
  $("vi").addEventListener("input", function (e) { setVi(Number(e.target.value)); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-vi]"), function (b) {
    b.addEventListener("click", function () { setVi(state.vi + Number(b.getAttribute("data-vi"))); });
  });
  $("rl").addEventListener("input", function (e) {
    state.rl = Number(e.target.value);
    if (lineCond && lineCond.rl !== state.rl) clearLine("RL");
    regChanged();
  });
  $("record-char").addEventListener("click", recordChar);
  $("sweep-char").addEventListener("click", sweepChar);
  $("record-line").addEventListener("click", recordLine);
  $("record-load").addEventListener("click", recordLoad);
  $("sweep-line").addEventListener("click", sweepLine);
  $("sweep-load").addEventListener("click", sweepLoad);
  $("reset").addEventListener("click", reset);
  $("clear-char").addEventListener("click", function () {
    charReadings = [];
    setStatus("Characteristic readings cleared.");
    renderStage();
    renderCharResults();
  });
  $("clear-reg").addEventListener("click", function () {
    lineReadings = [];
    loadReadings = [];
    lineCond = loadCond = null;
    setStatus("Regulator readings cleared.");
    renderStage();
    renderRegResults();
  });
  $("download-char").addEventListener("click", function () {
    var rows = [["Zener diode V-I characteristic", state.zener + " V Zener"], ["S. no.", "Bias", "Voltage (V)", "Current (mA)"]];
    charReadings.forEach(function (r, i) { rows.push([i + 1, r.bias === "fwd" ? "forward" : "reverse", r.v, r.mA.toFixed(2)]); });
    var s = characteristicSummary(charReadings);
    rows.push([]);
    rows.push(["Knee voltage at 1 mA (V)", s.knee === null ? "" : s.knee.toFixed(3), "VZ at 1 mA (V)", s.vz === null ? "" : s.vz.toFixed(3), "Dynamic resistance (ohm)", s.rz === null ? "" : s.rz.toFixed(2)]);
    V.downloadCSV("zener-characteristic.csv", rows);
  });
  $("download-reg").addEventListener("click", function () {
    var rows = [["Zener voltage regulator", state.zener + " V Zener"]];
    if (lineReadings.length) {
      rows.push(["Line regulation", "RL (ohm)", lineCond.rl, "Rs (ohm)", lineCond.rs]);
      rows.push(["S. no.", "Vi (V)", "Vo (V)", "IZ (mA)"]);
      lineReadings.forEach(function (r, i) { rows.push([i + 1, r.vi.toFixed(1), r.vo.toFixed(2), r.iz.toFixed(2)]); });
      rows.push([]);
    }
    if (loadReadings.length) {
      rows.push(["Load regulation", "Vi (V)", loadCond.vi.toFixed(1), "Rs (ohm)", loadCond.rs]);
      rows.push(["S. no.", "RL (ohm)", "Vo (V)", "IL (mA)", "IZ (mA)"]);
      loadReadings.forEach(function (r, i) { rows.push([i + 1, r.rl, r.vo.toFixed(2), r.il.toFixed(2), r.iz.toFixed(2)]); });
    }
    V.downloadCSV("zener-regulator.csv", rows);
  });

  Object.keys(DEFAULTS).forEach(function (k) { state[k] = DEFAULTS[k]; });
  setStatus("Choose the bias and raise the supply in small steps.");
  renderAll();
})();
