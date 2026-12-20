/*
 * Law of Malus simulation.
 *
 * Model: a laser beam passes a polariser whose transmission axis is at
 * angle φp on its dial, then an analyser whose axis is at the analyser
 * reading φ. The photocurrent is proportional to the transmitted intensity:
 *
 *     I = I_MAX · cos²(φ − φp)
 *
 * with I_MAX = 180 μA when the axes are parallel. Optional detector noise
 * adds a Gaussian error of about 1% (σ = 0.5 μA + 1% of I).
 *
 * The student finds φ0 (the reading at maximum current), and each recorded
 * reading is tabulated as in Table 1 of the experiment: θ = φ − φ0, cos θ,
 * cos²θ, I_expt and I_theo = I_max · cos²θ, where I_max is the current
 * measured at φ0. The slope of I_expt against I_theo should be close to 1.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var I_MAX = 180;          // μA at θ = 0
  var METER_FULL = 200;     // μA full scale
  var METER_SWEEP = 70;     // needle swings ±70° about vertical
  var RAD = Math.PI / 180;

  var state = {
    laser: true,
    pol: 40,
    ana: 0,
    noise: false,
    current: 0,
    phi0: null,
    imax: null,
    readings: []
  };

  var plotTheta = null;
  var plotCos2 = null;

  /* ---------- Physics ---------- */
  function idealCurrent(ana, pol) {
    if (!state.laser) return 0;
    var c = Math.cos((ana - pol) * RAD);
    return I_MAX * c * c;
  }

  function gaussian() {
    // Box-Muller transform
    var u = 1 - Math.random();
    var v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function measure() {
    var i = idealCurrent(state.ana, state.pol);
    if (state.noise && state.laser) i += gaussian() * (0.5 + 0.01 * i);
    return Math.max(0, Math.round(i * 10) / 10);   // meter resolves 0.1 μA
  }

  function norm360(deg) {
    var d = deg % 360;
    return d < 0 ? d + 360 : d;
  }

  /* ---------- Drawing helpers ---------- */
  function svgEl(name, attrs, parent) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", name);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    parent.appendChild(el);
    return el;
  }

  function buildDialScale(group) {
    svgEl("circle", { class: "dial__ring", r: 96 }, group);
    svgEl("circle", { class: "dial__glass", r: 80 }, group);
    for (var d = 0; d < 360; d += 10) {
      var major = d % 30 === 0;
      var r1 = major ? 86 : 90;
      var s = Math.sin(d * RAD);
      var c = -Math.cos(d * RAD);
      svgEl("line", { class: "dial__tick" + (major ? " dial__tick--major" : ""), x1: s * r1, y1: c * r1, x2: s * 96, y2: c * 96 }, group);
    }
    [0, 90, 180, 270].forEach(function (d) {
      var t = svgEl("text", {
        class: "dial__num",
        x: Math.sin(d * RAD) * 106,
        y: -Math.cos(d * RAD) * 106 + 4,
        "text-anchor": "middle"
      }, group);
      t.textContent = d + "°";
    });
  }

  function buildMeterScale(group) {
    var r = 78;
    var a0 = -METER_SWEEP * RAD;
    var a1 = METER_SWEEP * RAD;
    svgEl("path", {
      class: "meter__arc",
      d: "M" + (Math.sin(a0) * r) + " " + (-Math.cos(a0) * r) + " A" + r + " " + r + " 0 0 1 " + (Math.sin(a1) * r) + " " + (-Math.cos(a1) * r)
    }, group);
    for (var v = 0; v <= METER_FULL; v += 10) {
      var ang = (-METER_SWEEP + (2 * METER_SWEEP * v) / METER_FULL) * RAD;
      var major = v % 50 === 0;
      var r1 = major ? r - 9 : r - 5;
      svgEl("line", {
        class: "dial__tick" + (major ? " dial__tick--major" : ""),
        x1: Math.sin(ang) * r1, y1: -Math.cos(ang) * r1,
        x2: Math.sin(ang) * r, y2: -Math.cos(ang) * r
      }, group);
      if (major) {
        var t = svgEl("text", { class: "dial__num", x: Math.sin(ang) * (r - 20), y: -Math.cos(ang) * (r - 20) + 4, "text-anchor": "middle" }, group);
        t.textContent = String(v);
      }
    }
  }

  function setLine(id, x1, y1, x2, y2) {
    var el = $(id);
    el.setAttribute("x1", x1.toFixed(2));
    el.setAttribute("y1", y1.toFixed(2));
    el.setAttribute("x2", x2.toFixed(2));
    el.setAttribute("y2", y2.toFixed(2));
  }

  function fixed(n, d) {
    var out = (Math.abs(n) < 0.5 * Math.pow(10, -d) ? 0 : n).toFixed(d);
    return out.replace("-", "−");
  }

  function degrees(n) {
    return V.fmt(n, 0) + "°";
  }

  /* ---------- Render ---------- */
  function render() {
    var theta = state.ana - state.pol;               // physical angle between the axes
    var c = Math.cos(theta * RAD);
    var frac = state.laser ? c * c : 0;

    // Bench: foreshortened axis lines on the edge-on discs.
    function benchAxis(id, cx, deg) {
      var s = Math.sin(deg * RAD);
      var k = Math.cos(deg * RAD);
      setLine(id, cx - 9 * s, 88 - 38 * k, cx + 9 * s, 88 + 38 * k);
    }
    benchAxis("pol-axis", 238, state.pol);
    benchAxis("ana-axis", 408, state.ana);
    $("bench").classList.toggle("is-off", !state.laser);
    $("beam-3").style.strokeOpacity = String(frac);
    $("det-window").style.fillOpacity = String(frac * 0.9);
    $("bench-state").textContent = state.laser ? "Laser on" : "Laser off";

    // Dials
    $("pol-face").style.transform = "rotate(" + state.pol + "deg)";
    $("ana-face").style.transform = "rotate(" + state.ana + "deg)";
    $("ana-ref").setAttribute("transform", "rotate(" + state.pol + ")");
    var L = 64;
    var ps = Math.sin(state.pol * RAD), pc = -Math.cos(state.pol * RAD);
    var as = Math.sin(state.ana * RAD), ac = -Math.cos(state.ana * RAD);
    var comp = L * c;                                  // a cos θ along the analyser axis
    var vecOn = state.laser ? 1 : 0;
    setLine("ana-vec", 0, 0, ps * L, pc * L);
    setLine("ana-comp", 0, 0, as * comp, ac * comp);
    setLine("ana-perp", as * comp, ac * comp, ps * L, pc * L);
    ["ana-vec", "ana-comp", "ana-perp"].forEach(function (id) { $(id).style.opacity = String(vecOn); });

    // Meter
    var needle = -METER_SWEEP + (2 * METER_SWEEP * Math.min(state.current, METER_FULL)) / METER_FULL;
    $("needle").style.transform = "rotate(" + needle + "deg)";

    // Captions and readouts
    $("pol-cap").textContent = degrees(state.pol);
    $("ana-cap").textContent = degrees(state.ana);
    $("theta-cap").textContent = degrees(norm360(theta));
    $("meter-cap").textContent = state.current.toFixed(1) + " μA";
    $("pol-out").textContent = degrees(state.pol);
    $("ana-out").textContent = degrees(state.ana);
    $("ro-phi").innerHTML = V.fmt(state.ana, 0) + "<small>°</small>";
    $("ro-i").innerHTML = state.current.toFixed(1) + "<small>μA</small>";
    if (state.phi0 === null) {
      $("ro-theta").textContent = "set φ₀";
      $("ro-cos2").textContent = "–";
    } else {
      var t = norm360(state.ana - state.phi0);
      var ct = Math.cos(t * RAD);
      $("ro-theta").innerHTML = V.fmt(t, 0) + "<small>°</small>";
      $("ro-cos2").textContent = (ct * ct).toFixed(4);
    }

    var pol = $("pol");
    pol.value = String(state.pol);
    pol.disabled = state.phi0 !== null;
    $("ana").value = String(state.ana);
    V.syncRange(pol);
    V.syncRange($("ana"));
    $("laser").setAttribute("aria-checked", String(state.laser));
    $("set-phi0").disabled = !state.laser;
    $("record").disabled = !state.laser || state.phi0 === null;
    $("sweep").disabled = !state.laser || state.phi0 === null;
    $("clear").disabled = !state.readings.length;
    $("download").disabled = !state.readings.length;
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  /* ---------- Readings ---------- */
  function makeReading(phi, current) {
    var theta = norm360(phi - state.phi0);
    var ct = Math.cos(theta * RAD);
    return {
      phi: phi,
      theta: theta,
      cos: ct,
      cos2: ct * ct,
      iexp: current,
      itheo: state.imax * ct * ct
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
    if (Math.abs(den) < 1e-12) return null;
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

  function renderResults() {
    var body = $("table-body");
    body.innerHTML = "";
    if (!state.readings.length) {
      var tr = document.createElement("tr");
      tr.innerHTML = '<td colspan="7" class="t-left"><span class="field__hint">' +
        (state.phi0 === null ? "Set φ₀, then record readings to fill the table." : "Record readings to fill the table.") +
        "</span></td>";
      body.appendChild(tr);
    } else {
      var frag = document.createDocumentFragment();
      state.readings.forEach(function (r, i) {
        var row = document.createElement("tr");
        [i + 1, V.fmt(r.phi, 0), V.fmt(r.theta, 0), fixed(r.cos, 4), fixed(r.cos2, 4), fixed(r.iexp, 1), fixed(r.itheo, 1)].forEach(function (v) {
          var td = document.createElement("td");
          td.textContent = v;
          row.appendChild(td);
        });
        frag.appendChild(row);
      });
      body.appendChild(frag);
    }

    $("sum-phi0").innerHTML = state.phi0 === null ? "–" : V.fmt(state.phi0, 0) + "<small>°</small>";
    $("sum-imax").innerHTML = state.imax === null ? "–" : state.imax.toFixed(1) + "<small>μA</small>";

    var fit = linearFit(state.readings.map(function (r) { return [r.itheo, r.iexp]; }));
    $("sum-slope").textContent = fit ? fit.m.toFixed(3) : "–";
    $("sum-r2").textContent = fit ? fit.r2.toFixed(4) : "–";

    drawPlots();
  }

  function drawPlots() {
    var hostT = $("plot-theta");
    var hostC = $("plot-cos2");
    if (!state.readings.length) {
      hostT.innerHTML = '<p class="sim-empty">Record readings to plot current against θ.</p>';
      hostC.innerHTML = '<p class="sim-empty">Record readings to plot current against cos²θ.</p>';
      plotTheta = plotCos2 = null;
      return;
    }
    var curve = [];
    for (var t = 0; t <= 360; t += 2) {
      var ct = Math.cos(t * RAD);
      curve.push([t, state.imax * ct * ct]);
    }
    var optsT = {
      label: "Recorded photocurrent against theta, with the curve I max cos squared theta",
      xLabel: "θ (degrees)",
      yLabel: "I (μA)",
      x: { min: 0, max: 360 },
      y: { min: 0, max: Math.max(state.imax, 1) * 1.1 },
      aspect: 0.7,
      series: [
        { name: "Imax cos²θ", points: curve, style: "line", color: "muted", dashed: true, width: 1.5 },
        { name: "Recorded", points: state.readings.map(function (r) { return [r.theta, r.iexp]; }), style: "points", color: 1 }
      ]
    };
    var pts = state.readings.map(function (r) { return [r.cos2, r.iexp]; });
    var fit = linearFit(pts);
    var seriesC = [{ name: "Recorded", points: pts, style: "points", color: 1 }];
    if (fit) seriesC.unshift({ name: "Least-squares line", points: [[0, fit.c], [1, fit.m + fit.c]], style: "line", color: 2, width: 1.75 });
    var optsC = {
      label: "Recorded photocurrent against cos squared theta, a straight line through the origin",
      xLabel: "cos²θ",
      yLabel: "I (μA)",
      x: { min: 0, max: 1 },
      y: { min: 0, max: Math.max(state.imax, 1) * 1.1 },
      aspect: 0.7,
      series: seriesC
    };
    if (plotTheta) plotTheta.update(optsT);
    else { hostT.innerHTML = ""; plotTheta = V.plot(hostT, optsT); }
    if (plotCos2) plotCos2.update(optsC);
    else { hostC.innerHTML = ""; plotCos2 = V.plot(hostC, optsC); }
  }

  /* ---------- Actions ---------- */
  function setAnalyser(deg) {
    state.ana = norm360(Math.round(deg));
    state.current = measure();
    render();
  }

  function setPhi0() {
    if (!state.laser) return;
    var here = idealCurrent(state.ana, state.pol);
    var better = Math.max(idealCurrent(state.ana + 1, state.pol), idealCurrent(state.ana - 1, state.pol));
    state.phi0 = state.ana;
    state.imax = state.current;
    state.readings = [];
    if (better > here + 0.05) {
      setStatus("φ₀ set to " + degrees(state.phi0) + ", I_max = " + state.imax.toFixed(1) + " μA. The current still rises if you turn the analyser further, so this may not be the maximum; reset and try again for a slope closer to 1.", "warn");
    } else {
      setStatus("φ₀ set to " + degrees(state.phi0) + " with I_max = " + state.imax.toFixed(1) + " μA. The polariser is now locked. Rotate the analyser and record readings.", "ok");
    }
    render();
    renderResults();
  }

  function record() {
    if (!state.laser || state.phi0 === null) return;
    state.readings.push(makeReading(state.ana, state.current));
    var r = state.readings[state.readings.length - 1];
    setStatus("Reading " + state.readings.length + " recorded: θ = " + degrees(r.theta) + ", I = " + r.iexp.toFixed(1) + " μA.", "ok");
    render();
    renderResults();
  }

  function sweep() {
    if (!state.laser || state.phi0 === null) return;
    for (var t = 0; t <= 360; t += 10) {
      state.ana = norm360(state.phi0 + t);
      state.current = measure();
      state.readings.push(makeReading(state.ana, state.current));
      state.readings[state.readings.length - 1].theta = t;   // keep 360° as 360°, not 0°
    }
    setStatus("37 readings recorded from θ = 0° to 360°.", "ok");
    render();
    renderResults();
  }

  function reset() {
    state.laser = true;
    state.pol = 40;
    state.ana = 0;
    state.noise = false;
    state.phi0 = null;
    state.imax = null;
    state.readings = [];
    $("noise").checked = false;
    state.current = measure();
    setStatus("Rotate the analyser until the current is a maximum, then set φ₀.");
    render();
    renderResults();
  }

  /* ---------- Wiring ---------- */
  buildDialScale($("pol-scale"));
  buildDialScale($("ana-scale"));
  buildMeterScale($("meter-scale"));

  $("laser").addEventListener("switch-change", function (e) {
    state.laser = e.detail.checked;
    state.current = measure();
    if (!state.laser) setStatus("The laser is off, so no light reaches the detector.");
    else setStatus(state.phi0 === null ? "Rotate the analyser until the current is a maximum, then set φ₀." : "");
    render();
  });

  $("pol").addEventListener("input", function (e) {
    state.pol = Number(e.target.value);
    state.current = measure();
    render();
  });

  $("ana").addEventListener("input", function (e) {
    setAnalyser(Number(e.target.value));
  });

  Array.prototype.forEach.call(document.querySelectorAll("[data-step]"), function (btn) {
    btn.addEventListener("click", function () {
      setAnalyser(state.ana + Number(btn.getAttribute("data-step")));
    });
  });

  $("noise").addEventListener("change", function (e) {
    state.noise = e.target.checked;
    state.current = measure();
    render();
  });

  $("set-phi0").addEventListener("click", setPhi0);
  $("record").addEventListener("click", record);
  $("sweep").addEventListener("click", sweep);
  $("reset").addEventListener("click", reset);
  $("clear").addEventListener("click", function () {
    state.readings = [];
    setStatus("Readings cleared. φ₀ is unchanged.");
    render();
    renderResults();
  });

  $("download").addEventListener("click", function () {
    var rows = [
      ["Law of Malus", "phi0 (deg)", state.phi0, "Imax (uA)", state.imax],
      ["S. no.", "phi (deg)", "theta = phi - phi0 (deg)", "cos theta", "cos^2 theta", "I_expt (uA)", "I_theo (uA)"]
    ];
    state.readings.forEach(function (r, i) {
      rows.push([i + 1, r.phi, r.theta, r.cos.toFixed(6), r.cos2.toFixed(6), r.iexp.toFixed(1), r.itheo.toFixed(2)]);
    });
    V.downloadCSV("law-of-malus.csv", rows);
  });

  state.current = measure();
  render();
  renderResults();
})();
