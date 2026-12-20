/*
 * Enzymatic activity of trypsin: film-clearing simulation.
 *
 * Five tubes hold buffer and 0.03% trypsin (5 ml in all); a strip of exposed
 * photographic film in each is cleared as trypsin digests its gelatin.
 *
 * The model is qualitative and is stated as such on the page:
 *   - digestion rate r = k · E · f(T) · g(pH)  (fraction of gelatin per min),
 *     with E the trypsin concentration in the tube (% w/v);
 *   - k is chosen so that tube 5 (0.024%) clears in 10 min at 37 °C and
 *     pH 8.3, so a strip clears at t = 1 / r: 10, 13.3, 20 and 40 min for
 *     tubes 5 to 2, and never for tube 1 (no enzyme);
 *   - f(T) = 2^((T − 37)/10) / (1 + e^((T − 45)/2.5)), normalised to 1 at
 *     37 °C: activity roughly doubles per 10 °C and is lost by heat
 *     denaturation above about 45 °C (peak near 41 °C);
 *   - g(pH) = exp(−((pH − 8)/1.5)²), normalised to 1 at pH 8.3;
 *   - boiled trypsin, or trypsin that met formalin before the strips, has no
 *     activity; equilibrating for less than 2 min delays the start by
 *     0.75 min per missing minute while the tubes warm up.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ---------- Model ---------- */
  var STOCK = 0.03;                  // % w/v trypsin solution
  var TOTAL = 5;                     // ml in each tube
  var K = 1 / (0.024 * 10);          // per (% · min)
  var DEFAULT_TRYPSIN = [0, 1, 2, 3, 4];
  var MAX_TIME = 90;                 // min
  var TICK_MS = 100;
  var TICK_MIN = 0.25;               // simulated minutes per tick

  function fRaw(T) {
    return Math.pow(2, (T - 37) / 10) / (1 + Math.exp((T - 45) / 2.5));
  }

  function fTemp(T) {
    return fRaw(T) / fRaw(37);
  }

  function gRaw(pH) {
    return Math.exp(-Math.pow((pH - 8) / 1.5, 2));
  }

  function gPH(pH) {
    return gRaw(pH) / gRaw(8.3);
  }

  function conc(mlTrypsin) {
    return STOCK * mlTrypsin / TOTAL;
  }

  function rate(i) {
    if (state.enzyme === "boiled" || state.formalinEarly) return 0;
    return K * conc(state.trypsin[i]) * fTemp(state.temp) * gPH(state.ph);
  }

  function lag() {
    return state.eq < 2 ? (2 - state.eq) * 0.75 : 0;
  }

  function digested(i, t) {
    var d = (t - lag()) * rate(i);
    return d >= 1 - 1e-9 ? 1 : Math.max(0, d);
  }

  function clearTime(i) {
    var r = rate(i);
    return r > 0 ? lag() + 1 / r : Infinity;
  }

  function appearance(d) {
    if (d >= 0.999) return "Clear";
    if (d >= 0.9) return "Nearly clear";
    if (d >= 0.6) return "Mostly cleared";
    if (d >= 0.15) return "Partly cleared";
    return "Black, unchanged";
  }

  /* ---------- Steps ---------- */
  var STEPS = [
    { id: "pipette", title: "Pipette buffer and trypsin", button: "Pipette the tubes", field: "f-pipette",
      text: "Add buffer and 0.03% trypsin to each tube as in Table 1 of the procedure. Every tube must hold 5 ml." },
    { id: "bath", title: "Equilibrate in the water bath", button: "Place tubes in the bath", field: "f-bath",
      text: "Stand the tubes in the water bath and let them reach its temperature." },
    { id: "strips", title: "Add the film strips", button: "Add a strip to each tube",
      text: "Drop one strip of exposed photographic film, all cut to the same size, into each tube." },
    { id: "incubate", title: "Incubate and stir", button: "Start the clock",
      text: "Stir the tubes every minute and watch the strips. When strip 5 has cleared, add formalin to every tube." },
    { id: "stop", title: "Stop with formalin", button: "Add formalin to every tube",
      text: "Formalin inactivates the enzyme in every tube at the same moment." },
    { id: "record", title: "Arrange and record", button: "Arrange strips and record",
      text: "Take the strips out into a Petri dish, arrange them from tube 1 to tube 5 and note how far each has cleared." }
  ];

  var state;
  var timerId = null;
  var plotTime = null;
  var plotConc = null;

  function freshState() {
    return {
      step: 0,
      buffer: [5, 4, 3, 2, 1],
      trypsin: DEFAULT_TRYPSIN.slice(),
      pipetted: false,
      bufferDelivered: [false, false, false, false, false],
      trypsinDelivered: [false, false, false, false, false],
      filmDelivered: [false, false, false, false, false],
      bathPowered: false,
      ph: 8.3,
      enzyme: "fresh",
      temp: null,
      eq: null,
      strips: false,
      formalinEarly: false,
      time: 0,
      running: false,
      stopped: false,
      stopTime: null,
      clearedAt: [null, null, null, null, null],
      history: [[], [], [], [], []],
      recorded: false,
      log: [],
      last: "None"
    };
  }

  /* ---------- Drawing ---------- */
  function tubeX(i) {
    return 76 + i * 94;
  }

  function buildTubes() {
    var g = $("tubes");
    g.textContent = "";
    for (var i = 0; i < 5; i++) {
      var x = tubeX(i);
      var el = document.createElementNS(SVG_NS, "g");
      el.setAttribute("id", "tube-" + i);
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", "Apply selected bench tool to tube " + (i + 1));
      bindTube(el, i);
      var liquid = document.createElementNS(SVG_NS, "path");
      liquid.setAttribute("class", "tube__liquid");
      var strip = document.createElementNS(SVG_NS, "rect");
      strip.setAttribute("class", "strip is-out");
      strip.setAttribute("x", x - 6);
      strip.setAttribute("y", 112);
      strip.setAttribute("width", 12);
      strip.setAttribute("height", 86);
      strip.setAttribute("rx", 1.5);
      var glass = document.createElementNS(SVG_NS, "path");
      glass.setAttribute("class", "tube__glass");
      glass.setAttribute("d", "M" + (x - 18) + " 52V206a18 18 0 0 0 36 0V52");
      var label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("class", "tube__label");
      label.setAttribute("x", x);
      label.setAttribute("y", 30);
      label.textContent = String(i + 1);
      var vol = document.createElementNS(SVG_NS, "text");
      vol.setAttribute("class", "tube__vol");
      vol.setAttribute("x", x);
      vol.setAttribute("y", 45);
      el.appendChild(liquid);
      el.appendChild(strip);
      el.appendChild(glass);
      el.appendChild(label);
      el.appendChild(vol);
      g.appendChild(el);
    }
  }

  function paint() {
    for (var i = 0; i < 5; i++) {
      var g = $("tube-" + i);
      var x = tubeX(i);
      var liquid = g.querySelector(".tube__liquid");
      var strip = g.querySelector(".strip");
      var deliveredVolume = (state.bufferDelivered[i] ? state.buffer[i] : 0) + (state.trypsinDelivered[i] ? state.trypsin[i] : 0);
      if (deliveredVolume > 0) {
        var top = 222 - deliveredVolume / TOTAL * 124;
        liquid.setAttribute("d", "M" + (x - 16) + " " + top + "V206a16 16 0 0 0 32 0V" + top + "Z");
      } else {
        liquid.setAttribute("d", "");
      }
      liquid.classList.toggle("is-fixed", state.stopped || state.formalinEarly);
      strip.classList.toggle("is-out", !state.filmDelivered[i]);
      var d = state.strips ? digested(i, state.time) : 0;
      // Exposed film: near-black emulsion; fully digested: clear base, faint grey
      strip.style.fillOpacity = (1 - 0.92 * d).toFixed(3);
      strip.style.strokeOpacity = (0.9 - 0.5 * d).toFixed(3);
      g.querySelector(".tube__vol").textContent = deliveredVolume ? V.fmt(deliveredVolume, 1) + " ml" : "";
    }
    var on = state.temp !== null && state.bathPowered;
    $("bath").classList.toggle("is-on", on);
    $("bath").classList.toggle("is-hot", on && state.temp > 50);
    $("bath-temp").textContent = on ? state.temp + " °C" : "";
    var clock = state.time;
    $("clock-value").textContent = V.fmt(clock, 2) + " min";
    $("clock-fill").style.width = Math.min(100, clock / 40 * 100).toFixed(1) + "%";
  }

  /* ---------- Rendering ---------- */
  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function renderSteps() {
    Array.prototype.forEach.call($("steps").children, function (li, i) {
      var st;
      if (i < state.step) st = "done";
      else if (i === state.step && !state.recorded) st = "current";
      else st = state.recorded ? "done" : "todo";
      li.setAttribute("data-state", st);
      if (st === "current") li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function renderCard() {
    var done = state.recorded;
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Procedure complete" : step.title;
    $("card-text").textContent = done ? "Read the result below, or start again with different settings." : step.text;
    $("f-pipette").hidden = done || step.field !== "f-pipette";
    $("f-bath").hidden = done || step.field !== "f-bath";

    var apply = $("apply");
    var alt = $("alt");
    var formalin = $("formalin");
    apply.disabled = done;
    apply.textContent = done ? "Done" : step.button;
    alt.hidden = true;
    formalin.hidden = true;
    if (!done && step.id === "incubate") {
      apply.textContent = state.running ? "Pause the clock" : state.time > 0 ? "Resume the clock" : "Start the clock";
      alt.hidden = false;
      alt.textContent = "Advance 1 min";
      formalin.hidden = false;
      formalin.textContent = "Add formalin now";
    } else if (!done && step.id === "strips" && !state.formalinEarly) {
      formalin.hidden = false;
      formalin.textContent = "Add formalin before the strips";
    }
    $("ro-step").textContent = done ? "Complete" : state.step + 1 + " of " + STEPS.length;
    $("ro-bath").textContent = state.temp === null ? "Off" : state.temp + " °C";
    var d5 = state.strips ? digested(4, state.time) : 0;
    $("ro-d5").textContent = String(Math.round(d5 * 100));
    $("ro-d5").appendChild(small("%"));
  }

  function small(text) {
    var s = document.createElement("small");
    s.textContent = text;
    return s;
  }

  function stageNote() {
    if (state.recorded) return "Strips arranged in a Petri dish";
    if (state.stopped) return "Stopped with formalin at " + V.fmt(state.stopTime, 2) + " min";
    if (state.time > 0) return "Incubating, " + V.fmt(state.time, 2) + " min";
    if (state.strips) return "Strips added";
    if (state.temp !== null) return "Tubes at " + state.temp + " °C";
    if (state.pipetted) return "Tubes filled, 5 ml each";
    return "Tubes empty";
  }

  function render() {
    renderSteps();
    renderCard();
    paint();
    $("stage-note").textContent = stageNote();
    $("bench-cap").textContent = state.strips
      ? "Strips darken the tubes while the gelatin is intact; they turn clear as it is digested"
      : "Five labelled tubes";
  }

  function addLog(action, setting, effect) {
    state.log.push({ n: state.log.length + 1, action: action, setting: setting, effect: effect });
    var body = $("log-body");
    body.textContent = "";
    state.log.forEach(function (entry) {
      var tr = document.createElement("tr");
      [entry.n, entry.action, entry.setting, entry.effect].forEach(function (v, i) {
        var td = document.createElement("td");
        td.textContent = v;
        if (i > 0) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  /* ---------- Pipetting form ---------- */
  function buildPipette() {
    var body = $("pipette-body");
    body.textContent = "";
    for (var i = 0; i < 5; i++) {
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = String(i + 1);
      tr.appendChild(th);
      ["buffer", "trypsin"].forEach(function (kind) {
        var td = document.createElement("td");
        var input = document.createElement("input");
        input.className = "input";
        input.type = "number";
        input.min = "0";
        input.max = "5";
        input.step = "0.5";
        input.inputMode = "decimal";
        input.id = kind + "-" + i;
        input.value = String(state[kind][i]);
        input.setAttribute("aria-label", (kind === "buffer" ? "Buffer" : "Trypsin") + " in tube " + (i + 1) + ", ml");
        td.appendChild(input);
        tr.appendChild(td);
      });
      body.appendChild(tr);
    }
  }

  function readPipette() {
    var bad = [];
    var buffer = [];
    var trypsin = [];
    for (var i = 0; i < 5; i++) {
      var b = Number($("buffer-" + i).value);
      var t = Number($("trypsin-" + i).value);
      var ok = $("buffer-" + i).value !== "" && $("trypsin-" + i).value !== "" &&
        isFinite(b) && isFinite(t) && b >= 0 && t >= 0 && b <= 5 && t <= 5 &&
        Math.abs(b + t - TOTAL) < 1e-9;
      $("buffer-" + i).closest("tr").classList.toggle("is-bad", !ok);
      if (!ok) bad.push(i + 1);
      buffer.push(b);
      trypsin.push(t);
    }
    return { bad: bad, buffer: buffer, trypsin: trypsin };
  }

  /* ---------- Actions ---------- */
  function advance(message, tone) {
    state.step += 1;
    render();
    setStatus(message, tone);
  }

  function apply() {
    if (state.recorded) return;
    var step = STEPS[state.step];
    switch (step.id) {
      case "pipette": {
        if (!state.bufferDelivered.every(Boolean) || !state.trypsinDelivered.every(Boolean)) {
          setStatus("Use the bench tool to pipette buffer and trypsin into all five tubes first. Zero-volume control doses must also be confirmed.", "warn");
          return;
        }
        var p = readPipette();
        if (p.bad.length) {
          setStatus("Tube" + (p.bad.length > 1 ? "s " : " ") + p.bad.join(", ") + ": volumes must be between 0 and 5 ml and add up to 5 ml. Correct the highlighted rows.", "error");
          return;
        }
        state.buffer = p.buffer;
        state.trypsin = p.trypsin;
        state.ph = Number($("ph").value);
        state.enzyme = $("enzyme").value;
        state.pipetted = true;
        state.last = "Tubes pipetted";
        var standard = state.trypsin.every(function (v, i) { return v === DEFAULT_TRYPSIN[i]; });
        var notes = [];
        if (!standard) notes.push("volumes differ from the protocol");
        if (state.ph !== 8.3) notes.push("buffer pH " + V.fmt(state.ph, 1) + " is not the optimum for trypsin");
        if (state.enzyme === "boiled") notes.push("boiled trypsin is a control: its activity has been destroyed");
        addLog("Pipette buffer and trypsin", "Trypsin " + state.trypsin.map(function (v) { return V.fmt(v, 1); }).join(", ") + " ml; pH " + V.fmt(state.ph, 1) + "; " + (state.enzyme === "boiled" ? "boiled enzyme" : "fresh enzyme"), "Five clear, colourless tubes of 5 ml.");
        advance(notes.length ? "Tubes filled, but " + notes.join("; ") + "." : "Tubes filled. Next, warm them in the water bath.", notes.length ? "warn" : null);
        break;
      }
      case "bath": {
        if (!state.bathPowered) {
          setStatus("Switch on the water bath before equilibrating the tubes.", "warn");
          return;
        }
        state.temp = Number($("temp").value);
        state.eq = Number($("eq").value);
        state.last = "In the bath at " + state.temp + " °C";
        var warn = [];
        if (state.temp < 35) warn.push("at " + state.temp + " °C trypsin works slowly");
        else if (state.temp > 42) warn.push("at " + state.temp + " °C trypsin starts to denature");
        if (state.eq < 2) warn.push("the tubes have not yet reached the bath temperature");
        addLog("Equilibrate in the water bath", state.temp + " °C for " + V.fmt(state.eq, 1) + " min", warn.length ? "Warning: " + warn.join("; ") + "." : "Tubes at bath temperature.");
        advance(warn.length ? "Tubes in the bath, but " + warn.join("; ") + "." : "Tubes at " + state.temp + " °C. Next, add the film strips.", warn.length ? "warn" : null);
        break;
      }
      case "strips":
        if (!state.filmDelivered.every(Boolean)) {
          setStatus("Use the film-strip forceps to place one strip in every drawn tube first.", "warn");
          return;
        }
        state.strips = true;
        state.last = "Strips added";
        addLog("Add film strips", "One strip per tube", state.formalinEarly ? "Strips sit in formalin-treated solution." : "Five black strips, all alike.");
        advance("Strips in. Start the clock and watch them.");
        break;
      case "incubate":
        if (!state.bathPowered) {
          setStatus("Switch the water bath on before starting incubation.", "warn");
          return;
        }
        if (state.running) pause();
        else start();
        break;
      case "stop":
        stop();
        break;
      case "record":
        record();
        break;
    }
  }

  function formalinNow() {
    var step = STEPS[state.step];
    if (step.id === "strips") {
      state.formalinEarly = true;
      state.last = "Formalin added early";
      addLog("Add formalin before the strips", "Every tube", "Formalin inactivates the trypsin before it can act on the film.");
      render();
      setStatus("Formalin added before the strips: the enzyme is now inactive. Add the strips to see the consequence.", "warn");
    } else if (step.id === "incubate") {
      pause();
      state.step += 1;   // straight to the stop step
      stop();
    }
  }

  function tick(minutes) {
    for (var s = 0; s < minutes / TICK_MIN - 1e-9; s++) {
      state.time = Math.round((state.time + TICK_MIN) * 100) / 100;
      for (var i = 0; i < 5; i++) {
        var d = digested(i, state.time);
        state.history[i].push([state.time, d * 100]);
        if (d >= 1 - 1e-9 && state.clearedAt[i] === null) {
          state.clearedAt[i] = state.time;
          addLog("Strip " + (i + 1) + " cleared", V.fmt(state.time, 2) + " min", "Strip " + (i + 1) + " is transparent.");
          if (i === 4) setStatus("Strip 5 has cleared at " + V.fmt(state.time, 2) + " min. Add formalin now.", "ok");
        }
      }
      if (state.time >= MAX_TIME) break;
    }
    if (state.time >= MAX_TIME) {
      pause();
      setStatus("The clock has reached " + MAX_TIME + " min. Add formalin to stop the reaction.", "warn");
    }
    render();
    drawTimePlot();
  }

  function start() {
    if (timerId !== null) return;
    if (state.time >= MAX_TIME) return;
    state.running = true;
    timerId = window.setInterval(function () { tick(TICK_MIN); }, TICK_MS);
    if (state.time === 0) {
      state.last = "Incubating";
      addLog("Start incubation", "Stir every minute", "Clock running.");
    }
    render();
    if (!/cleared/.test($("status").textContent)) setStatus("Incubating. Watch strip 5.");
  }

  function pause() {
    if (timerId !== null) window.clearInterval(timerId);
    timerId = null;
    state.running = false;
    render();
  }

  function stop() {
    pause();
    state.stopped = true;
    state.stopTime = state.time;
    state.last = "Stopped at " + V.fmt(state.time, 2) + " min";
    var d = [0, 1, 2, 3, 4].map(function (i) { return digested(i, state.time); });
    addLog("Stop with formalin", "At " + V.fmt(state.time, 2) + " min", "Strips fixed: " + d.map(function (v, i) { return (i + 1) + " " + Math.round(v * 100) + "%"; }).join(", ") + ".");
    advance("Reaction stopped. Arrange the strips and record them.");
  }

  function record() {
    state.recorded = true;
    state.step = STEPS.length;
    state.last = "Recorded";
    addLog("Arrange strips and record", "Tubes 1 to 5", "Strips laid out in order of trypsin concentration.");
    render();
    showResults();
  }

  /* ---------- Results ---------- */
  function rows() {
    return [0, 1, 2, 3, 4].map(function (i) {
      var d = digested(i, state.stopTime);
      return {
        tube: i + 1,
        buffer: state.buffer[i],
        trypsin: state.trypsin[i],
        conc: conc(state.trypsin[i]),
        d: d,
        cleared: state.clearedAt[i],
        look: appearance(d)
      };
    });
  }

  function showResults() {
    var data = rows();
    var body = $("table-body");
    body.textContent = "";
    data.forEach(function (r) {
      var tr = document.createElement("tr");
      [r.tube, V.fmt(r.buffer, 1), V.fmt(r.trypsin, 1), r.conc.toFixed(3), String(Math.round(r.d * 100)), r.cleared === null ? "Not cleared" : V.fmt(r.cleared, 2), r.look].forEach(function (v, j) {
        var td = document.createElement("td");
        td.textContent = v;
        if (j === 6) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("download").disabled = false;
    $("sum-stop").textContent = V.fmt(state.stopTime, 2);
    $("sum-stop").appendChild(small("min"));
    if (state.clearedAt[4] !== null) {
      $("sum-t5").textContent = V.fmt(state.clearedAt[4], 2);
      $("sum-t5").appendChild(small("min"));
    } else {
      $("sum-t5").textContent = "Not cleared";
    }
    $("sum-cleared").textContent = data.filter(function (r) { return r.cleared !== null; }).length + " of 5";
    drawTimePlot();
    drawConcPlot(data);
    verdict(data);
  }

  function drawTimePlot() {
    if (!state.history[0].length) return;
    var colours = ["muted", 4, 3, 2, 1];
    var series = state.history.map(function (pts, i) {
      return { name: "Tube " + (i + 1), points: [[0, 0]].concat(pts), style: "line", color: colours[i] };
    });
    var opts = {
      label: "Percentage of gelatin digested in each tube against incubation time",
      xLabel: "Time (min)",
      yLabel: "Gelatin digested (%)",
      x: { min: 0, max: Math.max(10, Math.ceil(state.time / 5) * 5) },
      y: { min: 0, max: 100 },
      aspect: 0.62,
      series: series
    };
    if (plotTime) plotTime.update(opts);
    else { $("plot-time").textContent = ""; plotTime = V.plot($("plot-time"), opts); }
  }

  function drawConcPlot(data) {
    var pts = data.map(function (r) { return [r.conc, r.d * 100]; });
    var opts = {
      label: "Percentage of gelatin digested when the reaction was stopped, against trypsin concentration",
      xLabel: "Trypsin in the tube (% w/v)",
      yLabel: "Gelatin digested (%)",
      x: { min: 0, max: Math.max(0.03, Math.max.apply(null, pts.map(function (p) { return p[0]; })) * 1.1) },
      y: { min: 0, max: 100 },
      aspect: 0.62,
      series: [{ name: "Strips", points: pts, style: "both", color: 1, radius: 4 }]
    };
    if (plotConc) plotConc.update(opts);
    else { $("plot-conc").textContent = ""; plotConc = V.plot($("plot-conc"), opts); }
  }

  function verdict(data) {
    var problems = [];
    var t5 = clearTime(4);
    var t4 = clearTime(3);
    var standard = state.trypsin.every(function (v, i) { return v === DEFAULT_TRYPSIN[i]; });
    if (state.formalinEarly) problems.push("Formalin was added before the strips, so the trypsin was inactivated and no strip could clear.");
    if (state.enzyme === "boiled") problems.push("Boiled trypsin was used: heat denatured the enzyme, so the strips stayed black. This is the expected result for the control.");
    if (state.temp !== null && state.temp >= 55 && state.enzyme !== "boiled") problems.push("At " + state.temp + " °C the trypsin was denatured, so there was little or no digestion.");
    else if (state.temp !== null && state.temp < 35) problems.push("At " + state.temp + " °C the enzyme worked slowly (strip 5 needs about " + V.fmt(t5, 1) + " min instead of 10 min). Use a 37 °C bath.");
    if (state.ph !== 8.3 && state.enzyme !== "boiled" && !state.formalinEarly) problems.push("At pH " + V.fmt(state.ph, 1) + " trypsin is less active than at its alkaline optimum. Use phosphate buffer, pH 8.3.");
    if (!standard) problems.push("The volumes differ from the protocol, so the tubes do not form the planned series of 0 to 4 ml of trypsin.");
    var activeRun = isFinite(t5) && !state.formalinEarly && state.enzyme !== "boiled";
    if (activeRun && state.stopTime < t5 - 1e-9) {
      problems.push("The reaction was stopped at " + V.fmt(state.stopTime, 2) + " min, before strip 5 had cleared (" + V.fmt(t5, 1) + " min), so the strips differ only a little.");
    } else if (activeRun && isFinite(t4) && state.stopTime >= t4) {
      problems.push("The reaction was stopped late, at " + V.fmt(state.stopTime, 2) + " min: strip 4 had cleared too, so the highest concentrations can no longer be told apart. Add formalin as soon as strip 5 clears.");
    }

    var el = $("verdict");
    el.className = "verdict";
    var title;
    var text;
    if (!problems.length) {
      title = "Good assay";
      el.removeAttribute("data-tone");
      text = "Strip 1 (no trypsin) stayed black and the strips cleared in order of trypsin concentration: " +
        data.map(function (r) { return (r.tube) + ": " + Math.round(r.d * 100) + "%"; }).join(", ") +
        " digested. The digestion at a fixed time rises in proportion to the amount of enzyme.";
    } else {
      title = state.enzyme === "boiled" && problems.length === 1 ? "Control behaved as expected" : "The assay did not run as intended";
      el.setAttribute("data-tone", "warn");
      text = problems.join(" ");
    }
    el.innerHTML = "<strong></strong><span></span>";
    el.querySelector("strong").textContent = title;
    el.querySelector("span").textContent = text;
    setStatus(problems.length ? "Recorded. See the result for what went wrong." : "Recorded. The table and graphs are below.", problems.length ? "warn" : "ok");
  }

  function download() {
    if (!state.recorded) return;
    var out = [["Tube", "Buffer (ml)", "Trypsin (ml)", "Trypsin in tube (% w/v)", "Gelatin digested (%)", "Cleared at (min)", "Appearance"]];
    rows().forEach(function (r) {
      out.push([r.tube, r.buffer, r.trypsin, r.conc.toFixed(3), Math.round(r.d * 100), r.cleared === null ? "" : r.cleared, r.look]);
    });
    out.push([]);
    out.push(["Bath temperature (C)", state.temp]);
    out.push(["Buffer pH", state.ph]);
    out.push(["Enzyme", state.enzyme]);
    out.push(["Stopped at (min)", state.stopTime]);
    V.downloadCSV("trypsin-film-clearing.csv", out);
  }

  function reset() {
    pause();
    state = freshState();
    $("bath-power").setAttribute("aria-checked", "false");
    $("bench-tool").value = "buffer";
    $("bench-tube").value = "0";
    plotTime = null;
    plotConc = null;
    buildPipette();
    $("ph").value = "8.3";
    $("enzyme").value = "fresh";
    $("temp").value = 37; V.syncRange($("temp")); $("temp-out").textContent = "37 °C";
    $("eq").value = 3; V.syncRange($("eq")); $("eq-out").textContent = "3 min";
    $("plot-time").innerHTML = '<p class="sim-empty">Incubate the strips to plot digestion against time.</p>';
    $("plot-conc").innerHTML = '<p class="sim-empty">Record the strips to plot digestion against trypsin concentration.</p>';
    $("table-body").innerHTML = '<tr><td colspan="7" class="t-left"><span class="field__hint">Stop the reaction and record the strips to fill the table.</span></td></tr>';
    $("log-body").innerHTML = '<tr><td colspan="4" class="t-left"><span class="field__hint">No steps performed yet.</span></td></tr>';
    var el = $("verdict");
    el.className = "sim-empty";
    el.removeAttribute("data-tone");
    el.textContent = "Stop the reaction and record the strips to see the result.";
    ["sum-stop", "sum-t5", "sum-cleared"].forEach(function (id) { $(id).textContent = "–"; });
    $("download").disabled = true;
    render();
    setStatus("Start by pipetting the five tubes.");
  }

  function useBenchTool(tubeIndex) {
    if (!Number.isInteger(tubeIndex) || tubeIndex < 0 || tubeIndex >= 5 || state.recorded) return;
    var tool = $("bench-tool").value;
    var currentStep = STEPS[state.step];
    if ((tool === "buffer" || tool === "trypsin") && currentStep.id === "pipette") {
      var input = $(tool + "-" + tubeIndex);
      if (state[tool + "Delivered"][tubeIndex]) {
        setStatus("That dose has already been delivered. Reset to prepare a different mixture.", "warn");
        return;
      }
      var volume = Number(input.value);
      if (!input.value.trim() || !Number.isFinite(volume) || volume < 0 || volume > TOTAL) {
        setStatus("Choose a valid volume between 0 and 5 ml for tube " + (tubeIndex + 1) + ".", "error");
        return;
      }
      var otherTool = tool === "buffer" ? "trypsin" : "buffer";
      var existingVolume = state[otherTool + "Delivered"][tubeIndex] ? state[otherTool][tubeIndex] : 0;
      if (existingVolume + volume > TOTAL) {
        setStatus("That dose would overfill tube " + (tubeIndex + 1) + ". The combined volume must not exceed 5 ml.", "error");
        return;
      }
      state[tool][tubeIndex] = volume;
      state[tool + "Delivered"][tubeIndex] = true;
      input.disabled = true;
      addLog("Pipette " + tool, "Tube " + (tubeIndex + 1) + ", " + V.fmt(volume, 1) + " ml", "Dose delivered to the selected tube.");
      render();
      setStatus("Tube " + (tubeIndex + 1) + ": " + V.fmt(volume, 1) + " ml " + tool + " delivered.", "ok");
    } else if (tool === "film" && currentStep.id === "strips") {
      if (state.filmDelivered[tubeIndex]) {
        setStatus("Tube " + (tubeIndex + 1) + " already contains a film strip.", "warn");
        return;
      }
      state.filmDelivered[tubeIndex] = true;
      addLog("Place film strip", "Tube " + (tubeIndex + 1), "Black photographic film placed in the equilibrated tube.");
      render();
      setStatus("Film strip placed in tube " + (tubeIndex + 1) + ".", "ok");
    } else {
      setStatus("That tool is not appropriate now. Follow the current bench instruction.", "error");
    }
  }

  function bindTube(tube, tubeIndex) {
    tube.addEventListener("click", function () { useBenchTool(tubeIndex); });
    tube.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        useBenchTool(tubeIndex);
      }
    });
    tube.addEventListener("dragover", function (event) { event.preventDefault(); });
    tube.addEventListener("drop", function (event) {
      event.preventDefault();
      if (event.dataTransfer && event.dataTransfer.getData("text/plain") === "trypsin-bench-tool") useBenchTool(tubeIndex);
    });
  }

  $("bench-pipette").addEventListener("dragstart", function (event) {
    if (event.dataTransfer) event.dataTransfer.setData("text/plain", "trypsin-bench-tool");
  });
  $("bench-dispense").addEventListener("click", function () { useBenchTool(Number($("bench-tube").value)); });
  $("bath-power").addEventListener("switch-change", function (event) {
    state.bathPowered = event.detail.checked;
    if (!state.bathPowered && state.running) pause();
    setStatus(state.bathPowered ? "Water bath switched on. Set its temperature before equilibrating the tubes." : "Water bath switched off. Incubation is paused.");
  });

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", apply);
  $("alt").addEventListener("click", function () {
    if (STEPS[state.step] && STEPS[state.step].id === "incubate" && state.time < MAX_TIME && state.bathPowered) {
      if (state.time === 0 && !state.running) addLog("Start incubation", "Stir every minute", "Clock advanced by hand.");
      tick(1);
    }
  });
  $("formalin").addEventListener("click", formalinNow);
  $("reset").addEventListener("click", reset);
  $("download").addEventListener("click", download);
  $("temp").addEventListener("input", function (e) { $("temp-out").textContent = e.target.value + " °C"; });
  $("eq").addEventListener("input", function (e) { $("eq-out").textContent = V.fmt(Number(e.target.value), 1) + " min"; });

  buildTubes();
  state = freshState();
  reset();
})();
