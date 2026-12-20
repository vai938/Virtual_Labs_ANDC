/*
 * First-order active low-pass filter simulation.
 *
 * Model: an RC network (R in series, C to ground) at the non-inverting
 * input of an op-amp wired as a non-inverting amplifier.
 *
 *     f_c = 1 / (2π R C)        A_F = 1 + R_F / R_1
 *     H(f) = A_F / (1 + j f/f_c)
 *     |A_v| = A_F / √(1 + (f/f_c)²)      φ = −atan(f/f_c)
 *
 * Optional 741 gain-bandwidth limit: the closed-loop amplifier then has a
 * second pole at f_p = GBW / A_F with GBW = 1 MHz, so H is multiplied by
 * 1 / (1 + j f/f_p).
 *
 * The op-amp output saturates at about ±13.5 V on ±15 V supplies. A
 * clipped output reads 27 V peak to peak on the CRO, and such readings are
 * flagged and left out of the cut-off and roll-off estimates.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };

  var GBW = 1e6;          // Hz, IC 741 unity-gain bandwidth
  var V_SAT = 13.5;       // V, output swing limit (peak)
  var F_MIN = 10;
  var F_MAX = 100000;
  var DEG = 180 / Math.PI;

  var DEFAULTS = { r: 15.9, c: 10e-9, r1: 10, rf: 10, vi: 1, f: 1000, gbw: false };

  var state = {
    r: DEFAULTS.r,       // kΩ
    c: DEFAULTS.c,       // F
    r1: DEFAULTS.r1,     // kΩ
    rf: DEFAULTS.rf,     // kΩ
    vi: DEFAULTS.vi,     // V peak to peak
    f: DEFAULTS.f,       // Hz
    gbw: DEFAULTS.gbw,
    readings: []
  };

  var plotGain = null;
  var plotPhase = null;

  /* ---------- Model ---------- */
  function cutoff(rk, c) {
    return 1 / (2 * Math.PI * rk * 1e3 * c);
  }

  function passGain(r1, rf) {
    return 1 + rf / r1;
  }

  // Complex response of the filter: returns { mag, phase (degrees) }.
  function response(f, p) {
    var fc = cutoff(p.r, p.c);
    var af = passGain(p.r1, p.rf);
    var x = f / fc;
    var mag = af / Math.sqrt(1 + x * x);
    var phase = -Math.atan(x);
    if (p.gbw) {
      var y = f / (GBW / af);
      mag /= Math.sqrt(1 + y * y);
      phase -= Math.atan(y);
    }
    return { mag: mag, phase: phase * DEG, fc: fc, af: af };
  }

  // What the CRO shows for an input of vi volts peak to peak.
  function measure(f, p) {
    var h = response(f, p);
    var ideal = h.mag * p.vi;                       // V p-p if nothing clipped
    var clipped = ideal / 2 > V_SAT;
    var vo = clipped ? 2 * V_SAT : ideal;
    return {
      f: f,
      vi: p.vi,
      vo: vo,
      gain: vo / p.vi,
      db: 20 * Math.log10(vo / p.vi),
      phase: h.phase,
      clipped: clipped,
      amp: h.mag * p.vi / 2                         // unclipped peak, for drawing
    };
  }

  // 1-2-5 sequence value at or above x.
  function nice125(x) {
    var mag = Math.pow(10, Math.floor(Math.log10(x)));
    var n = x / mag;
    var step = n <= 1 + 1e-9 ? 1 : n <= 2 + 1e-9 ? 2 : n <= 5 + 1e-9 ? 5 : 10;
    return step * mag;
  }

  function sweepFrequencies() {
    var out = [];
    for (var d = 1; d <= 100000; d *= 10) {
      [1, 2, 5].forEach(function (k) {
        var f = k * d;
        if (f >= F_MIN && f <= F_MAX) out.push(f);
      });
    }
    return out;                                     // 10, 20, 50, …, 100 000
  }

  // Cut-off from readings: where the gain falls through 0.707 A_F,
  // interpolating gain in dB linearly against log10 f.
  function measuredCutoff(readings, af) {
    var pts = readings.filter(function (r) { return !r.clipped; })
      .slice().sort(function (a, b) { return a.f - b.f; });
    var target = 20 * Math.log10(af / Math.SQRT2);
    for (var i = 1; i < pts.length; i++) {
      var a = pts[i - 1], b = pts[i];
      if (a.db >= target && b.db < target && b.f > a.f) {
        var la = Math.log10(a.f), lb = Math.log10(b.f);
        var t = (a.db - target) / (a.db - b.db);
        return Math.pow(10, la + t * (lb - la));
      }
    }
    return null;
  }

  // Roll-off: least-squares slope of gain (dB) against log10 f for
  // unclipped readings at or above 10 f_c.
  function rollOff(readings, fc) {
    var pts = readings.filter(function (r) { return !r.clipped && r.f >= 10 * fc * (1 - 1e-9); })
      .map(function (r) { return [Math.log10(r.f), r.db]; });
    var n = pts.length;
    if (n < 2) return null;
    var sx = 0, sy = 0, sxx = 0, sxy = 0;
    pts.forEach(function (p) { sx += p[0]; sy += p[1]; sxx += p[0] * p[0]; sxy += p[0] * p[1]; });
    var den = n * sxx - sx * sx;
    if (Math.abs(den) < 1e-12) return null;
    return { slope: (n * sxy - sx * sy) / den, n: n };
  }

  /* ---------- Formatting ---------- */
  function fmtFreq(f) {
    if (f >= 1000) return V.fmt(f / 1000, f >= 10000 ? 2 : 3) + " kHz";
    return V.fmt(f, f >= 100 ? 1 : 2) + " Hz";
  }

  function fmtTime(s) {
    if (s >= 1) return V.fmt(s, 3) + " s";
    if (s >= 1e-3) return V.fmt(s * 1e3, 3) + " ms";
    return V.fmt(s * 1e6, 3) + " μs";
  }

  function fmtVolt(v) {
    if (v >= 1) return V.fmt(v, 3) + " V";
    return V.fmt(v * 1e3, 3) + " mV";
  }

  function sig(n, digits) {
    if (!Number.isFinite(n)) return "–";
    if (n === 0) return "0";
    var d = Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(n))));
    return V.fmt(n, Math.min(d, 8));
  }

  function fixed(n, d) {
    var out = (Math.abs(n) < 0.5 * Math.pow(10, -d) ? 0 : n).toFixed(d);
    return out.replace("-", "−");
  }

  function setUnit(el, value, unit) {
    el.textContent = value;
    if (unit) {
      var small = document.createElement("small");
      small.textContent = unit;
      el.appendChild(small);
    }
  }

  function capacitorLabel(c) {
    if (c >= 1e-6) return V.fmt(c * 1e6, 3) + " μF";
    return V.fmt(c * 1e9, 3) + " nF";
  }

  /* ---------- Oscilloscope ---------- */
  var SCOPE_W = 500, SCOPE_H = 400, DIV = 50;
  var SVG_NS = "http://www.w3.org/2000/svg";

  function svgEl(name, attrs, parent) {
    var el = document.createElementNS(SVG_NS, name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    parent.appendChild(el);
    return el;
  }

  function buildGrid() {
    var g = $("scope-grid");
    var x, y;
    for (x = 0; x <= SCOPE_W; x += DIV) svgEl("line", { class: "scope__div", x1: x, y1: 0, x2: x, y2: SCOPE_H }, g);
    for (y = 0; y <= SCOPE_H; y += DIV) svgEl("line", { class: "scope__div", x1: 0, y1: y, x2: SCOPE_W, y2: y }, g);
    svgEl("line", { class: "scope__axis", x1: 0, y1: SCOPE_H / 2, x2: SCOPE_W, y2: SCOPE_H / 2 }, g);
    svgEl("line", { class: "scope__axis", x1: SCOPE_W / 2, y1: 0, x2: SCOPE_W / 2, y2: SCOPE_H }, g);
    for (x = 0; x <= SCOPE_W; x += DIV / 5) svgEl("line", { class: "scope__tick", x1: x, y1: SCOPE_H / 2 - 4, x2: x, y2: SCOPE_H / 2 + 4 }, g);
    for (y = 0; y <= SCOPE_H; y += DIV / 5) svgEl("line", { class: "scope__tick", x1: SCOPE_W / 2 - 4, y1: y, x2: SCOPE_W / 2 + 4, y2: y }, g);
  }

  function tracePath(amp, phaseDeg, cycles, vdiv, clip) {
    var n = 400;
    var d = "";
    var ph = phaseDeg / DEG;
    for (var i = 0; i <= n; i++) {
      var t = i / n;                                 // fraction of the screen
      var v = amp * Math.sin(2 * Math.PI * cycles * t + ph);
      if (clip) v = Math.max(-V_SAT, Math.min(V_SAT, v));
      var y = SCOPE_H / 2 - (v / vdiv) * DIV;
      y = Math.max(-2, Math.min(SCOPE_H + 2, y));
      d += (i ? "L" : "M") + (t * SCOPE_W).toFixed(1) + " " + y.toFixed(1);
    }
    return d;
  }

  function drawScope(m) {
    var tdiv = nice125((2 / m.f) / 10);              // at least two cycles on 10 divisions
    var cycles = m.f * tdiv * 10;
    var inAmp = m.vi / 2;
    var outAmp = Math.min(m.amp, V_SAT);
    var vdiv1 = nice125(Math.max(inAmp / 3.6, 1e-3));
    var vdiv2 = nice125(Math.max(outAmp / 3.6, 1e-3));
    $("trace-in").setAttribute("d", tracePath(inAmp, 0, cycles, vdiv1, false));
    $("trace-out").setAttribute("d", tracePath(m.amp, m.phase, cycles, vdiv2, true));
    $("ch1-scale").textContent = fmtVolt(vdiv1) + "/div";
    $("ch2-scale").textContent = fmtVolt(vdiv2) + "/div";
    $("time-scale").textContent = fmtTime(tdiv) + "/div";
  }

  /* ---------- Render ---------- */
  function params() {
    return { r: state.r, c: state.c, r1: state.r1, rf: state.rf, vi: state.vi, gbw: state.gbw };
  }

  function render() {
    var p = params();
    var m = measure(state.f, p);
    var h = response(state.f, p);
    drawScope(m);

    setUnit($("ro-f"), fmtFreq(state.f).replace(/ (k?Hz)$/, ""), state.f >= 1000 ? "kHz" : "Hz");
    setUnit($("ro-fc"), fmtFreq(h.fc).replace(/ (k?Hz)$/, ""), h.fc >= 1000 ? "kHz" : "Hz");
    setUnit($("ro-vo"), sig(m.vo, 3), "V p-p");
    $("ro-gain").textContent = sig(m.gain, 3);
    setUnit($("ro-db"), fixed(m.db, 2), "dB");
    setUnit($("ro-phase"), fixed(m.phase, 1), "°");
    $("stage-state").innerHTML = "<var>f</var><sub>c</sub> = " + fmtFreq(h.fc) + ", <var>A</var><sub>F</sub> = " + V.fmt(h.af, 3);   // numbers only, no user text

    $("f-out").textContent = fmtFreq(state.f);
    $("vi-out").textContent = V.fmt(state.vi, 1) + " V";
    var logf = $("logf");
    logf.value = String(Math.log10(state.f));
    logf.setAttribute("aria-valuetext", fmtFreq(state.f));
    V.syncRange(logf);
    var vi = $("vi");
    vi.value = String(state.vi);
    V.syncRange(vi);
    if (document.activeElement !== $("f-num")) $("f-num").value = String(Math.round(state.f * 100) / 100);

    var locked = state.readings.length > 0;
    ["r", "c", "r1", "rf", "gbw"].forEach(function (id) { $(id).disabled = locked; });
    $("lock-hint").hidden = !locked;
    $("clear").disabled = !locked;
    $("download").disabled = !locked;

    $("clip-note").hidden = !m.clipped;
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function renderResults() {
    var body = $("table-body");
    body.textContent = "";
    var rows = state.readings.slice().sort(function (a, b) { return a.f - b.f; });
    if (!rows.length) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 7;
      td.className = "t-left";
      var hint = document.createElement("span");
      hint.className = "field__hint";
      hint.textContent = "Record readings, or record a sweep, to fill the table.";
      td.appendChild(hint);
      tr.appendChild(td);
      body.appendChild(tr);
    } else {
      rows.forEach(function (r, i) {
        var row = document.createElement("tr");
        [i + 1, sig(r.f, 4), V.fmt(r.vi, 2), sig(r.vo, 3) + (r.clipped ? " (clipped)" : ""), sig(r.gain, 3), fixed(r.db, 2), fixed(r.phase, 1)].forEach(function (v) {
          var cell = document.createElement("td");
          cell.textContent = v;
          row.appendChild(cell);
        });
        body.appendChild(row);
      });
    }

    var p = params();
    var fc = cutoff(p.r, p.c);
    var af = passGain(p.r1, p.rf);
    var fcm = measuredCutoff(state.readings, af);
    var ro = rollOff(state.readings, fc);
    var low = rows.filter(function (r) { return !r.clipped; })[0];

    setUnit($("sum-fc"), sig(fc, 4), "Hz");
    $("sum-af").textContent = V.fmt(af, 3);
    if (fcm) setUnit($("sum-fcm"), sig(fcm, 4), "Hz");
    else $("sum-fcm").textContent = "–";
    $("sum-err").textContent = fcm ? V.fmt(((fcm - fc) / fc) * 100, 2) + " %" : "–";
    $("sum-pass").textContent = low ? sig(low.gain, 3) + " at " + fmtFreq(low.f) : "–";
    if (ro) setUnit($("sum-roll"), fixed(ro.slope, 1), "dB/decade");
    else $("sum-roll").textContent = "–";

    drawPlots(rows, p, fc, af, fcm);
  }

  function drawPlots(rows, p, fc, af, fcm) {
    var hostG = $("plot-gain");
    var hostP = $("plot-phase");
    if (!rows.length) {
      plotGain = plotPhase = null;
      hostG.textContent = "";
      hostP.textContent = "";
      var e1 = document.createElement("p");
      e1.className = "sim-empty";
      e1.textContent = "Record readings to plot the gain against frequency.";
      hostG.appendChild(e1);
      var e2 = document.createElement("p");
      e2.className = "sim-empty";
      e2.textContent = "Record readings to plot the phase against frequency.";
      hostP.appendChild(e2);
      return;
    }
    var theoG = [], theoP = [];
    for (var lf = 1; lf <= 5.0001; lf += 0.02) {
      var h = response(Math.pow(10, lf), p);
      theoG.push([lf, 20 * Math.log10(h.mag)]);
      theoP.push([lf, h.phase]);
    }
    var ok = rows.filter(function (r) { return !r.clipped; });
    var clipped = rows.filter(function (r) { return r.clipped; });
    var seriesG = [
      { name: "Theory", points: theoG, style: "line", color: "muted", dashed: true, width: 1.5 },
      { name: "Recorded", points: ok.map(function (r) { return [Math.log10(r.f), r.db]; }), style: "points", color: 1 }
    ];
    if (clipped.length) seriesG.push({ name: "Clipped", points: clipped.map(function (r) { return [Math.log10(r.f), r.db]; }), style: "points", color: 3, hollow: true });
    var optsG = {
      label: "Recorded gain in decibels against log of frequency, with the theoretical curve",
      xLabel: "log₁₀ f (Hz)",
      yLabel: "Gain (dB)",
      x: { min: 1, max: 5 },
      aspect: 0.7,
      series: seriesG,
      marks: fcm ? [{ x: Math.log10(fcm), y: 20 * Math.log10(af / Math.SQRT2), label: "fc " + fmtFreq(fcm), color: 2 }] : []
    };
    var optsP = {
      label: "Recorded phase in degrees against log of frequency, with the theoretical curve",
      xLabel: "log₁₀ f (Hz)",
      yLabel: "Phase (°)",
      x: { min: 1, max: 5 },
      y: { min: p.gbw ? -180 : -90, max: 0 },
      aspect: 0.7,
      series: [
        { name: "Theory", points: theoP, style: "line", color: "muted", dashed: true, width: 1.5 },
        { name: "Recorded", points: rows.map(function (r) { return [Math.log10(r.f), r.phase]; }), style: "points", color: 1 }
      ]
    };
    if (plotGain) plotGain.update(optsG);
    else { hostG.textContent = ""; plotGain = V.plot(hostG, optsG); }
    if (plotPhase) plotPhase.update(optsP);
    else { hostP.textContent = ""; plotPhase = V.plot(hostP, optsP); }
  }

  /* ---------- Input handling ---------- */
  function readNumber(id, min, max, label, unit) {
    var el = $(id);
    var raw = el.value.trim();
    var n = Number(raw);
    if (raw === "" || !Number.isFinite(n) || n < min || n > max) {
      el.setAttribute("aria-invalid", "true");
      setStatus(label + " must be between " + min + " and " + max + " " + unit + ". The last valid value is still in use.", "error");
      return null;
    }
    el.removeAttribute("aria-invalid");
    return n;
  }

  function setFrequency(f) {
    state.f = Math.max(F_MIN, Math.min(F_MAX, f));
    render();
  }

  function onComponent() {
    var r = readNumber("r", 1, 100, "R", "kΩ");
    var r1 = readNumber("r1", 1, 100, "R₁", "kΩ");
    var rf = readNumber("rf", 0, 100, "RF", "kΩ");
    if (r === null || r1 === null || rf === null) return;
    state.r = r;
    state.r1 = r1;
    state.rf = rf;
    state.c = Number($("c").value);
    var h = response(state.f, params());
    setStatus("fc = 1/(2πRC) = " + fmtFreq(h.fc) + " with R = " + V.fmt(r, 2) + " kΩ and C = " + capacitorLabel(state.c) + "; AF = 1 + RF/R1 = " + V.fmt(h.af, 3) + ".");
    render();
  }

  function record() {
    var m = measure(state.f, params());
    state.readings = state.readings.filter(function (r) { return Math.abs(r.f - m.f) > 1e-9 * m.f; });
    state.readings.push(m);
    if (m.clipped) {
      setStatus("Reading recorded at " + fmtFreq(m.f) + ", but the output is clipped at ±13.5 V, so the gain is wrong. Reduce the input amplitude and record it again.", "warn");
    } else {
      setStatus("Reading recorded at " + fmtFreq(m.f) + ": Vo = " + sig(m.vo, 3) + " V p-p, gain " + sig(m.gain, 3) + " (" + fixed(m.db, 2) + " dB).", "ok");
    }
    render();
    renderResults();
  }

  function sweep() {
    var p = params();
    var anyClip = false;
    sweepFrequencies().forEach(function (f) {
      var m = measure(f, p);
      anyClip = anyClip || m.clipped;
      state.readings = state.readings.filter(function (r) { return Math.abs(r.f - f) > 1e-9 * f; });
      state.readings.push(m);
    });
    if (anyClip) setStatus("Sweep recorded from 10 Hz to 100 kHz. Some outputs are clipped at ±13.5 V; reduce the input amplitude and sweep again for correct gains.", "warn");
    else setStatus("Sweep recorded: 13 readings from 10 Hz to 100 kHz in 1-2-5 steps. Add readings close to fc for a better estimate of the cut-off.", "ok");
    render();
    renderResults();
  }

  function reset() {
    state.r = DEFAULTS.r;
    state.c = DEFAULTS.c;
    state.r1 = DEFAULTS.r1;
    state.rf = DEFAULTS.rf;
    state.vi = DEFAULTS.vi;
    state.f = DEFAULTS.f;
    state.gbw = DEFAULTS.gbw;
    state.readings = [];
    $("r").value = String(DEFAULTS.r);
    $("c").value = String(DEFAULTS.c);
    $("r1").value = String(DEFAULTS.r1);
    $("rf").value = String(DEFAULTS.rf);
    $("gbw").checked = false;
    ["r", "r1", "rf", "f-num"].forEach(function (id) { $(id).removeAttribute("aria-invalid"); });
    $("f-num").value = String(DEFAULTS.f);
    setStatus("Set the components, then change the frequency and record readings.");
    render();
    renderResults();
  }

  /* ---------- Wiring ---------- */
  buildGrid();

  ["r", "r1", "rf"].forEach(function (id) { $(id).addEventListener("input", onComponent); });
  $("c").addEventListener("change", onComponent);
  $("gbw").addEventListener("change", function (e) {
    state.gbw = e.target.checked;
    setStatus(state.gbw
      ? "Gain–bandwidth limit on: a second pole at 1 MHz/AF = " + fmtFreq(GBW / passGain(state.r1, state.rf)) + " steepens the response at high frequencies."
      : "Ideal op-amp: only the RC network shapes the response.");
    render();
  });
  $("vi").addEventListener("input", function (e) {
    state.vi = Number(e.target.value);
    render();
  });
  $("logf").addEventListener("input", function (e) {
    setFrequency(Math.pow(10, Number(e.target.value)));
  });
  $("f-num").addEventListener("change", function () {
    var f = readNumber("f-num", F_MIN, F_MAX, "Frequency", "Hz");
    if (f === null) return;
    setStatus("");
    setFrequency(f);
  });
  Array.prototype.forEach.call(document.querySelectorAll("[data-factor]"), function (btn) {
    btn.addEventListener("click", function () {
      setFrequency(state.f * Number(btn.getAttribute("data-factor")));
    });
  });
  $("record").addEventListener("click", record);
  $("sweep").addEventListener("click", sweep);
  $("reset").addEventListener("click", reset);
  $("clear").addEventListener("click", function () {
    state.readings = [];
    setStatus("Readings cleared. You can change the components again.");
    render();
    renderResults();
  });
  $("download").addEventListener("click", function () {
    var p = params();
    var rows = [
      ["First-order low-pass filter", "R (kohm)", p.r, "C (F)", p.c, "R1 (kohm)", p.r1, "RF (kohm)", p.rf, "fc theory (Hz)", cutoff(p.r, p.c).toFixed(3), "AF", passGain(p.r1, p.rf), "GBW limit", p.gbw ? "yes" : "no"],
      ["S. no.", "f (Hz)", "Vi (V p-p)", "Vo (V p-p)", "Gain", "Gain (dB)", "Phase (deg)", "Clipped"]
    ];
    state.readings.slice().sort(function (a, b) { return a.f - b.f; }).forEach(function (r, i) {
      rows.push([i + 1, r.f, r.vi, r.vo.toPrecision(5), r.gain.toPrecision(5), r.db.toFixed(3), r.phase.toFixed(2), r.clipped ? "yes" : "no"]);
    });
    V.downloadCSV("low-pass-filter.csv", rows);
  });

  reset();
})();
