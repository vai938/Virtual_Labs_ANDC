/*
 * Quantification of DNA with diphenylamine (DPA): step-by-step simulation.
 *
 * The model is qualitative and is stated as such on the page:
 *   - absorbance at 595 nm is proportional to the µg of DNA in the tube,
 *     A = K · m with K = 0.0011 per µg. K is the through-origin fit to the
 *     lab's own readings (0.131, 0.23, 0.33, 0.43, 0.55 for 100–500 µg);
 *   - colour development in the boiling bath follows 1 − exp(−t / 3.2 min),
 *     scaled so that 15 min gives the full colour;
 *   - the blue complex is given an illustrative Gaussian absorption band
 *     centred on 595 nm (σ = 60 nm), so other wavelengths read lower;
 *   - DPA reagent alone reads 0.052 against water; zeroing the instrument
 *     with the blank removes it;
 *   - each reading carries seeded Gaussian noise (σ = 0.004), and the
 *     unknown's concentration (300–900 µg/ml) comes from the same seed.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  /* ---------- Model ---------- */
  var K = 0.0011;            // absorbance per µg of DNA at 595 nm
  var TAU = 3.2;             // min, colour development time constant
  var FULL_TIME = 15;        // min, recommended heating time
  var PEAK = 595;            // nm
  var WIDTH = 60;            // nm, illustrative band width
  var REAGENT_BLANK = 0.052; // absorbance of the reagent blank against water
  var NOISE = 0.004;
  var STD_CONC = 500;        // µg/ml working standard

  var TUBES = [
    { id: "B", name: "Blank", std: 0 },
    { id: "S1", name: "Standard 1", std: 0.2 },
    { id: "S2", name: "Standard 2", std: 0.4 },
    { id: "S3", name: "Standard 3", std: 0.6 },
    { id: "S4", name: "Standard 4", std: 0.8 },
    { id: "S5", name: "Standard 5", std: 1.0 },
    { id: "U", name: "Unknown", unknown: true }
  ];

  function rng(seed) {
    // mulberry32: small, fast, deterministic
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gauss(rand) {
    var u = 1 - rand();
    var v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function unknownConc(seed) {
    var r = rng(seed * 7 + 3);
    return 300 + 10 * Math.floor(r() * 61);   // 300 to 900 µg/ml
  }

  function development(t) {
    if (!(t > 0)) return 0;
    return Math.min(1, (1 - Math.exp(-t / TAU)) / (1 - Math.exp(-FULL_TIME / TAU)));
  }

  function spectral(lambda) {
    return Math.exp(-Math.pow(lambda - PEAK, 2) / (2 * WIDTH * WIDTH));
  }

  function dnaIn(tube) {
    if (tube.unknown) return state.vol * state.conc;
    return tube.std * STD_CONC;
  }

  function waterIn(tube) {
    return Math.round((1 - (tube.unknown ? state.vol : tube.std)) * 10) / 10;
  }

  // Colour of the complex actually formed (what the eye sees), 0 to about 0.6
  function colourAbs(m, t) {
    return state.reagent ? K * m * development(t === undefined ? state.boil : t) : 0;
  }

  function reading(tube, index) {
    if (tube.id === "B" && state.zero) return 0;
    var a = colourAbs(dnaIn(tube)) * spectral(state.lambda);
    if (state.reagent && !state.zero) a += REAGENT_BLANK;
    var r = rng(state.seed * 31 + index * 101 + 7);
    a += NOISE * gauss(r);
    return Math.round(a * 1000) / 1000;
  }

  function fit(points) {
    var n = points.length;
    var sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    points.forEach(function (p) {
      sx += p[0]; sy += p[1]; sxx += p[0] * p[0]; sxy += p[0] * p[1]; syy += p[1] * p[1];
    });
    var den = n * sxx - sx * sx;
    var m = (n * sxy - sx * sy) / den;
    var c = (sy - m * sx) / n;
    var ssTot = syy - sy * sy / n;
    var ssRes = 0;
    points.forEach(function (p) { ssRes += Math.pow(p[1] - (m * p[0] + c), 2); });
    return { m: m, c: c, r2: ssTot > 0 ? 1 - ssRes / ssTot : 0 };
  }

  /* ---------- Steps ---------- */
  var STEPS = [
    { id: "std", title: "Pipette the standards", button: "Pipette standards",
      text: "Pipette 0.2, 0.4, 0.6, 0.8 and 1.0 ml of the 500 µg/ml working standard into tubes S1 to S5, make each up to 1 ml with distilled water, and put 1 ml of water in the blank." },
    { id: "unk", title: "Pipette the unknown", button: "Pipette the unknown", field: "f-vol",
      text: "Pipette the unknown DNA sample into tube U and make it up to 1 ml with distilled water." },
    { id: "dpa", title: "Add DPA reagent", button: "Add 5 ml DPA reagent", skip: true,
      text: "Add 5 ml of diphenylamine reagent to every tube, including the blank and the unknown, and mix." },
    { id: "boil", title: "Boiling water bath", button: "Heat in the bath", field: "f-time", skip: true,
      text: "Place all the tubes in a boiling water bath. The blue colour develops as the tubes are heated." },
    { id: "spec", title: "Cool and set up the spectrophotometer", button: "Cool tubes and set up", field: "f-spec",
      text: "Cool the tubes to room temperature. Choose the wavelength and set the instrument to zero with the blank." },
    { id: "read", title: "Read the absorbances", button: "Read all tubes",
      text: "Read each tube in turn, then plot the standard curve and read the unknown from it." }
  ];

  var state;
  var busy = false;
  var reduce = V.prefersReducedMotion();
  var plotCurve = null;
  var plotSpectrum = null;

  function freshState(seed) {
    return {
      seed: seed,
      conc: unknownConc(seed),
      step: 0,
      filled: false,
      vol: null,
      reagent: null,
      boil: null,
      lambda: 595,
      zero: true,
      skipped: {},
      readings: null,
      log: [],
      done: false,
      last: "None"
    };
  }

  /* ---------- Drawing ---------- */
  var COLOURS = {
    water: [214, 232, 238],
    reagent: [240, 236, 212],
    blue: [42, 72, 158]
  };

  function mix(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); });
  }

  function rgb(c) {
    return "rgb(" + c.join(",") + ")";
  }

  function tubeX(i) {
    return 64 + i * 72;
  }

  function buildTubes() {
    var g = $("tubes");
    g.textContent = "";
    TUBES.forEach(function (tube, i) {
      var x = tubeX(i);
      var el = document.createElementNS(SVG_NS, "g");
      el.setAttribute("class", "tube");
      el.setAttribute("id", "tube-" + tube.id);
      var liquid = document.createElementNS(SVG_NS, "path");
      liquid.setAttribute("class", "tube__liquid");
      var glass = document.createElementNS(SVG_NS, "path");
      glass.setAttribute("class", "tube__glass");
      glass.setAttribute("d", "M" + (x - 13) + " 40V196a13 13 0 0 0 26 0V40");
      var label = document.createElementNS(SVG_NS, "text");
      label.setAttribute("class", "tube__label");
      label.setAttribute("x", x);
      label.setAttribute("y", 28);
      label.textContent = tube.id;
      el.appendChild(liquid);
      el.appendChild(glass);
      el.appendChild(label);
      g.appendChild(el);
    });
  }

  function liquidPath(x, ml) {
    if (ml <= 0) return "";
    var h = 10 + ml * 22;
    var top = 207 - h;
    return "M" + (x - 11) + " " + top.toFixed(1) + "V196a11 11 0 0 0 22 0V" + top.toFixed(1) + "Z";
  }

  function tubeVolume(tube) {
    var v = 0;
    if (tube.unknown) v = state.vol === null ? 0 : 1;
    else v = state.filled ? 1 : 0;
    if (state.reagent && v > 0) v += 5;
    return v;
  }

  function paintTubes(t) {
    TUBES.forEach(function (tube, i) {
      var g = $("tube-" + tube.id);
      var liquid = g.querySelector(".tube__liquid");
      var ml = tubeVolume(tube);
      liquid.setAttribute("d", liquidPath(tubeX(i), ml));
      var colour = COLOURS.water;
      if (state.reagent && ml > 0) {
        var a = colourAbs(dnaIn(tube), t);
        colour = mix(COLOURS.reagent, COLOURS.blue, a / 0.6);
      }
      liquid.style.fill = rgb(colour);
    });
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
      if (i < state.step) st = state.skipped[i] ? "skipped" : "done";
      else if (i === state.step && !state.done) st = "current";
      else st = state.done ? "done" : "todo";
      li.setAttribute("data-state", st);
      if (st === "current") li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function renderCard() {
    var done = state.done;
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Procedure complete" : step.title;
    $("card-text").textContent = done
      ? "Read the result below. Start again to try different settings, or take a new unknown sample."
      : step.text;
    ["f-vol", "f-time", "f-spec"].forEach(function (id) {
      $(id).hidden = done || step.field !== id;
    });
    $("apply").textContent = done ? "Done" : step.button;
    $("apply").disabled = done || busy;
    $("skip").hidden = done || !step.skip;
    $("skip").disabled = busy;
    ["vol", "time", "lambda", "zero", "reset", "new-sample"].forEach(function (id) {
      $(id).disabled = busy;
    });

    $("ro-sample").textContent = "U-" + state.seed;
    $("ro-step").textContent = done ? "Complete" : state.step + 1 + " of " + STEPS.length;
    $("ro-last").textContent = state.last;
  }

  function stageNote() {
    if (state.done) return "Readings taken";
    if (state.boil !== null) return state.boil > 0 ? "Heated for " + state.boil + " min" : "Not heated";
    if (state.reagent) return "Reagent added";
    if (state.vol !== null) return "Standards and unknown ready";
    if (state.filled) return "Standards ready";
    return "Empty tubes, labelled";
  }

  function render() {
    renderSteps();
    renderCard();
    paintTubes();
    $("stage-note").textContent = stageNote();
    $("rack-cap").textContent = state.reagent
      ? "Tubes with DPA reagent: blue colour shows deoxyribose"
      : state.filled ? "1 ml in each tube" : "Tubes ready for pipetting";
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

  function clearLog() {
    $("log-body").innerHTML = '<tr><td colspan="4" class="t-left"><span class="field__hint">No steps performed yet.</span></td></tr>';
  }

  function drawSpectrum() {
    var pts = [];
    for (var l = 400; l <= 700; l += 5) pts.push([l, spectral(l)]);
    var lam = Number($("lambda").value);
    var opts = {
      label: "Illustrative absorption band of the diphenylamine–DNA complex, peaking at 595 nm",
      xLabel: "Wavelength (nm)",
      yLabel: "Relative absorption",
      x: { min: 400, max: 700 },
      y: { min: 0, max: 1.05 },
      aspect: 0.62,
      series: [{ name: "Blue complex", points: pts, style: "line", color: 3 }],
      marks: [{ x: lam, y: spectral(lam), label: lam + " nm", color: 2 }]
    };
    if (plotSpectrum) plotSpectrum.update(opts);
    else plotSpectrum = V.plot($("plot-spectrum"), opts);
  }

  /* ---------- Actions ---------- */
  function applyStep() {
    if (busy || state.done) return;
    var step = STEPS[state.step];
    switch (step.id) {
      case "std":
        state.filled = true;
        state.last = "Standards pipetted";
        addLog("Pipette standards and water", "0.2–1.0 ml standard, water to 1 ml", "Six clear, colourless tubes of 1 ml (blank and S1–S5).");
        advance("Standards ready. Next, pipette the unknown.");
        break;
      case "unk":
        state.vol = Number($("vol").value);
        state.last = "Unknown pipetted";
        addLog("Pipette the unknown", V.fmt(state.vol, 1) + " ml sample + " + V.fmt(waterIn(TUBES[6]), 1) + " ml water", "Tube U holds 1 ml, colourless.");
        advance(state.vol === 0.5 ? "Unknown ready. Next, add the reagent." : "Unknown ready with " + V.fmt(state.vol, 1) + " ml of sample (the protocol uses 0.5 ml). Next, add the reagent.", state.vol === 0.5 ? null : "warn");
        break;
      case "dpa":
        state.reagent = true;
        state.last = "DPA reagent added";
        addLog("Add DPA reagent", "5 ml to every tube", "Pale straw-coloured liquid; no blue colour yet without heating.");
        advance("Reagent added. Next, heat the tubes.");
        break;
      case "boil":
        heat(Number($("time").value));
        break;
      case "spec":
        state.lambda = Number($("lambda").value);
        state.zero = $("zero").checked;
        state.last = "Spectrophotometer set";
        var notes = [];
        if (state.lambda !== PEAK) notes.push("the complex absorbs less at " + state.lambda + " nm than at 595 nm");
        if (!state.zero) notes.push("without zeroing on the blank, every reading includes the reagent’s own absorbance");
        addLog("Cool tubes, set the spectrophotometer", state.lambda + " nm, " + (state.zero ? "zeroed with the blank" : "not zeroed with the blank"), notes.length ? "Warning: " + notes.join("; ") + "." : "Instrument ready.");
        $("spectro-lambda").textContent = state.lambda + " nm";
        $("spectro-value").textContent = state.zero ? "0.000" : "–.–––";
        $("spectro-tube").textContent = state.zero ? "Blank: set to zero" : "No cuvette";
        advance(notes.length ? "Set up, but " + notes.join("; ") + "." : "Instrument zeroed with the blank. Next, read the tubes.", notes.length ? "warn" : null);
        break;
      case "read":
        readAll();
        break;
    }
  }

  function advance(message, tone) {
    state.step += 1;
    render();
    setStatus(message, tone);
  }

  function skipStep() {
    if (busy || state.done) return;
    var step = STEPS[state.step];
    state.skipped[state.step] = true;
    if (step.id === "dpa") {
      state.reagent = false;
      state.last = "Skipped the reagent";
      addLog("Skipped: DPA reagent", "–", "No reagent: no blue colour can form.");
      advance("No reagent added: no colour can form in any tube.", "warn");
    } else if (step.id === "boil") {
      state.boil = 0;
      state.last = "Skipped heating";
      addLog("Skipped: boiling water bath", "0 min", "Tubes stay pale: the reaction needs hot acid.");
      advance("Tubes not heated: the colour does not develop.", "warn");
    }
  }

  function heat(minutes) {
    busy = true;
    renderCard();
    setStatus("");
    var timer = $("timer");
    var fill = $("timer-fill");
    timer.hidden = false;
    $("bath").classList.add("is-on");
    $("steam").classList.add("is-on");
    $("timer-label").textContent = "Boiling water bath";

    function finish() {
      state.boil = minutes;
      $("bath").classList.remove("is-on");
      $("steam").classList.remove("is-on");
      $("timer-label").textContent = minutes > 0 ? "Heated, now cooling" : "Not heated";
      var dev = development(minutes);
      var effect;
      var tone = null;
      if (!state.reagent) {
        effect = "No reagent in the tubes: nothing changes.";
        tone = "warn";
      } else if (minutes === 0) {
        effect = "Tubes stay pale: the reaction needs hot acid.";
        tone = "warn";
      } else if (dev < 0.97) {
        effect = "Pale blue only: about " + Math.round(dev * 100) + "% of the full colour has developed.";
        tone = "warn";
      } else {
        effect = "Blue colour, deepest in S5; the blank stays pale.";
      }
      state.last = minutes > 0 ? "Heated " + minutes + " min" : "Not heated";
      addLog("Boiling water bath", minutes + " min", effect);
      busy = false;
      advance(effect + (tone ? "" : " Next, cool the tubes and set up the spectrophotometer."), tone);
    }

    if (reduce || minutes === 0) {
      fill.style.width = "100%";
      $("timer-time").textContent = minutes + " min of " + minutes + " min";
      finish();
      return;
    }

    var duration = 1200 + minutes * 70;   // shown much faster than real time
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      fill.style.width = (p * 100).toFixed(1) + "%";
      $("timer-time").textContent = Math.round(p * minutes) + " min of " + minutes + " min";
      if (state.reagent) paintTubes(p * minutes);
      if (p < 1) window.requestAnimationFrame(frame);
      else finish();
    }
    window.requestAnimationFrame(frame);
  }

  function readAll() {
    busy = true;
    renderCard();
    setStatus("");
    state.readings = TUBES.map(function (tube, i) { return reading(tube, i); });
    var i = 0;

    function show(k) {
      TUBES.forEach(function (t, j) {
        $("tube-" + t.id).classList.toggle("is-reading", j === k);
      });
      $("spectro-tube").textContent = TUBES[k].name;
      $("spectro-value").textContent = absText(state.readings[k]);
    }

    function done() {
      TUBES.forEach(function (t) { $("tube-" + t.id).classList.remove("is-reading"); });
      busy = false;
      state.done = true;
      state.last = "Readings taken";
      var u = state.readings[6];
      addLog("Read all tubes", state.lambda + " nm", "Blank " + absText(state.readings[0]) + ", S5 " + absText(state.readings[5]) + ", unknown " + absText(u) + ".");
      state.step = STEPS.length;
      render();
      showResults();
    }

    if (reduce) {
      show(6);
      done();
      return;
    }
    (function next() {
      show(i);
      i += 1;
      if (i < TUBES.length) setTimeout(next, 320);
      else setTimeout(done, 320);
    })();
  }

  /* ---------- Results ---------- */
  function analyse() {
    var pts = [];
    for (var i = 1; i <= 5; i++) pts.push([dnaIn(TUBES[i]), state.readings[i]]);
    var f = fit(pts);
    var au = state.readings[6];
    var usable = f.m > 0.0002 && f.r2 > 0.9;
    var xu = usable ? (au - f.c) / f.m : NaN;
    return { pts: pts, f: f, au: au, usable: usable, xu: xu, conc: usable ? xu / state.vol : NaN };
  }

  function showResults() {
    var r = analyse();
    renderTable();
    $("download").disabled = false;

        $("sum-m").textContent = V.fmt(r.f.m, 6);
    $("sum-m").appendChild(small(" per µg"));
    $("sum-c").textContent = V.fmt(r.f.c, 4);
    $("sum-r2").textContent = V.fmt(r.f.r2, 4);
    if (r.usable) {
      $("sum-xu").textContent = V.fmt(r.xu, 1);
      $("sum-xu").appendChild(small("µg"));
      $("sum-conc").textContent = V.fmt(r.conc, 1);
      $("sum-conc").appendChild(small("µg/ml"));
    } else {
      $("sum-xu").textContent = "–";
      $("sum-conc").textContent = "–";
    }
    $("sum-true").textContent = String(state.conc);
    $("sum-true").appendChild(small("µg/ml"));

    drawCurve(r);
    verdict(r);
  }

  function absText(a) {
    return a.toFixed(3).replace("-", "−");
  }

  function small(text) {
    var s = document.createElement("small");
    s.textContent = text;
    return s;
  }

  function renderTable() {
    var body = $("table-body");
    body.textContent = "";
    TUBES.forEach(function (tube, i) {
      var cells = [
        i + 1,
        tube.name,
        tube.unknown ? "–" : V.fmt(tube.std, 1),
        tube.unknown ? V.fmt(state.vol, 1) : "–",
        V.fmt(waterIn(tube), 1),
        state.reagent ? "5" : "0",
        tube.unknown ? "?" : String(dnaIn(tube)),
        absText(state.readings[i])
      ];
      var tr = document.createElement("tr");
      cells.forEach(function (v, j) {
        var td = document.createElement("td");
        td.textContent = v;
        if (j === 1) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("th-lambda").textContent = "at " + state.lambda + " nm";
  }

  function drawCurve(r) {
    var xmax = 550;
    var series = [{ name: "Standards", points: r.pts, style: "points", color: 1, radius: 4 }];
    var marks = [];
    if (r.usable) {
      var top = Math.max(xmax, r.xu * 1.05);
      series.push({ name: "Least-squares line", points: [[0, r.f.c], [top, r.f.m * top + r.f.c]], style: "line", color: 1, dashed: true });
      marks.push({ x: r.xu, y: r.au, label: "Unknown", color: 2 });
      xmax = top;
    }
    var ymax = Math.max(0.1, r.au, Math.max.apply(null, r.pts.map(function (p) { return p[1]; }))) * 1.12;
    var opts = {
      label: "Standard curve of absorbance against micrograms of DNA, with the least-squares line and the unknown",
      xLabel: "DNA in the tube (µg)",
      yLabel: "Absorbance",
      x: { min: 0, max: Math.ceil(xmax / 50) * 50 },
      y: { min: Math.min(0, r.f.c - 0.01), max: ymax },
      aspect: 0.62,
      series: series,
      marks: marks,
      bands: [{ x1: 100, x2: 500, color: "muted" }]
    };
    var host = $("plot-curve");
    if (plotCurve) plotCurve.update(opts);
    else { host.textContent = ""; plotCurve = V.plot(host, opts); }
  }

  function verdict(r) {
    var problems = [];
    var notes = [];
    var dev = development(state.boil);
    if (!state.reagent) problems.push("No DPA reagent was added, so no colour formed and the standards give no usable line.");
    else if (state.boil === 0) problems.push("The tubes were not heated, so the colour did not develop and the standards give no usable line.");
    else if (dev < 0.97) notes.push("Heating for " + state.boil + " min developed only about " + Math.round(dev * 100) + "% of the colour. Standards and unknown were treated alike, so the estimate is still usable, but the readings are smaller and less precise. Heat for 15 min.");
    if (state.reagent && state.boil > 0 && state.lambda !== PEAK) {
      var s = spectral(state.lambda);
      if (!r.usable) problems.push("At " + state.lambda + " nm the complex absorbs only about " + Math.round(s * 100) + "% as strongly as at 595 nm, so the readings are lost in the noise.");
      else notes.push("At " + state.lambda + " nm the complex absorbs only about " + Math.round(s * 100) + "% as strongly as at 595 nm, so the curve is flatter and less sensitive. Read at 595 nm.");
    }
    if (state.reagent && !state.zero) notes.push("The instrument was not zeroed with the blank, so every reading includes about " + REAGENT_BLANK.toFixed(3) + " from the reagent itself: the blank reads " + absText(state.readings[0]) + " and the line does not pass through the origin. The least-squares intercept absorbs this offset, but a line forced through zero would not.");
    if (r.usable) {
      if (r.xu > 500) problems.push("The unknown tube (" + V.fmt(r.xu, 1) + " µg) is above the highest standard. Do not extend the line: repeat with a smaller volume of sample.");
      else if (r.xu < 100) notes.push("The unknown tube (" + V.fmt(r.xu, 1) + " µg) is below the lowest standard, where the estimate is least reliable. Use a larger volume of sample.");
      var err = (r.conc - state.conc) / state.conc * 100;
      notes.push("Your estimate differs from the actual concentration by " + V.fmt(err, 1) + "%.");
      if (Math.abs(err) > 5 && !problems.length) problems.push("The estimate is more than 5% from the actual value.");
    }

    var el = $("verdict");
    el.className = "verdict";
    var title;
    if (!r.usable) {
      title = "No usable standard curve";
      el.setAttribute("data-tone", "warn");
    } else if (problems.length) {
      title = "The result needs attention";
      el.setAttribute("data-tone", "warn");
    } else if (notes.length > 1) {
      title = "Result obtained, with caveats";
      el.setAttribute("data-tone", "warn");
    } else {
      title = "Good assay";
      el.removeAttribute("data-tone");
    }
    var text = problems.concat(notes).join(" ");
    if (r.usable && !problems.length && notes.length === 1) {
      text = "The unknown tube holds " + V.fmt(r.xu, 1) + " µg of DNA from " + V.fmt(state.vol, 1) + " ml of sample, so the sample contains " + V.fmt(r.conc, 1) + " µg/ml. " + text;
    }
    el.innerHTML = "<strong></strong><span></span>";
    el.querySelector("strong").textContent = title;
    el.querySelector("span").textContent = text;
    setStatus(r.usable ? "Readings taken. The standard curve and result are below." : "Readings taken, but the standards show no usable colour. See the result below.", r.usable && !problems.length ? "ok" : "warn");
  }

  function clearResults() {
    var el = $("verdict");
    el.className = "sim-empty";
    el.removeAttribute("data-tone");
    el.textContent = "Finish the procedure and read the tubes to see the result.";
    ["sum-m", "sum-c", "sum-r2", "sum-xu", "sum-conc", "sum-true"].forEach(function (id) { $(id).textContent = "–"; });
    $("table-body").innerHTML = '<tr><td colspan="8" class="t-left"><span class="field__hint">Read the tubes to fill the table.</span></td></tr>';
    $("th-lambda").textContent = "at 595 nm";
    $("download").disabled = true;
    if (plotCurve) {
      plotCurve = null;
    }
    $("plot-curve").innerHTML = '<p class="sim-empty">Read the tubes to plot the standard curve.</p>';
  }

  function download() {
    if (!state.readings) return;
    var r = analyse();
    var rows = [["S. no.", "Tube", "Standard (ml)", "Unknown (ml)", "Water (ml)", "DPA reagent (ml)", "DNA (ug)", "Absorbance at " + state.lambda + " nm"]];
    TUBES.forEach(function (tube, i) {
      rows.push([
        i + 1, tube.name,
        tube.unknown ? "" : tube.std,
        tube.unknown ? state.vol : "",
        waterIn(tube),
        state.reagent ? 5 : 0,
        tube.unknown ? "" : dnaIn(tube),
        state.readings[i].toFixed(3)
      ]);
    });
    rows.push([]);
    rows.push(["Slope (per ug)", r.f.m.toFixed(6)]);
    rows.push(["Intercept", r.f.c.toFixed(4)]);
    rows.push(["R squared", r.f.r2.toFixed(4)]);
    rows.push(["DNA in unknown tube (ug)", r.usable ? r.xu.toFixed(1) : ""]);
    rows.push(["Unknown concentration (ug/ml)", r.usable ? r.conc.toFixed(1) : ""]);
    rows.push(["Actual concentration (ug/ml)", state.conc]);
    V.downloadCSV("dpa-dna-quantification-U" + state.seed + ".csv", rows);
  }

  function reset(seed) {
    if (busy) return;
    state = freshState(seed === undefined ? state.seed : seed);
    $("timer").hidden = true;
    $("timer-fill").style.width = "0";
    $("spectro-lambda").textContent = "– nm";
    $("spectro-tube").textContent = "No cuvette";
    $("spectro-value").textContent = "–.–––";
    $("vol").value = 0.5; V.syncRange($("vol")); $("vol-out").textContent = "0.5 ml";
    $("time").value = 15; V.syncRange($("time")); $("time-out").textContent = "15 min";
    $("lambda").value = "595";
    $("zero").checked = true;
    clearResults();
    clearLog();
    drawSpectrum();
    render();
    setStatus("Unknown sample U-" + state.seed + " on the bench. Start by pipetting the standards.");
  }

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", applyStep);
  $("skip").addEventListener("click", skipStep);
  $("reset").addEventListener("click", function () { reset(); });
  $("new-sample").addEventListener("click", function () {
    reset(1000 + Math.floor(Math.random() * 9000));
  });
  $("download").addEventListener("click", download);
  $("vol").addEventListener("input", function (e) {
    $("vol-out").textContent = V.fmt(Number(e.target.value), 1) + " ml";
  });
  $("time").addEventListener("input", function (e) {
    $("time-out").textContent = e.target.value + " min";
  });
  $("lambda").addEventListener("change", drawSpectrum);
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
    reduce = mq.matches;
  });

  buildTubes();
  state = freshState(4821);
  reset(4821);
})();
