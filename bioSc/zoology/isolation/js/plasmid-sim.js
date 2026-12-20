/*
 * Plasmid DNA from E. coli by alkaline lysis: step-by-step bench simulation.
 *
 * The tube goes through the thirteen steps of the miniprep. A small,
 * qualitative model follows what fraction of the plasmid survives each
 * step (0 to 1), how much of it is irreversibly denatured, and how much
 * chromosomal DNA contaminates the final sample:
 *   - pelleting: fraction of cells pelleted ~ (rpm / spec rpm)^2 x (t / spec t),
 *     capped at 1;
 *   - GTE resuspends the pellet; Mix II (0.2 M NaOH, 1% SDS) lyses the cells
 *     within ~3 min; more than 10 min in alkali progressively denatures the
 *     supercoiled plasmid for good; vortexing shears chromosomal DNA, which
 *     then stays in the supernatant;
 *   - potassium acetate neutralises: the plasmid renatures, chromosomal DNA,
 *     protein and debris form the white precipitate; too little or none
 *     leaves everything mixed and the plasmid denatured;
 *   - the clearing spin packs the precipitate; a weak spin carries debris
 *     and chromosomal DNA over;
 *   - an equal volume of isopropanol precipitates the plasmid; keeping the
 *     wrong fraction at either decision step loses it.
 * Band strengths show the direction of each effect, not measured yields.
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
    neutral: ["#f1f3ee", 0.9],
    alcohol: ["#eef1ef", 0.9],
    te: ["#eef4f3", 0.9]
  };

  var STEPS = [
    {
      id: "culture", title: "Take the culture", button: "Pipette the culture", noSkip: true,
      text: "Pipette the overnight culture of E. coli DH5α carrying the plasmid into a 1.5 ml microcentrifuge tube.",
      vol: { min: 250, max: 1500, step: 250, value: 1500, label: "Culture volume", hint: "Recommended: 1.5 ml (1500 µl)." },
      pipette: true
    },
    {
      id: "spin1", title: "Centrifuge the cells", button: "Start the centrifuge",
      text: "Spin the tube at room temperature to collect the cells as a pellet. Balance the rotor with a second tube.",
      speed: { value: 8000, hint: "Recommended: 8,000 rpm." },
      time: { min: 1, max: 20, step: 1, value: 5, label: "Spin time", hint: "Recommended: 5 min." },
      spin: true
    },
    {
      id: "discard1", title: "Remove the medium", button: "Pour off", noSkip: true,
      text: "Pour off one part of the tube into the waste beaker.",
      choice: { legend: "What to keep", a: "Pour off the supernatant, keep the cell pellet", b: "Keep the supernatant, discard the pellet" }
    },
    {
      id: "gte", title: "Resuspend in GTE", button: "Add GTE and resuspend",
      text: "Add GTE mix (solution I) and resuspend the pellet completely, then leave at room temperature.",
      vol: { min: 50, max: 400, step: 50, value: 200, label: "GTE volume", hint: "Recommended: 200 µl." },
      time: { min: 1, max: 15, step: 1, value: 5, label: "Incubation at room temperature", hint: "Recommended: 5 min." },
      pipette: true
    },
    {
      id: "mix2", title: "Lyse with Mix II", button: "Add Mix II",
      text: "Add freshly prepared Mix II (0.2 M NaOH, 1% SDS), mix and keep the tube on ice.",
      vol: { min: 100, max: 600, step: 50, value: 400, label: "Mix II volume", hint: "Recommended: 400 µl." },
      time: { min: 1, max: 20, step: 1, value: 5, label: "Time on ice", hint: "Recommended: 5 min. Try 20 min to see what too much alkali does." },
      choice: { legend: "How to mix", a: "Invert gently 4 to 6 times", b: "Vortex at full speed" },
      pipette: true
    },
    {
      id: "koac", title: "Neutralise with potassium acetate", button: "Add potassium acetate",
      text: "Add 3 M potassium acetate, pH 4.8 (solution III), and mix by inversion.",
      vol: { min: 50, max: 400, step: 50, value: 200, label: "Potassium acetate volume", hint: "Recommended: 200 µl." },
      pipette: true
    },
    {
      id: "spin2", title: "Clear the lysate", button: "Start the centrifuge",
      text: "Spin to pack the white precipitate at the bottom of the tube.",
      speed: { value: 10000, hint: "Recommended: 10,000 rpm." },
      time: { min: 1, max: 20, step: 1, value: 10, label: "Spin time", hint: "Recommended: 10 min." },
      spin: true
    },
    {
      id: "transfer", title: "Keep the supernatant", button: "Transfer", noSkip: true,
      text: "One part of the tube holds the plasmid. Keep that part in a fresh tube.",
      choice: { legend: "What to keep", a: "Transfer the clear supernatant to a fresh tube", b: "Keep the white pellet, discard the supernatant" }
    },
    {
      id: "iso", title: "Add isopropanol", button: "Add isopropanol",
      text: "Add an equal volume of isopropanol to the supernatant, mix and leave at room temperature.",
      vol: { min: 200, max: 1000, step: 50, value: 700, label: "Isopropanol volume", hint: "Recommended: equal to the supernatant, about 700 µl." },
      time: { min: 1, max: 15, step: 1, value: 5, label: "Time at room temperature", hint: "Recommended: 5 min." },
      pipette: true
    },
    {
      id: "spin3", title: "Centrifuge the plasmid", button: "Start the centrifuge",
      text: "Spin to collect the precipitated plasmid DNA.",
      speed: { value: 10000, hint: "Recommended: 10,000 rpm." },
      time: { min: 1, max: 30, step: 1, value: 20, label: "Spin time", hint: "Recommended: 20 min." },
      spin: true
    },
    {
      id: "decant", title: "Decant and dry", button: "Decant", noSkip: true,
      text: "Pour off one part of the tube, then let the tube air-dry.",
      choice: { legend: "What to keep", a: "Decant the isopropanol, keep the pellet", b: "Keep the liquid, discard the pellet" }
    },
    {
      id: "dissolve", title: "Dissolve in water", button: "Dissolve the DNA",
      text: "Dissolve the dried pellet in sterile distilled water.",
      vol: { min: 20, max: 200, step: 10, value: 50, label: "Water volume", hint: "Recommended: 50 µl. More water gives a more dilute sample." },
      pipette: true
    },
    {
      id: "gel", title: "Run the gel", button: "Run the gel and observe", noSkip: true,
      text: "Load an aliquot next to the expected result, run the agarose gel and view it under UV light."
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
      denat: 0,
      gContam: 0,
      neutral: 0,
      noKoac: false,
      clear: 0,
      keptSup: 0,
      pelletKept: false,
      overflowKeep: 1,
      precip: 0,
      pel3: 0,
      kept3: 0,
      dissolveVol: 0,
      dissolved: false,
      observed: false,
      marks: {},
      issues: [],
      log: [],
      last: "None",
      tube: { vol: 0, color: COLORS.culture, layer: 0, pellet: 0, pelletKind: "cells", threads: 0, flecks: 0, flocs: 0 }
    };
  }

  function clamp(x) {
    return Math.max(0, Math.min(1, x));
  }

  function rpmText(n) {
    return Number(n).toLocaleString("en-GB") + " rpm";
  }

  /* ---------- Model: one function per step ---------- */
  function lysed() {
    return state.cells * state.resusp * state.lysis * state.overflowKeep;
  }

  function recovered() {
    return state.keptSup * state.precip * state.pel3 * state.kept3;
  }

  function plasmidFinal() {
    return lysed() * (state.noKoac ? 0.5 : 1) * recovered();
  }

  function genomicFinal() {
    if (state.pelletKept) return lysed() * state.precip * state.pel3 * state.kept3;
    return lysed() * clamp(state.gContam) * recovered();
  }

  function spin(v, spec, minutes) {
    return clamp(Math.pow(v.speed / spec, 2) * (v.time / minutes));
  }

  var RUN = {
    culture: function (v) {
      state.cellsIn = v.vol / 1500;
      state.tube.vol = v.vol;
      state.tube.color = COLORS.culture;
      var obs = "Turbid, cream-coloured culture in the tube.";
      if (v.vol < 1500) obs += " Less culture means fewer cells and less plasmid at the end.";
      return { obs: obs, setting: v.vol + " µl" };
    },
    spin1: function (v) {
      var p = spin(v, 8000, 5);
      state.pelleted = p;
      var t = state.tube;
      t.pelletKind = "cells";
      var setting = rpmText(v.speed) + ", " + v.time + " min";
      if (p >= 0.9) {
        t.color = COLORS.medium;
        t.pellet = 1;
        return { obs: "Firm, off-white cell pellet at the tip; clear, yellowish supernatant.", setting: setting };
      }
      t.color = p >= 0.5 ? COLORS.cloudy : COLORS.culture;
      t.pellet = p;
      return {
        obs: p >= 0.5 ? "Loose pellet and a cloudy supernatant: many cells are still suspended." : "Hardly any pellet: most cells are still suspended in the medium.",
        setting: setting,
        warn: "The first spin was too gentle or too short, so cells were poured away with the medium."
      };
    },
    discard1: function (v) {
      var t = state.tube;
      t.vol = 0;
      if (v.choice === "a") {
        state.cells = state.cellsIn * state.pelleted;
        if (state.pelleted === 0) {
          t.pellet = 0;
          return { obs: "Medium poured off with all the cells still in it: the tube is empty.", setting: "Kept pellet", warn: "Without a spin there was no pellet, so all the cells went into the waste." };
        }
        return { obs: state.pelleted >= 0.9 ? "Medium poured off; the cell pellet stays in the tip." : "Medium poured off, but the cloudy supernatant carried cells away.", setting: "Kept pellet" };
      }
      state.cells = state.cellsIn * (1 - state.pelleted) * 0.03;
      t.pellet = 0;
      return { obs: "The pellet, which holds the cells, went into the waste. Spent medium has almost no cells.", setting: "Kept supernatant", warn: "The cell pellet was discarded instead of the medium, so there were no cells to lyse." };
    },
    gte: function (v) {
      var t = state.tube;
      t.vol = v.vol;
      var setting = v.vol + " µl, " + v.time + " min";
      if (state.cells < 0.03) {
        state.resusp = 1;
        t.color = COLORS.te;
        t.pellet = 0;
        return { obs: "Nothing to resuspend: the tube holds almost no cells.", setting: setting };
      }
      t.color = COLORS.suspension;
      if (v.vol < 100) {
        state.resusp = 0.7;
        t.pellet = 0.4;
        return { obs: "Too little GTE: clumps of cells remain.", setting: setting, warn: "Too little GTE left clumps of cells that Mix II could not reach." };
      }
      state.resusp = 1;
      t.pellet = 0;
      return { obs: "Pellet resuspended into an even, milky suspension.", setting: setting };
    },
    mix2: function (v) {
      var t = state.tube;
      var vortex = v.choice === "b";
      state.lysis = clamp(v.time / 3) * clamp(v.vol / 400);
      state.denat = v.time > 10 ? 0.9 * clamp((v.time - 10) / 10) : 0;
      if (vortex) state.gContam = Math.max(state.gContam, 0.8);
      var over = addVolume(v.vol);
      var setting = v.vol + " µl, " + v.time + " min on ice, " + (vortex ? "vortexed" : "inverted");
      if (state.cells < 0.03) {
        t.color = COLORS.lysate;
        return { obs: "The liquid stays clear, but there are no cells to lyse.", setting: setting };
      }
      t.pellet = state.resusp < 1 ? 0.25 : 0;
      t.color = state.lysis >= 0.9 ? COLORS.lysate : COLORS.partLysate;
      var obs = state.lysis >= 0.9 ? "The suspension turned clear and viscous as the cells lysed in the alkali." : "Only partly cleared: lysis is incomplete.";
      var warns = [];
      if (state.lysis < 0.9) warns.push("Lysis was incomplete (too little Mix II or too short a time).");
      if (vortex) {
        obs += " Vortexing made it thin and frothy.";
        warns.push("Vortexing after Mix II sheared the chromosomal DNA, so fragments stay in the supernatant with the plasmid.");
      }
      if (state.denat > 0) warns.push("Too long in alkali: part of the supercoiled plasmid was irreversibly denatured.");
      if (over) warns.push("The tube overflowed and lysate was lost.");
      return { obs: obs, setting: setting, warn: warns.length ? warns.join(" ") : null };
    },
    koac: function (v) {
      var t = state.tube;
      state.neutral = clamp(v.vol / 200);
      var over = addVolume(v.vol);
      var setting = v.vol + " µl, inverted";
      var material = lysed() > 0.03;
      t.color = COLORS.neutral;
      t.flocs = material ? clamp(0.4 + state.neutral) : 0;
      if (!material) return { obs: "Hardly any precipitate: there was little lysate to neutralise.", setting: setting };
      var warns = [];
      if (state.neutral < 0.9) {
        state.gContam = clamp(state.gContam + (1 - state.neutral) * 0.6);
        state.denat = clamp(state.denat + (1 - state.neutral) * 0.5);
        warns.push("Too little potassium acetate: the lysate was not fully neutralised, so less chromosomal DNA precipitated and some plasmid stayed denatured.");
      }
      if (over) warns.push("The tube overflowed and lysate was lost.");
      return { obs: "A thick, white, curd-like precipitate forms as the lysate is neutralised.", setting: setting, warn: warns.length ? warns.join(" ") : null };
    },
    spin2: function (v) {
      var t = state.tube;
      state.clear = spin(v, 10000, 10);
      var setting = rpmText(v.speed) + ", " + v.time + " min";
      if (state.noKoac) {
        t.pellet = 0;
        return { obs: "No precipitate to pack: the lysate stays viscous and nothing separates.", setting: setting };
      }
      t.flocs = state.clear >= 0.9 ? 0 : t.flocs * 0.5;
      t.pelletKind = "debris";
      t.pellet = lysed() > 0.03 ? 1 : 0;
      if (state.clear >= 0.9) return { obs: "The white precipitate packs into a firm pellet; the supernatant is clear.", setting: setting };
      state.gContam = clamp(state.gContam + (1 - state.clear) * 0.6);
      return { obs: "Loose precipitate: white flecks remain in the supernatant.", setting: setting, warn: "The clearing spin was too gentle or too short, so debris and chromosomal DNA were carried over." };
    },
    transfer: function (v) {
      var t = state.tube;
      if (v.choice === "a") {
        state.keptSup = 1;
        t.vol = Math.round(t.vol * 0.875);
        t.pellet = 0;
        t.flocs = state.clear >= 0.9 ? 0 : t.flocs;
        t.color = COLORS.neutral;
        return { obs: "Clear supernatant moved to a fresh tube; the white pellet stays behind.", setting: "Kept supernatant" };
      }
      state.keptSup = 0;
      state.pelletKept = true;
      t.vol = 0;
      t.flocs = 0;
      return { obs: "Supernatant poured away; only the white pellet of debris and chromosomal DNA is left.", setting: "Kept pellet", warn: "The supernatant, which held the plasmid, was discarded and the white precipitate kept instead." };
    },
    iso: function (v) {
      var t = state.tube;
      var sup = t.vol;
      var ratio = sup > 0 ? v.vol / sup : 1;
      state.precip = clamp(ratio / 0.9) * (v.time >= 3 ? 1 : 0.85);
      var over = addVolume(v.vol);
      t.color = COLORS.alcohol;
      var setting = v.vol + " µl, " + v.time + " min";
      if (state.pelletKept) return { obs: "Isopropanol over the white pellet: the plasmid is no longer in the tube.", setting: setting };
      var warns = [];
      if (ratio < 0.7) warns.push("Too little isopropanol for the volume of supernatant, so the plasmid did not fully precipitate.");
      if (over) warns.push("The tube overflowed and some supernatant was lost.");
      return { obs: "Isopropanol mixed into the supernatant; the solution turns faintly cloudy.", setting: setting, warn: warns.length ? warns.join(" ") : null };
    },
    spin3: function (v) {
      var t = state.tube;
      state.pel3 = spin(v, 10000, 20);
      t.flocs = 0;
      var setting = rpmText(v.speed) + ", " + v.time + " min";
      if (state.pelletKept) {
        t.pelletKind = "debris";
        t.pellet = 1;
        return { obs: "The white debris pellet stays at the bottom.", setting: setting };
      }
      var amount = lysed() * state.keptSup * state.precip;
      t.pelletKind = "dna";
      t.pellet = amount > 0.03 ? clamp(0.3 + amount) * state.pel3 : 0;
      if (amount <= 0.03) return { obs: "No visible pellet: there was little or no DNA to collect.", setting: setting };
      if (state.pel3 >= 0.9) return { obs: "A small, glassy pellet of plasmid DNA sits at the tip.", setting: setting };
      return { obs: "Faint, loose pellet: much of the DNA is still in the alcohol.", setting: setting, warn: "The final spin was too gentle or too short, so plasmid was poured off with the isopropanol." };
    },
    decant: function (v) {
      var t = state.tube;
      t.vol = 0;
      if (v.choice === "a") {
        state.kept3 = 1;
        return { obs: t.pellet > 0 ? "Isopropanol decanted; the pellet air-dries in the open tube." : "Isopropanol decanted; nothing visible is left.", setting: "Kept pellet" };
      }
      state.kept3 = 0;
      t.pellet = 0;
      return { obs: "The pellet went into the waste with the tube contents.", setting: "Kept liquid", warn: "The plasmid pellet was discarded instead of the isopropanol." };
    },
    dissolve: function (v) {
      var t = state.tube;
      state.dissolveVol = v.vol;
      state.dissolved = true;
      t.vol = v.vol;
      t.color = COLORS.te;
      var had = t.pellet > 0;
      t.pellet = 0;
      return { obs: had ? "Pellet dissolved in water: a clear DNA solution." : "Water added, but there was no visible pellet to dissolve.", setting: v.vol + " µl water" };
    }
  };

  var SKIP = {
    spin1: function () {
      state.pelleted = 0;
      return { obs: "Not centrifuged: the cells are still suspended in the medium.", warn: "The cells were never pelleted." };
    },
    gte: function () {
      state.resusp = 0.6;
      return { obs: "No GTE: the pellet is not resuspended, so Mix II will lyse it unevenly.", warn: "The pellet was not resuspended in GTE, so lysis was uneven." };
    },
    mix2: function () {
      state.lysis = 0;
      return { obs: "No Mix II: the cells stay intact and the suspension stays milky.", warn: "Mix II was skipped, so the cells never lysed and no plasmid was released." };
    },
    koac: function () {
      state.neutral = 0;
      state.noKoac = true;
      state.gContam = 1;
      state.denat = 1;
      return { obs: "No neutralisation: no white precipitate forms, so chromosomal DNA, proteins and plasmid stay mixed in the alkaline lysate.", warn: "Without potassium acetate nothing separated: chromosomal DNA stayed with the plasmid, and the plasmid stayed denatured." };
    },
    spin2: function () {
      state.clear = 0;
      if (!state.noKoac) state.gContam = clamp(state.gContam + 0.6);
      return { obs: "Not centrifuged: the white precipitate is still floating in the lysate.", warn: "Without the clearing spin, debris and chromosomal DNA were carried into the next tube." };
    },
    iso: function () {
      state.precip = 0;
      return { obs: "No isopropanol: the plasmid stays dissolved and cannot be pelleted.", warn: "Without isopropanol the plasmid never precipitated." };
    },
    spin3: function () {
      state.pel3 = 0.15;
      return { obs: "Not centrifuged: the DNA is not collected.", warn: "Without the final spin the plasmid was poured off with the isopropanol." };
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

  var PELLET_FILL = { cells: "#efe5cc", debris: "#fbfbf8", dna: "#f6f7f2" };

  function paintTube() {
    var t = state.tube;
    var top = t.vol > 0 ? levelY(t.vol) : 238;
    var liquid = $("liquid");
    liquid.setAttribute("y", top.toFixed(1));
    liquid.setAttribute("height", (238 - top).toFixed(1));
    liquid.style.fill = t.color[0];
    liquid.style.fillOpacity = t.color[1];

    var layer = $("layer");
    layer.setAttribute("y", top.toFixed(1));
    layer.setAttribute("height", "0");
    layer.style.fillOpacity = "0";

    var pellet = $("pellet");
    pellet.style.opacity = t.pellet > 0 ? (0.35 + 0.65 * clamp(t.pellet)).toFixed(2) : "0";
    pellet.style.fill = PELLET_FILL[t.pelletKind];
    pellet.setAttribute("transform", t.pelletKind === "debris" && t.pellet > 0 ? "translate(80 238) scale(1.9) translate(-80 -238)" : "");

    var y = Math.min(200, top + 12);
    ["threads", "flecks", "flocs"].forEach(function (id) {
      $(id).setAttribute("transform", "translate(0 " + y.toFixed(1) + ")");
    });
    $("threads").style.opacity = "0";
    $("flecks").style.opacity = "0";
    $("flocs").style.opacity = t.flocs > 0 && t.vol > 0 ? clamp(t.flocs).toFixed(2) : "0";
  }

  function tubeCaption() {
    var t = state.tube;
    if (state.observed) return "Plasmid sample loaded on the gel";
    if (t.vol === 0 && t.pellet > 0) return t.pelletKind === "dna" ? "Plasmid pellet at the tip" : t.pelletKind === "debris" ? "White debris pellet" : "Cell pellet at the tip";
    if (t.vol === 0) return "Empty 1.5 ml tube";
    return t.vol + " µl in the tube";
  }

  /* ---------- Gel ---------- */
  var BANDS = { gdna: 52, oc: 76, lin: 92, sc: 124, dsc: 140 };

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

  function band(group, cx, y, op) {
    if (op > 0.02) rect(group, cx - 16, y, 32, 5, { class: "gel__band", rx: 1.5, opacity: op.toFixed(2) });
  }

  function drawLane(group, cx, lane) {
    group.innerHTML = "";
    if (lane.well > 0.02) rect(group, cx - 18, 40, 36, 7, { class: "gel__band", rx: 1, opacity: lane.well.toFixed(2) });
    if (lane.g > 0.02) {
      band(group, cx, BANDS.gdna, lane.g);
      rect(group, cx - 15, BANDS.gdna + 4, 30, 140, { fill: "url(#smear-grad)", opacity: (lane.g * 0.7).toFixed(2) });
    }
    band(group, cx, BANDS.oc, lane.oc);
    band(group, cx, BANDS.lin, lane.lin);
    band(group, cx, BANDS.sc, lane.sc);
    band(group, cx, BANDS.dsc, lane.dsc);
    if (lane.rna > 0.02) rect(group, cx - 16, 200, 32, 30, { fill: "url(#haze-grad)", opacity: lane.rna.toFixed(2) });
  }

  function laneForPrep() {
    var f = state.dissolveVol > 0 ? 50 / state.dissolveVol : 0;
    var p = state.dissolved ? plasmidFinal() : 0;
    var g = state.dissolved ? genomicFinal() : 0;
    var amt = clamp(p * f);
    var rnaSource = state.pelletKept ? 0.05 : lysed() * recovered();
    return {
      plasmid: p,
      conc: p * f,
      oc: 0.45 * amt * (state.noKoac ? 0.3 : 1),
      lin: 0.28 * amt * (state.noKoac ? 0.3 : 1),
      sc: 0.9 * amt * (1 - state.denat),
      dsc: 0.9 * amt * state.denat,
      g: state.pelletKept ? 0 : 0.8 * clamp(g * f),
      well: state.pelletKept ? 0.75 * clamp(g * f) : 0,
      rna: state.dissolved ? 0.7 * clamp(rnaSource * f) : 0
    };
  }

  function drawGel(show) {
    var exp = $("lane-expected");
    var yours = $("lane-yours");
    if (!show) {
      exp.innerHTML = "";
      yours.innerHTML = "";
      $("gel-cap").textContent = "Gel not run yet";
      return null;
    }
    drawLane(exp, 65, { oc: 0.45, lin: 0.28, sc: 0.9, dsc: 0, g: 0, well: 0, rna: 0.7 });
    var lane = laneForPrep();
    drawLane(yours, 135, lane);
    tag(exp, BANDS.oc + 4, "OC");
    tag(exp, BANDS.lin + 4, "Lin");
    tag(exp, BANDS.sc + 4, "SC");
    tag(exp, 219, "RNA");
    if (lane.g > 0.02) tag(exp, BANDS.gdna + 4, "gDNA");
    if (lane.dsc > 0.02) tag(exp, BANDS.dsc + 8, "dSC");
    $("gel-cap").textContent = "Agarose gel, inverted image";
    $("gel-desc").textContent = "Agarose gel. Expected lane: open-circular and linear bands above a strong supercoiled band, and a faint RNA haze near the bottom. Your lane: " + describeLane(lane) + ".";
    return lane;
  }

  function describeLane(lane) {
    var parts = [];
    if (lane.well > 0.02) parts.push("material stuck in the well");
    if (lane.g > 0.02) parts.push("chromosomal DNA near the well with a smear");
    if (lane.sc > 0.02) parts.push(lane.sc > 0.5 ? "a strong supercoiled band" : "a faint supercoiled band");
    if (lane.oc > 0.02 || lane.lin > 0.02) parts.push("weaker open-circular and linear bands");
    if (lane.dsc > 0.02) parts.push(lane.sc > 0.02 ? "a denatured supercoiled band running ahead of it" : "a fast denatured supercoiled band");
    if (lane.rna > 0.02) parts.push("an RNA haze near the bottom");
    if (!parts.length) return "no DNA";
    return parts.join(", ");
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
    var verdict = $("verdict");
    verdict.className = "verdict";
    var title;
    var text;
    var good = lane.plasmid >= 0.5 && state.denat < 0.15 && lane.g <= 0.15 && !state.pelletKept;
    if (good) {
      verdict.removeAttribute("data-tone");
      title = "Clean plasmid preparation";
      text = "Your lane shows a strong supercoiled band with fainter linear and open-circular bands above it, as expected. The haze near the bottom is RNA, which this protocol does not remove.";
      if (state.issues.length) text += " Note: " + state.issues.filter(function (x, i, a) { return a.indexOf(x) === i; }).join(" ");
    } else {
      verdict.setAttribute("data-tone", "warn");
      title = lane.conc < 0.05 ? "No plasmid recovered" : "The preparation has problems";
      var unique = state.issues.filter(function (s, i, a) { return a.indexOf(s) === i; });
      text = unique.length ? unique.join(" ") : "The yield was low. Follow the recommended volumes, speeds and times.";
    }
    verdict.innerHTML = "<strong></strong><span></span>";
    verdict.querySelector("strong").textContent = title;
    verdict.querySelector("span").textContent = text;

    $("summary").hidden = false;
    $("sum-yield").textContent = yieldWord(lane.conc);
    var forms = "–";
    if (lane.conc >= 0.05) {
      forms = state.denat >= 0.95 ? "Denatured supercoiled only" : "Supercoiled, linear, open circular";
      if (state.denat >= 0.15 && state.denat < 0.95) forms += "; denatured supercoiled";
    }
    $("sum-integrity").textContent = forms;
    var g = lane.g > 0.15 || lane.well > 0.15;
    $("sum-purity").textContent = lane.conc < 0.05 && !g ? "–" : (g ? "Chromosomal DNA contamination" : "No chromosomal DNA") + (lane.rna > 0.02 ? "; RNA present" : "");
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
