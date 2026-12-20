/*
 * Genomic DNA from E. coli: step-by-step bench simulation.
 *
 * The tube goes through the twelve steps of the procedure. A small,
 * qualitative model follows what fraction of the DNA survives each step
 * (0 to 1) and flags shearing and salt carry-over:
 *   - pelleting: fraction of cells pelleted ~ (rpm / 10,000)^2 x (t / 5 min),
 *     capped at 1, so a gentle or short spin leaves cells in the medium;
 *   - GTE resuspends the pellet; without it SDS lyses the clump unevenly;
 *   - 1% SDS lyses the cells, complete at 400 ul for 5 min;
 *   - ice-cold isopropanol (700 ul) with salt precipitates the DNA; warm
 *     isopropanol works less well; overfilling the 1.5 ml tube loses lysate;
 *   - gentle inversion gives long threads; vortexing shears the DNA, which
 *     then runs as a smear on the gel;
 *   - the DNA pellet needs ~10,000 rpm for 20 min; pouring off the pellet
 *     instead of the alcohol loses everything;
 *   - skipping the 70% ethanol wash leaves salt and SDS that distort the band.
 * The numbers show the direction of each effect, not measured yields.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var COLORS = {
    culture: ["#e1d3a6", 0.95],
    cloudy: ["#e7dcb8", 0.85],
    medium: ["#efe7c6", 0.75],
    suspension: ["#ece6d6", 0.92],
    partLysate: ["#edeadf", 0.85],
    lysate: ["#e9f0ef", 0.9],
    alcohol: ["#f4f8f9", 0.85],
    ethanol: ["#f4f8f9", 0.85],
    te: ["#eef4f3", 0.9]
  };

  var STEPS = [
    {
      id: "culture", title: "Take the culture", button: "Pipette the culture", noSkip: true,
      text: "Pipette the overnight culture of E. coli DH5α into a 1.5 ml microcentrifuge tube.",
      vol: { min: 250, max: 1500, step: 250, value: 1500, label: "Culture volume", hint: "Recommended: 1.5 ml (1500 µl)." },
      pipette: true
    },
    {
      id: "spin1", title: "Centrifuge the cells", button: "Start the centrifuge",
      text: "Spin the tube to collect the cells as a pellet at the tip. Balance the rotor with a second tube.",
      speed: { value: 10000, hint: "Recommended: 10,000 rpm." },
      time: { min: 1, max: 20, step: 1, value: 5, label: "Spin time", hint: "Recommended: 5 min. Try 2,000 rpm or 1 min to see what goes wrong." },
      spin: true
    },
    {
      id: "discard1", title: "Remove the medium", button: "Pour off", noSkip: true,
      text: "Pour off one part of the tube into the waste beaker.",
      choice: { legend: "What to keep", a: "Pour off the supernatant, keep the cell pellet", b: "Keep the supernatant, discard the pellet" }
    },
    {
      id: "gte", title: "Resuspend in GTE", button: "Add GTE and resuspend",
      text: "Add GTE mix (glucose, Tris-HCl, EDTA) and pipette up and down until no clumps remain, then leave at room temperature.",
      vol: { min: 25, max: 300, step: 25, value: 100, label: "GTE volume", hint: "Recommended: 100 µl." },
      time: { min: 1, max: 15, step: 1, value: 5, label: "Incubation at room temperature", hint: "Recommended: 5 min." },
      pipette: true
    },
    {
      id: "sds", title: "Lyse with 1% SDS", button: "Add SDS",
      text: "Add 1% SDS, mix gently and leave at room temperature while the cells lyse.",
      vol: { min: 100, max: 600, step: 50, value: 400, label: "1% SDS volume", hint: "Recommended: 400 µl." },
      time: { min: 1, max: 15, step: 1, value: 5, label: "Lysis time", hint: "Recommended: 5 min at room temperature." },
      pipette: true
    },
    {
      id: "alcohol", title: "Add NaCl and isopropanol", button: "Add NaCl and isopropanol",
      text: "Add 60 µl of 10 mM NaCl, then isopropanol, keeping the tube on ice.",
      vol: { min: 100, max: 1000, step: 50, value: 700, label: "Isopropanol volume", hint: "Recommended: 700 µl, ice-cold." },
      choice: { legend: "Isopropanol temperature", a: "Ice-cold, tube kept on ice", b: "Room temperature" },
      pipette: true
    },
    {
      id: "mix", title: "Mix", button: "Mix the tube",
      text: "Mix the alcohol into the lysate. Watch what forms where the two layers meet.",
      choice: { legend: "How to mix", a: "Invert gently 10 to 15 times", b: "Vortex at full speed" }
    },
    {
      id: "spin2", title: "Centrifuge the DNA", button: "Start the centrifuge",
      text: "Spin the tube to collect the precipitated DNA at the tip.",
      speed: { value: 10000, hint: "Recommended: 10,000 rpm." },
      time: { min: 1, max: 30, step: 1, value: 20, label: "Spin time", hint: "Recommended: 20 min." },
      spin: true
    },
    {
      id: "discard2", title: "Remove the alcohol", button: "Pour off", noSkip: true,
      text: "Pour off one part of the tube into the waste beaker.",
      choice: { legend: "What to keep", a: "Pour off the alcohol, keep the DNA pellet", b: "Keep the liquid, discard the pellet" }
    },
    {
      id: "wash", title: "Wash with 70% ethanol", button: "Wash the pellet",
      text: "Rinse the pellet with 70% ethanol, spin for 2 minutes and pour the ethanol off.",
      vol: { min: 200, max: 1000, step: 100, value: 500, label: "70% ethanol volume", hint: "Recommended: about 500 µl." },
      pipette: true
    },
    {
      id: "dissolve", title: "Dry and dissolve", button: "Dissolve the DNA",
      text: "Let the pellet air-dry with the lid open, then dissolve it in TE buffer.",
      vol: { min: 20, max: 200, step: 10, value: 50, label: "TE buffer volume", hint: "Recommended: 50 µl. More buffer gives a more dilute sample." },
      pipette: true
    },
    {
      id: "gel", title: "Run the gel", button: "Run the gel and observe", noSkip: true,
      text: "Mix an aliquot with loading buffer, load it next to the expected result and run the agarose gel."
    }
  ];

  var state;
  var busy = false;
  var reduce = V.prefersReducedMotion();

  function freshState() {
    return {
      step: 0,
      cellsIn: 0,
      pelleted: 0,
      cells: 0,
      resusp: 0,
      lysis: 0,
      overflowKeep: 1,
      precip: 0,
      mixF: 0,
      sheared: false,
      pel2: 0,
      kept2: 0,
      washed: false,
      salt: false,
      dissolveVol: 0,
      dissolved: false,
      observed: false,
      marks: {},
      issues: [],
      log: [],
      last: "None",
      tube: { vol: 0, color: COLORS.culture, layer: 0, pellet: 0, pelletKind: "cells", threads: 0, flecks: 0 }
    };
  }

  function clamp(x) {
    return Math.max(0, Math.min(1, x));
  }

  function rpmText(n) {
    return Number(n).toLocaleString("en-GB") + " rpm";
  }

  /* ---------- Model: one function per step ---------- */
  function dnaReleased() {
    return state.cells * state.resusp * state.lysis * state.overflowKeep;
  }

  function finalDNA() {
    return dnaReleased() * state.precip * state.mixF * state.pel2 * state.kept2;
  }

  var RUN = {
    culture: function (v) {
      state.cellsIn = v.vol / 1500;
      state.tube.vol = v.vol;
      state.tube.color = COLORS.culture;
      var obs = "Turbid, cream-coloured culture in the tube.";
      if (v.vol < 1500) obs += " Less culture means fewer cells and less DNA at the end.";
      return { obs: obs, setting: v.vol + " µl" };
    },
    spin1: function (v) {
      var p = clamp(Math.pow(v.speed / 10000, 2) * (v.time / 5));
      state.pelleted = p;
      var t = state.tube;
      t.pelletKind = "cells";
      if (p >= 0.9) {
        t.color = COLORS.medium;
        t.pellet = 1;
        return { obs: "Firm, off-white cell pellet at the tip; clear, yellowish supernatant.", setting: rpmText(v.speed) + ", " + v.time + " min" };
      }
      t.color = p >= 0.5 ? COLORS.cloudy : COLORS.culture;
      t.pellet = p;
      return {
        obs: p >= 0.5 ? "Loose pellet and a cloudy supernatant: many cells are still suspended." : "Hardly any pellet: most cells are still suspended in the medium.",
        setting: rpmText(v.speed) + ", " + v.time + " min",
        warn: "The first spin was too gentle or too short, so cells were poured away with the medium."
      };
    },
    discard1: function (v) {
      var t = state.tube;
      if (v.choice === "a") {
        state.cells = state.cellsIn * state.pelleted;
        t.vol = 0;
        if (state.pelleted >= 0.9) return { obs: "Medium poured off; the cell pellet stays in the tip.", setting: "Kept pellet" };
        if (state.pelleted === 0) {
          t.pellet = 0;
          return { obs: "Medium poured off with all the cells still in it: the tube is empty.", setting: "Kept pellet", warn: "Without a spin there was no pellet, so all the cells went into the waste." };
        }
        return { obs: "Medium poured off, but the cloudy supernatant carried cells away.", setting: "Kept pellet", warn: null };
      }
      state.cells = state.cellsIn * (1 - state.pelleted) * 0.03;
      t.vol = 0;
      t.pellet = 0;
      return { obs: "The pellet, which holds the cells, went into the waste. Spent medium has almost no cells.", setting: "Kept supernatant", warn: "The cell pellet was discarded instead of the medium, so there were no cells to extract." };
    },
    gte: function (v) {
      var t = state.tube;
      t.vol = v.vol;
      if (state.cells < 0.03) {
        state.resusp = 1;
        t.color = COLORS.te;
        t.pellet = 0;
        return { obs: "Nothing to resuspend: the tube holds almost no cells.", setting: v.vol + " µl, " + v.time + " min" };
      }
      t.color = COLORS.suspension;
      if (v.vol < 75) {
        state.resusp = 0.7;
        t.pellet = 0.4;
        return { obs: "Too little GTE: clumps of cells remain.", setting: v.vol + " µl, " + v.time + " min", warn: "Too little GTE left clumps of cells that SDS could not reach." };
      }
      state.resusp = v.time >= 2 ? 1 : 0.9;
      t.pellet = 0;
      return { obs: "Pellet resuspended into an even, milky suspension.", setting: v.vol + " µl, " + v.time + " min" };
    },
    sds: function (v) {
      var t = state.tube;
      state.lysis = clamp(v.time / 5) * clamp(v.vol / 400);
      addVolume(v.vol);
      if (state.cells < 0.03) {
        t.color = COLORS.lysate;
        return { obs: "The liquid stays clear, but there are no cells to lyse.", setting: v.vol + " µl, " + v.time + " min" };
      }
      t.pellet = state.resusp < 1 ? 0.25 : 0;
      if (state.lysis >= 0.9) {
        t.color = COLORS.lysate;
        return { obs: "Suspension turned clear and viscous, and strings when pipetted: the cells lysed and released their DNA.", setting: v.vol + " µl, " + v.time + " min" };
      }
      t.color = COLORS.partLysate;
      return { obs: "Only partly cleared: lysis is incomplete.", setting: v.vol + " µl, " + v.time + " min", warn: "Lysis was incomplete (too little SDS or too short a time), so less DNA was released." };
    },
    alcohol: function (v) {
      var cold = v.choice === "a";
      state.precip = clamp(v.vol / 700) * (cold ? 1 : 0.6);
      var over = addVolume(60 + v.vol);
      state.tube.layer = Math.min(v.vol, state.tube.vol);
      var obs = "Isopropanol forms a clear layer over the viscous lysate.";
      var warn = null;
      if (over) {
        obs += " The tube overflowed and some lysate was lost.";
        warn = "Too much liquid overfilled the 1.5 ml tube and lysate was lost.";
      } else if (!cold) {
        warn = "Room-temperature isopropanol precipitates DNA less completely than ice-cold isopropanol.";
      } else if (v.vol < 500) {
        warn = "Too little isopropanol to precipitate all the DNA.";
      }
      return { obs: obs, setting: "60 µl NaCl + " + v.vol + " µl isopropanol, " + (cold ? "ice-cold" : "room temperature"), warn: warn };
    },
    mix: function (v) {
      var t = state.tube;
      t.layer = 0;
      t.color = COLORS.alcohol;
      var avail = dnaReleased() * state.precip;
      if (v.choice === "b") {
        state.mixF = 0.9;
        state.sheared = true;
        t.flecks = avail > 0.05 ? 1 : 0;
        return { obs: avail > 0.05 ? "Only fine white flecks appear instead of long threads." : "The layers mix but hardly anything precipitates.", setting: "Vortexed", warn: "Vortexing sheared the long genomic DNA into short fragments." };
      }
      state.mixF = 1;
      if (state.precip === 0) return { obs: "Nothing precipitates: there is no alcohol in the tube.", setting: "Inverted gently" };
      t.threads = avail > 0.05 ? clamp(avail + 0.3) : 0;
      return { obs: avail > 0.05 ? "White threads of DNA appear where the two layers meet." : "The layers mix, but hardly any DNA appears: little was released.", setting: "Inverted gently" };
    },
    spin2: function (v) {
      var t = state.tube;
      state.pel2 = clamp(Math.pow(v.speed / 10000, 2) * (v.time / 20));
      var amount = dnaReleased() * state.precip * state.mixF;
      t.threads = 0;
      t.flecks = 0;
      t.pelletKind = "dna";
      t.pellet = amount > 0.03 ? clamp(0.4 + amount) * state.pel2 : 0;
      var setting = rpmText(v.speed) + ", " + v.time + " min";
      if (amount <= 0.03) return { obs: "No visible pellet: there was little or no precipitated DNA to collect.", setting: setting };
      if (state.pel2 >= 0.9) return { obs: "A small white, glassy DNA pellet sits at the tip; the liquid above is clear.", setting: setting };
      if (state.pel2 >= 0.3) return { obs: "Loose, smeary pellet: some DNA is still floating in the alcohol.", setting: setting, warn: "The DNA spin was too gentle or too short, so part of the DNA was poured off." };
      return { obs: "Almost no pellet: most of the DNA is still floating.", setting: setting, warn: "The DNA spin was far too gentle or too short to collect the DNA." };
    },
    discard2: function (v) {
      var t = state.tube;
      t.vol = 0;
      if (v.choice === "a") {
        state.kept2 = 1;
        return { obs: t.pellet > 0 ? "Alcohol poured off; the DNA pellet stays stuck in the tip." : "Alcohol poured off; nothing is left in the tube.", setting: "Kept pellet" };
      }
      state.kept2 = 0;
      t.pellet = 0;
      return { obs: "The DNA pellet went into the waste with the tube contents.", setting: "Kept liquid", warn: "The DNA pellet was discarded instead of the alcohol." };
    },
    wash: function (v) {
      state.washed = true;
      state.salt = false;
      state.tube.vol = 0;
      return { obs: "Pellet rinsed with 70% ethanol and the ethanol poured off: salt and SDS washed away.", setting: v.vol + " µl" };
    },
    dissolve: function (v) {
      var t = state.tube;
      state.dissolveVol = v.vol;
      state.dissolved = true;
      t.vol = v.vol;
      t.color = COLORS.te;
      t.layer = 0;
      var had = t.pellet > 0;
      t.pellet = 0;
      return { obs: had ? "Pellet air-dried and dissolved: a clear, slightly viscous DNA solution." : "Buffer added, but there was no visible pellet to dissolve.", setting: v.vol + " µl TE" };
    }
  };

  var SKIP = {
    spin1: function () {
      state.pelleted = 0;
      return { obs: "Not centrifuged: the cells are still suspended in the medium.", warn: "The cells were never pelleted." };
    },
    gte: function () {
      state.resusp = 0.6;
      return { obs: "No GTE: the pellet is not resuspended, so SDS will lyse it unevenly.", warn: "The pellet was not resuspended in GTE, so lysis was uneven and there was no EDTA to protect the DNA." };
    },
    sds: function () {
      state.lysis = 0;
      return { obs: "No detergent: the cells stay intact and the suspension stays cloudy.", warn: "SDS was skipped, so the cells never lysed and no DNA was released." };
    },
    alcohol: function () {
      state.precip = 0;
      return { obs: "No alcohol: the DNA stays dissolved and cannot be pelleted.", warn: "Without isopropanol the DNA never precipitated." };
    },
    mix: function () {
      state.mixF = 0.5;
      return { obs: "Layers left unmixed: DNA precipitates only at the interface.", warn: "The layers were not mixed, so only part of the DNA precipitated." };
    },
    spin2: function () {
      state.pel2 = 0.15;
      state.tube.threads = 0;
      state.tube.flecks = 0;
      return { obs: "Not centrifuged: the DNA is not collected; only a few threads stick to the wall.", warn: "Without the second spin the DNA was poured off with the alcohol." };
    },
    wash: function () {
      state.salt = true;
      return { obs: "Not washed: salt and SDS stay with the DNA.", warn: "Skipping the 70% ethanol wash left salt and SDS that distort the band." };
    },
    dissolve: function () {
      state.dissolved = false;
      return { obs: "Pellet left dry: nothing dissolves to load into the well.", warn: "The pellet was never dissolved, so no DNA was loaded." };
    }
  };

  function addVolume(add) {
    var t = state.tube;
    var total = t.vol + add;
    if (total > 1500) {
      state.overflowKeep *= 1500 / total;
      t.vol = 1500;
      return true;
    }
    t.vol = total;
    return false;
  }

  /* ---------- Tube drawing ---------- */
  function levelY(vol) {
    var f = Math.min(1, vol / 1600);
    var cone = 0.12;
    if (f <= cone) return 238 - 68 * Math.sqrt(f / cone);
    return 170 - ((f - cone) / (1 - cone)) * 130;
  }

  function paintTube() {
    var t = state.tube;
    var top = t.vol > 0 ? levelY(t.vol) : 238;
    var liquid = $("liquid");
    liquid.setAttribute("y", top.toFixed(1));
    liquid.setAttribute("height", (238 - top).toFixed(1));
    liquid.style.fill = t.color[0];
    liquid.style.fillOpacity = t.color[1];

    var layer = $("layer");
    var layerBottom = t.layer > 0 ? levelY(Math.max(0, t.vol - t.layer)) : top;
    layer.setAttribute("y", top.toFixed(1));
    layer.setAttribute("height", Math.max(0, layerBottom - top).toFixed(1));
    layer.style.fillOpacity = t.layer > 0 ? "0.95" : "0";

    var pellet = $("pellet");
    pellet.style.opacity = t.pellet > 0 ? (0.35 + 0.65 * clamp(t.pellet)).toFixed(2) : "0";
    pellet.style.fill = t.pelletKind === "dna" ? "#fbfbf8" : "#efe5cc";

    var y = Math.min(200, top + 14);
    $("threads").setAttribute("transform", "translate(0 " + y.toFixed(1) + ")");
    $("flecks").setAttribute("transform", "translate(0 " + y.toFixed(1) + ")");
    $("threads").style.opacity = t.threads > 0 ? clamp(t.threads).toFixed(2) : "0";
    $("flecks").style.opacity = t.flecks > 0 ? "1" : "0";
  }

  function tubeCaption() {
    var t = state.tube;
    if (state.observed) return "DNA sample loaded on the gel";
    if (t.vol === 0 && t.pellet > 0) return t.pelletKind === "dna" ? "DNA pellet at the tip" : "Cell pellet at the tip";
    if (t.vol === 0) return "Empty 1.5 ml tube";
    return t.vol + " µl in the tube";
  }

  /* ---------- Gel ---------- */
  function rect(parent, x, y, w, h, attrs) {
    var el = document.createElementNS(SVG_NS, "rect");
    el.setAttribute("x", x);
    el.setAttribute("y", y);
    el.setAttribute("width", w);
    el.setAttribute("height", h);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    parent.appendChild(el);
    return el;
  }

  function tag(parent, y, text) {
    var el = document.createElementNS(SVG_NS, "text");
    el.setAttribute("class", "gel__tag");
    el.setAttribute("x", "23");
    el.setAttribute("y", y);
    el.textContent = text;
    parent.appendChild(el);
  }

  function drawLane(group, cx, lane) {
    group.innerHTML = "";
    if (lane.band > 0.02) {
      if (lane.salt) {
        rect(group, cx - 19, 54, 38, 11, { class: "gel__band", rx: 5, opacity: (lane.band * 0.75).toFixed(2) });
      } else {
        rect(group, cx - 16, 56, 32, 5, { class: "gel__band", rx: 1.5, opacity: lane.band.toFixed(2) });
      }
    }
    if (lane.smear > 0.02) {
      rect(group, cx - 15, 60, 30, 150, { fill: "url(#smear-grad)", opacity: lane.smear.toFixed(2) });
    }
    if (lane.rna > 0.02) {
      rect(group, cx - 16, 200, 32, 30, { fill: "url(#haze-grad)", opacity: lane.rna.toFixed(2) });
    }
  }

  function laneForPrep() {
    var dna = state.dissolved ? finalDNA() : 0;
    var conc = state.dissolveVol > 0 ? (dna * 50) / state.dissolveVol : 0;
    var band = 0.9 * clamp(conc);
    var rnaSource = state.cells * state.resusp * state.lysis * state.overflowKeep * state.precip * state.mixF * state.pel2 * state.kept2;
    return {
      dna: dna,
      band: state.sheared ? band * 0.3 : band,
      smear: state.sheared ? band * 0.95 : 0,
      salt: state.salt && band > 0.02,
      rna: state.dissolved ? 0.75 * clamp(rnaSource * 50 / Math.max(1, state.dissolveVol)) : 0
    };
  }

  function drawGel(show) {
    var exp = $("lane-expected");
    var yours = $("lane-yours");
    var tags = $("gel").querySelectorAll(".gel__tag");
    Array.prototype.forEach.call(tags, function (t) { t.parentNode.removeChild(t); });
    if (!show) {
      exp.innerHTML = "";
      yours.innerHTML = "";
      $("gel-cap").textContent = "Gel not run yet";
      return null;
    }
    drawLane(exp, 65, { band: 0.85, smear: 0, rna: 0.7 });
    var lane = laneForPrep();
    drawLane(yours, 135, lane);
    tag(exp, 60, "gDNA");
    tag(exp, 219, "RNA");
    $("gel-cap").textContent = "Agarose gel, inverted image";
    $("gel-desc").textContent = "Agarose gel. Expected lane: one sharp band of genomic DNA near the well and a faint RNA haze near the bottom. Your lane: " + describeLane(lane) + ".";
    return lane;
  }

  function describeLane(lane) {
    if (lane.band <= 0.02 && lane.smear <= 0.02) return "no DNA band";
    var parts = [];
    if (lane.smear > 0.02) parts.push("a smear running down the lane");
    else if (lane.salt) parts.push("a broad, distorted band near the well");
    else parts.push(lane.band > 0.5 ? "a strong sharp band near the well" : "a faint band near the well");
    if (lane.rna > 0.02) parts.push("an RNA haze near the bottom");
    return parts.join(" and ");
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
      if (i < state.step || state.observed) st = state.marks[i] || "done";
      else if (i === state.step) st = "current";
      else st = "todo";
      li.setAttribute("data-state", st);
      if (i === state.step && !state.observed) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function setupField(name, cfg, unit) {
    var field = $(name + "-field");
    field.hidden = !cfg;
    if (!cfg) return;
    var input = $(name);
    if (cfg.min !== undefined) input.min = cfg.min;
    if (cfg.max !== undefined) input.max = cfg.max;
    if (cfg.step !== undefined) input.step = cfg.step;
    input.value = cfg.value;
    if (cfg.label && $(name + "-label")) $(name + "-label").textContent = cfg.label;
    $(name + "-hint").textContent = cfg.hint || "";
    $(name + "-out").textContent = name === "speed" ? rpmText(input.value) : input.value + " " + unit;
    V.syncRange(input);
  }

  function renderCard() {
    var done = state.observed;
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Procedure complete" : step.title;
    $("card-text").textContent = done ? "Read the result below, or start again and change a step to see its effect on the gel." : step.text;
    setupField("vol", done ? null : step.vol, "µl");
    setupField("speed", done ? null : step.speed, "rpm");
    setupField("time", done ? null : step.time, "min");
    var choice = done ? null : step.choice;
    $("choice-field").hidden = !choice;
    if (choice) {
      $("choice-legend").textContent = choice.legend;
      $("choice-a").textContent = choice.a;
      $("choice-b").textContent = choice.b;
      document.querySelector('input[name="choice"][value="a"]').checked = true;
    }
    $("apply").textContent = done ? "Observed" : step.button;
    $("apply").disabled = done || busy;
    $("skip").hidden = done || !!step.noSkip;
    $("skip").disabled = busy;
    ["vol", "speed", "time", "reset"].forEach(function (id) { $(id).disabled = busy; });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="choice"]'), function (r) { r.disabled = busy; });
  }

  function renderReadouts() {
    $("ro-step").textContent = state.observed ? "Complete" : state.step + 1 + " of " + STEPS.length;
    var vol = $("ro-vol");
    vol.textContent = String(state.tube.vol);
    var small = document.createElement("small");
    small.textContent = "µl";
    vol.appendChild(small);
    $("ro-last").textContent = state.last;
    $("tube-cap").textContent = tubeCaption();
    $("stage-note").textContent = state.observed ? "Gel run and observed" : state.step === 0 ? "Empty tube" : "After: " + state.last.toLowerCase();
  }

  function render() {
    renderSteps();
    renderCard();
    renderReadouts();
    paintTube();
  }

  function addLog(action, setting, obs) {
    state.log.push({ n: state.log.length + 1, action: action, setting: setting, obs: obs });
    var body = $("log-body");
    body.innerHTML = "";
    state.log.forEach(function (entry) {
      var tr = document.createElement("tr");
      [entry.n, entry.action, entry.setting, entry.obs].forEach(function (v, i) {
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

  /* ---------- Animation ---------- */
  function animate(step, values, done) {
    var minutes = step.time ? values.time : 0;
    if (reduce || (!step.spin && !step.pipette)) {
      done();
      return;
    }
    var timer = $("timer");
    var fill = $("timer-fill");
    timer.hidden = false;
    var label = step.spin ? "Centrifuging at " + rpmText(values.speed) : step.title;
    $("timer-label").textContent = label;
    if (step.spin) $("tube").classList.add("is-spinning");
    if (step.pipette) $("pipette").classList.add("is-on");
    var duration = 900 + Math.min(minutes, 30) * 45;
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      fill.style.width = (p * 100).toFixed(1) + "%";
      $("timer-time").textContent = minutes ? Math.round(p * minutes) + " min of " + minutes + " min" : Math.round(p * 100) + "%";
      if (p < 1) {
        window.requestAnimationFrame(frame);
      } else {
        $("tube").classList.remove("is-spinning");
        $("pipette").classList.remove("is-on");
        $("timer-label").textContent = label + ": done";
        done();
      }
    }
    window.requestAnimationFrame(frame);
  }

  /* ---------- Actions ---------- */
  function readValues() {
    var checked = document.querySelector('input[name="choice"]:checked');
    return {
      vol: Number($("vol").value),
      speed: Number($("speed").value),
      time: Number($("time").value),
      choice: checked ? checked.value : "a"
    };
  }

  function commit(index, result, action, setting) {
    if (result.warn) {
      state.marks[index] = state.marks[index] === "skipped" ? "skipped" : "warn";
      state.issues.push(result.warn);
    }
    addLog(action, setting, result.obs);
    state.step += 1;
  }

  function apply() {
    if (busy || state.observed) return;
    var index = state.step;
    var step = STEPS[index];

    if (step.id === "gel") {
      state.observed = true;
      state.last = "Gel run";
      var lane = drawGel(true);
      addLog("Run agarose gel", "–", describeLane(lane).replace(/^./, function (c) { return c.toUpperCase(); }) + ".");
      showResult(lane);
      render();
      setStatus("Gel run. Compare your lane with the expected lane.", null);
      return;
    }

    var values = readValues();
    busy = true;
    renderCard();
    setStatus("");
    animate(step, values, function () {
      var result = RUN[step.id](values);
      state.last = step.title;
      commit(index, result, step.title, result.setting);
      busy = false;
      render();
      setStatus(result.obs + (result.warn ? " " + result.warn : ""), result.warn ? "warn" : null);
    });
  }

  function skip() {
    if (busy || state.observed) return;
    var index = state.step;
    var step = STEPS[index];
    if (step.noSkip || !SKIP[step.id]) return;
    var result = SKIP[step.id]();
    state.marks[index] = "skipped";
    state.last = "Skipped: " + step.title.toLowerCase();
    commit(index, result, "Skipped: " + step.title, "–");
    render();
    setStatus(result.obs, "warn");
  }

  /* ---------- Result ---------- */
  function yieldWord(conc) {
    if (conc >= 0.7) return "Good";
    if (conc >= 0.35) return "Moderate";
    if (conc >= 0.05) return "Low";
    return "None";
  }

  function showResult(lane) {
    var dna = lane.dna;
    var verdict = $("verdict");
    verdict.className = "verdict";
    var title;
    var text;
    var good = dna >= 0.5 && !state.sheared && !state.salt;
    if (good) {
      verdict.removeAttribute("data-tone");
      title = "Intact genomic DNA isolated";
      text = "Your lane shows one sharp band close to the well, as expected for high-molecular-weight genomic DNA. The faint haze near the bottom is RNA, which this protocol does not remove.";
      if (state.issues.length) text += " Note: " + state.issues.filter(function (x, i, a) { return a.indexOf(x) === i; }).join(" ");
    } else {
      verdict.setAttribute("data-tone", "warn");
      title = dna < 0.05 ? "No DNA recovered" : "The preparation has problems";
      var unique = state.issues.filter(function (s, i, a) { return a.indexOf(s) === i; });
      text = unique.length ? unique.join(" ") : "The yield was low. Follow the recommended volumes, speeds and times.";
    }
    verdict.innerHTML = "<strong></strong><span></span>";
    verdict.querySelector("strong").textContent = title;
    verdict.querySelector("span").textContent = text;

    var conc = state.dissolveVol > 0 ? (dna * 50) / state.dissolveVol : 0;
    $("summary").hidden = false;
    $("sum-yield").textContent = yieldWord(conc);
    $("sum-integrity").textContent = dna < 0.05 ? "–" : state.sheared ? "Sheared (smear)" : "Intact, high molecular weight";
    $("sum-purity").textContent = dna < 0.05 ? "–" : (state.salt ? "Salt and SDS carried over" : "Salt washed out") + "; RNA present";
  }

  function clearResult() {
    var verdict = $("verdict");
    verdict.className = "sim-empty";
    verdict.removeAttribute("data-tone");
    verdict.textContent = "Finish the procedure and run the gel to see your result.";
    $("summary").hidden = true;
    drawGel(false);
    $("gel-desc").textContent = "Agarose gel with two lanes: the expected result and your preparation. Shown as an inverted image, so DNA bands are dark.";
  }

  function reset() {
    if (busy) return;
    state = freshState();
    $("timer").hidden = true;
    $("timer-fill").style.width = "0";
    clearResult();
    clearLog();
    render();
    setStatus("New tube. Start by pipetting the culture.");
  }

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", apply);
  $("skip").addEventListener("click", skip);
  $("reset").addEventListener("click", reset);
  $("vol").addEventListener("input", function (e) { $("vol-out").textContent = e.target.value + " µl"; });
  $("speed").addEventListener("input", function (e) { $("speed-out").textContent = rpmText(e.target.value); });
  $("time").addEventListener("input", function (e) { $("time-out").textContent = e.target.value + " min"; });
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
    reduce = mq.matches;
  });

  state = freshState();
  render();
  setStatus("Start by pipetting the culture into the tube.");
})();
