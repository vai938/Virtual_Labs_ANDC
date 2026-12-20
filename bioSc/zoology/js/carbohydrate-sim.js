/*
 * Qualitative tests for carbohydrates: Molisch's, Benedict's, Barfoed's
 * and Seliwanoff's tests on a test-tube bench.
 *
 * The model is qualitative. For each sugar it encodes the standard
 * behaviour of the four tests and the way two of them depend on time:
 *   - Molisch: every carbohydrate gives a violet ring, provided the acid
 *     is layered under the solution and the tube is not shaken;
 *   - Benedict: reducing sugars throw a cuprous oxide precipitate whose
 *     colour deepens from green to brick red with boiling time; sucrose
 *     and starch stay blue;
 *   - Barfoed: monosaccharides reduce the weakly acidic reagent in 2 to 3
 *     min; disaccharides only on prolonged boiling, after the acid has
 *     hydrolysed some of them, which is why the tube is read early;
 *   - Seliwanoff: a ketose gives cherry red in about a minute; aldoses
 *     react slowly; sucrose turns red once it has been hydrolysed.
 * No absorbance or rate constant is claimed: the outcomes are the ones a
 * student would record by eye.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var SUGARS = {
    glucose: { name: "Glucose", klass: "Monosaccharide (aldose)", reducing: true, mono: true, ketose: false },
    fructose: { name: "Fructose", klass: "Monosaccharide (ketose)", reducing: true, mono: true, ketose: true },
    maltose: { name: "Maltose", klass: "Reducing disaccharide", reducing: true, mono: false, ketose: false, hydrolysable: true },
    lactose: { name: "Lactose", klass: "Reducing disaccharide", reducing: true, mono: false, ketose: false, hydrolysable: true },
    sucrose: { name: "Sucrose", klass: "Non-reducing disaccharide", reducing: false, mono: false, ketose: false, hydrolysable: true, givesFructose: true },
    starch: { name: "Starch", klass: "Polysaccharide", reducing: false, mono: false, ketose: false }
  };

  // Fixed assignment, so an unknown is the same sugar on every visit.
  var UNKNOWNS = { unknownA: "maltose", unknownB: "fructose", unknownC: "sucrose" };

  var SAMPLE_LABEL = {
    unknownA: "Unknown A", unknownB: "Unknown B", unknownC: "Unknown C"
  };

  var COL = {
    clear: "#eef3f5",
    acid: "#f6efd9",
    violet: "#6b3fa0",
    char: "#6b4b2a",
    benedict: "#2f6bb5",
    green: "#4e8a3c",
    yellow: "#c9a227",
    brick: "#a8431f",
    barfoed: "#3f82c0",
    seliw: "#f2efe9",
    pink: "#d98aa0",
    cherry: "#b32b3f"
  };

  function vol(value, min, max, step, unit, lo, hi, label, hint) {
    return { value: value, min: min, max: max, step: step, unit: unit, lo: lo, hi: hi, label: label, hint: hint };
  }

  var TESTS = {
    molisch: {
      name: "Molisch’s",
      steps: [
        {
          id: "sugar", title: "Add the sugar solution", button: "Add the sample",
          text: "Take the carbohydrate solution in a clean, dry test tube.",
          reagent: "Sample solution",
          vol: vol(3, 0, 6, 0.5, "mL", 2.5, 3.5, "Sample solution", "Recommended: 3 mL.")
        },
        {
          id: "reagent", title: "Add Molisch reagent", button: "Add Molisch reagent",
          text: "Add α-naphthol solution and mix the tube.",
          reagent: "Molisch reagent",
          vol: vol(2, 0, 8, 1, "drops", 2, 4, "Molisch reagent", "Recommended: 2 drops.")
        },
        {
          id: "acid", title: "Layer the concentrated sulphuric acid", button: "Add the acid",
          text: "Incline the tube and run concentrated H₂SO₄ down the side, so that it settles as a layer under the solution.",
          reagent: "Concentrated H₂SO₄",
          vol: vol(2, 0, 5, 0.5, "mL", 1.5, 3, "Concentrated H₂SO₄", "Recommended: 2 mL, down the side."),
          choice: "acid"
        },
        { id: "read", title: "Read the junction", button: "Read the tube", text: "Look at the junction of the two layers without shaking the tube." }
      ]
    },
    benedict: {
      name: "Benedict’s",
      steps: [
        {
          id: "sugar", title: "Add the sugar solution", button: "Add the sample",
          text: "Take the carbohydrate solution in a test tube.",
          reagent: "Sample solution",
          vol: vol(2, 0, 6, 0.5, "mL", 1.5, 2.5, "Sample solution", "Recommended: 2 mL.")
        },
        {
          id: "reagent", title: "Add Benedict’s reagent", button: "Add Benedict’s reagent",
          text: "Add Benedict’s reagent and mix. The tube is clear blue at this point.",
          reagent: "Benedict’s reagent",
          vol: vol(2, 0, 6, 0.5, "mL", 1.5, 2.5, "Benedict’s reagent", "Recommended: 2 mL.")
        },
        {
          id: "heat", title: "Boil in the water bath", button: "Boil the tube",
          text: "Stand the tube in the boiling water bath.",
          reagent: "–",
          time: { value: 2.5, min: 0, max: 10, step: 0.5, hint: "Recommended: 2 to 3 min." }
        },
        { id: "read", title: "Cool and read the tube", button: "Read the tube", text: "Take the tube out, let it cool and note the colour of the solution and of any precipitate." }
      ]
    },
    barfoed: {
      name: "Barfoed’s",
      steps: [
        {
          id: "reagent", title: "Add Barfoed’s reagent", button: "Add Barfoed’s reagent",
          text: "Take Barfoed’s reagent, a weakly acidic copper reagent, in a test tube.",
          reagent: "Barfoed’s reagent",
          vol: vol(2, 0, 6, 0.5, "mL", 1.5, 2.5, "Barfoed’s reagent", "Recommended: 2 mL.")
        },
        {
          id: "sugar", title: "Add the sugar solution", button: "Add the sample",
          text: "Add the carbohydrate solution and mix.",
          reagent: "Sample solution",
          vol: vol(2, 0, 6, 0.5, "mL", 1.5, 2.5, "Sample solution", "Recommended: 2 mL.")
        },
        {
          id: "heat", title: "Boil, and watch the clock", button: "Boil the tube",
          text: "Boil the tube in the water bath. This test is read at 2 to 3 min: boil much longer and a disaccharide is hydrolysed and reduces the copper too.",
          reagent: "–",
          time: { value: 2.5, min: 0, max: 15, step: 0.5, hint: "Read at 2 to 3 min. Try 12 min on a disaccharide." }
        },
        { id: "read", title: "Read the tube", button: "Read the tube", text: "Look for a brick-red precipitate settling at the bottom, and note how long it took." }
      ]
    },
    seliwanoff: {
      name: "Seliwanoff’s",
      steps: [
        {
          id: "reagent", title: "Add Seliwanoff’s reagent", button: "Add Seliwanoff’s reagent",
          text: "Take Seliwanoff’s reagent, resorcinol in dilute hydrochloric acid, in a test tube.",
          reagent: "Seliwanoff’s reagent",
          vol: vol(2, 0, 6, 0.5, "mL", 1.5, 2.5, "Seliwanoff’s reagent", "Recommended: 2 mL.")
        },
        {
          id: "sugar", title: "Add the sugar solution", button: "Add the sample",
          text: "Add a few drops of the carbohydrate solution and mix.",
          reagent: "Sample solution",
          vol: vol(9, 0, 20, 1, "drops", 8, 10, "Sample solution", "Recommended: 8 to 10 drops.")
        },
        {
          id: "heat", title: "Boil, and watch the clock", button: "Boil the tube",
          text: "Boil the tube. A ketose gives its colour within about a minute; keep boiling and sucrose is hydrolysed and turns red as well.",
          reagent: "–",
          time: { value: 1, min: 0, max: 6, step: 0.25, hint: "Recommended: 45 s to 1 min. Try 3 min on sucrose." }
        },
        { id: "read", title: "Read the tube", button: "Read the tube", text: "Note the colour of the solution." }
      ]
    }
  };

  var state;
  var busy = false;
  var reduce = V.prefersReducedMotion();
  var matrix = [];

  function sugarKeyOf(sample) {
    return UNKNOWNS[sample] || sample;
  }

  function sampleLabel(sample) {
    return SAMPLE_LABEL[sample] || SUGARS[sample].name;
  }

  function freshState(sample, test) {
    return {
      sample: sample,
      test: test,
      step: 0,
      vols: {},
      time: null,
      acid: "side",
      skipped: {},
      log: [],
      read: false,
      outcome: null
    };
  }

  /* ---------- Outcomes ---------- */
  // Returns { key, look, observation, inference, fills, ppt, ring, tone, valid }
  function outcome(sugarKey, st) {
    var s = SUGARS[sugarKey];
    var test = st.test;
    var t = st.time === null ? 0 : st.time;
    var shortVol = function (id) {
      var step = findStep(test, id);
      if (!step || !step.vol) return false;
      var v = st.vols[id];
      return v !== undefined && v < step.vol.lo;
    };
    var missing = function (id) {
      var v = st.vols[id];
      return st.skipped[id] === true || v === 0 || v === undefined;
    };

    if (test === "molisch") {
      if (missing("sugar")) {
        return res("none", "Two clear layers, no ring.", "No sample was added, so the test says nothing about any carbohydrate.", { upper: COL.clear, lower: COL.acid }, null, null, "error", false);
      }
      if (missing("reagent")) {
        return res("none", "Two clear layers, no ring.", "α-Naphthol was not added, so no violet ring can form even though a carbohydrate is present: a false negative.", { upper: COL.clear, lower: COL.acid }, null, null, "warn", false);
      }
      if (missing("acid")) {
        return res("none", "One colourless solution, no layers.", "Without concentrated acid the sugar is not dehydrated to a furfural derivative, so there is nothing to condense with α-naphthol.", { upper: COL.clear }, null, null, "warn", false);
      }
      if (st.acid === "shake") {
        return res("spoilt", "The layers mix, the tube warms and the contents char brown.", "Shaking destroys the junction: the ring cannot be seen. Run the acid down the side of an inclined tube.", { upper: COL.char, lower: COL.char }, null, null, "error", false);
      }
      var faint = shortVol("sugar") || shortVol("reagent");
      return res("ring", (faint ? "A faint violet" : "A sharp violet") + " ring at the junction of the two layers.",
        "A carbohydrate is present. Molisch’s test is general: it does not say which sugar." + (faint ? " Too little sample or reagent makes the ring hard to read." : ""),
        { upper: COL.clear, lower: COL.acid }, null, COL.violet, faint ? "warn" : "ok", true);
    }

    if (test === "benedict") {
      if (missing("sugar") || missing("reagent")) {
        return res("none", "Clear blue solution.", "A reagent is missing, so the tube cannot be read.", { upper: COL.benedict }, null, null, "error", false);
      }
      if (t === 0) {
        return res("none", "Clear blue solution.", "The tube was not heated: Benedict’s test needs boiling, so this is a false negative.", { upper: COL.benedict }, null, null, "warn", false);
      }
      if (!s.reducing) {
        return res("blue", "The solution stays clear blue, with no precipitate.", s.name === "Starch"
          ? "No reducing sugar: starch has no free aldehyde or ketone group."
          : "No reducing sugar: sucrose has no free aldehyde or ketone group.",
          { upper: COL.benedict }, null, null, "ok", true);
      }
      if (t < 1) {
        return res("partial", "The blue turns greenish, with a trace of precipitate.", "A reducing sugar, but the tube was boiled for less than a minute; boil for 2 to 3 min before reading.", { upper: COL.green }, COL.green, null, "warn", true);
      }
      if (t < 2) {
        return res("red", "A yellow precipitate in a yellow-green solution.", "A reducing sugar: cuprous oxide has been formed. Colour deepens with longer boiling.", { upper: COL.yellow }, COL.yellow, null, "ok", true);
      }
      return res("red", "A brick-red precipitate settles under an orange-red solution.", "A reducing sugar: glucose, fructose, maltose or lactose, but not sucrose or starch.", { upper: COL.brick }, COL.brick, null, "ok", true);
    }

    if (test === "barfoed") {
      if (missing("sugar") || missing("reagent")) {
        return res("none", "Clear blue solution.", "A reagent is missing, so the tube cannot be read.", { upper: COL.barfoed }, null, null, "error", false);
      }
      if (t === 0) {
        return res("none", "Clear blue solution.", "The tube was not heated, so no copper could be reduced.", { upper: COL.barfoed }, null, null, "warn", false);
      }
      if (s.mono) {
        if (t < 1) {
          return res("slow", "Still clear blue.", "Too early to read: a monosaccharide needs 2 to 3 min to throw its precipitate.", { upper: COL.barfoed }, null, null, "warn", true);
        }
        if (t < 2) {
          return res("slow", "A faint cloudiness, no settled precipitate yet.", "Almost there: read a Barfoed tube at 2 to 3 min.", { upper: COL.barfoed }, null, null, "warn", true);
        }
        return res("fast", "A brick-red precipitate at the bottom within 2 to 3 min.", "A reducing monosaccharide: it reduces the weakly acidic reagent quickly.", { upper: COL.barfoed }, COL.brick, null, "ok", true);
      }
      if (s.reducing && t >= 10) {
        return res("late", "A small brick-red precipitate, formed only after prolonged boiling.", "A reducing disaccharide. The precipitate appeared late and is slight: the hot acid has hydrolysed part of the sugar. A tube read this late cannot tell a disaccharide from a monosaccharide.", { upper: COL.barfoed }, COL.brick, null, "warn", true);
      }
      if (s.reducing) {
        return res("none-ppt", "Clear blue, no precipitate at " + V.fmt(t, 2) + " min.", "Not a monosaccharide. A reducing disaccharide gives a precipitate only on prolonged boiling.", { upper: COL.barfoed }, null, null, "ok", true);
      }
      return res("none-ppt", "Clear blue, no precipitate.", s.name === "Starch"
        ? "Starch does not reduce the reagent."
        : "Sucrose does not reduce the reagent: it has no free reducing group.",
        { upper: COL.barfoed }, null, null, "ok", true);
    }

    // Seliwanoff
    if (missing("sugar") || missing("reagent")) {
      return res("none", "Colourless solution.", "A reagent is missing, so the tube cannot be read.", { upper: COL.seliw }, null, null, "error", false);
    }
    if (t === 0) {
      return res("none", "Colourless solution.", "The tube was not heated, so no sugar was dehydrated.", { upper: COL.seliw }, null, null, "warn", false);
    }
    if (s.ketose) {
      if (t < 0.75) {
        return res("pink", "A deepening pink.", "Colour is appearing fast: keep boiling to about 1 min and read again.", { upper: COL.pink }, null, null, "warn", true);
      }
      return res("cherry", "A cherry-red colour within about a minute.", "A ketose: fructose is dehydrated to hydroxymethylfurfural, which condenses with resorcinol.", { upper: COL.cherry }, null, null, "ok", true);
    }
    if (s.givesFructose && t >= 2) {
      return res("late-red", "Red, but only after " + V.fmt(t, 2) + " min of boiling.", "Not a free ketose. Sucrose is hydrolysed by the hot acid to glucose and fructose, and the fructose then gives the colour. Read Seliwanoff’s tube at about 1 min.", { upper: COL.cherry }, null, null, "warn", true);
    }
    if (s.reducing && t >= 4) {
      return res("faint", "A faint pink after long boiling.", "An aldose: it is dehydrated only slowly, so there is no colour at 1 min.", { upper: COL.pink }, null, null, "ok", true);
    }
    return res("colourless", "Colourless, or a trace of pink.", "Not a ketose. Fructose would be cherry red by now.", { upper: COL.seliw }, null, null, "ok", true);
  }

  function res(key, observation, inference, fills, ppt, ring, tone, valid) {
    return { key: key, observation: observation, inference: inference, fills: fills, ppt: ppt, ring: ring, tone: tone, valid: valid };
  }

  function findStep(test, id) {
    var steps = TESTS[test].steps;
    for (var i = 0; i < steps.length; i++) if (steps[i].id === id) return steps[i];
    return null;
  }

  /* ---------- Rendering ---------- */
  function setStatus(message, tone) {
    var el = $("status");
    el.textContent = message || "";
    if (tone) el.setAttribute("data-tone", tone);
    else el.removeAttribute("data-tone");
  }

  function renderStepList() {
    var ol = $("steps");
    ol.textContent = "";
    TESTS[state.test].steps.forEach(function (step, i) {
      var li = document.createElement("li");
      li.textContent = step.title;
      var st;
      if (i < state.step || (state.read && i === state.step)) st = state.skipped[step.id] ? "skipped" : "done";
      else if (i === state.step) st = "current";
      else st = "todo";
      li.setAttribute("data-state", st);
      if (i === state.step && !state.read) li.setAttribute("aria-current", "step");
      ol.appendChild(li);
    });
  }

  function renderFacts(step) {
    var dl = $("card-facts");
    dl.textContent = "";
    if (!step) return;
    var pairs = [["Reagent", step.reagent || "–"]];
    pairs.push(["Amount", step.vol ? V.fmt(step.vol.value, 2) + " " + step.vol.unit : "–"]);
    pairs.push(["Time", step.time ? V.fmt(step.time.value, 2) + " min" : "–"]);
    pairs.forEach(function (p) {
      var dt = document.createElement("dt");
      dt.textContent = p[0];
      var dd = document.createElement("dd");
      dd.textContent = p[1];
      dl.appendChild(dt);
      dl.appendChild(dd);
    });
  }

  function renderCard() {
    var steps = TESTS[state.test].steps;
    var done = state.read;
    var step = steps[Math.min(state.step, steps.length - 1)];

    $("card-title").textContent = done ? "Tube read" : step.title;
    $("card-text").textContent = done
      ? "The reading is in the matrix below. Change the sample or the test, or clean the tube, to run another test."
      : step.text;
    renderFacts(done ? null : step);

    var hasVol = !done && !!step.vol;
    $("f-vol").hidden = !hasVol;
    if (hasVol) {
      var input = $("vol");
      input.min = step.vol.min;
      input.max = step.vol.max;
      input.step = step.vol.step;
      input.value = step.vol.value;
      $("vol-label").textContent = step.vol.label;
      $("vol-hint").textContent = step.vol.hint;
      $("vol-out").textContent = V.fmt(step.vol.value, 2) + " " + step.vol.unit;
      V.syncRange(input);
    }

    var hasTime = !done && !!step.time;
    $("f-time").hidden = !hasTime;
    if (hasTime) {
      var ti = $("time");
      ti.min = step.time.min;
      ti.max = step.time.max;
      ti.step = step.time.step;
      ti.value = step.time.value;
      $("time-hint").textContent = step.time.hint;
      $("time-out").textContent = V.fmt(step.time.value, 2) + " min";
      $("t-min").textContent = V.fmt(step.time.min, 2) + " min";
      $("t-mid").textContent = V.fmt((step.time.min + step.time.max) / 2, 2) + " min";
      $("t-max").textContent = V.fmt(step.time.max, 2) + " min";
      V.syncRange(ti);
    }

    $("f-acid").hidden = done || step.choice !== "acid";

    $("apply").textContent = done ? "Tube read" : step.button;
    $("apply").disabled = done || busy;
    $("skip").hidden = done || step.id === "read";
    $("skip").disabled = busy;
    $("vol").disabled = busy;
    $("time").disabled = busy;
    $("sample").disabled = busy;
    $("test").disabled = busy;
    $("reset").disabled = busy;

    $("ro-sample").textContent = sampleLabel(state.sample);
    $("ro-test").textContent = TESTS[state.test].name;
    $("ro-look").textContent = state.outcome ? state.outcome.observation : describeTube();
    $("stage-note").textContent = done ? "Tube read" : state.step === 0 ? "Empty tube" : "Step " + (state.step + 1) + " of " + TESTS[state.test].steps.length;
    $("tube-cap").textContent = done ? TESTS[state.test].name + " test, read" : TESTS[state.test].name + " test";
    var guess = $("guess");
    var isUnknown = !!UNKNOWNS[state.sample];
    guess.disabled = !isUnknown;
    $("check").disabled = !isUnknown || !guess.value || !rowsFor(state.sample).length;
    $("guess-hint").textContent = isUnknown
      ? "Run the tests you need on " + sampleLabel(state.sample) + ", then name it."
      : "Select an unknown above, run the tests you need, then name it.";
  }

  function describeTube() {
    if (state.step === 0) return "Empty";
    var parts = [];
    TESTS[state.test].steps.forEach(function (s) {
      if (s.vol && state.vols[s.id] !== undefined && state.vols[s.id] > 0) {
        parts.push(s.reagent + " " + V.fmt(state.vols[s.id], 2) + " " + s.vol.unit);
      }
    });
    if (!parts.length) return "Empty";
    return parts.join(" + ");
  }

  function paintTube() {
    var look = state.outcome;
    var filled = 0;
    TESTS[state.test].steps.forEach(function (s) {
      if (s.vol && state.vols[s.id]) filled += state.vols[s.id] * (s.vol.unit === "drops" ? 0.05 : 1);
    });
    var total = Math.min(5, filled);
    var height = 20 + total * 26;
    var top = 232 - height;

    var upper = $("upper");
    var lower = $("lower");
    var layered = state.test === "molisch" && state.vols.acid > 0 && state.acid === "side" && !state.skipped.acid;

    if (layered) {
      var acidH = Math.min(height - 10, state.vols.acid * 26);
      lower.setAttribute("y", (232 - acidH).toFixed(1));
      lower.setAttribute("height", acidH.toFixed(1));
      lower.style.fill = (look && look.fills.lower) || COL.acid;
      upper.setAttribute("y", top.toFixed(1));
      upper.setAttribute("height", (height - acidH).toFixed(1));
    } else {
      lower.setAttribute("height", "0");
      upper.setAttribute("y", top.toFixed(1));
      upper.setAttribute("height", height.toFixed(1));
    }
    upper.style.fill = (look && look.fills.upper) || currentFill();

    var ring = $("ring");
    if (look && look.ring && layered) {
      ring.setAttribute("y", (232 - Math.min(height - 10, state.vols.acid * 26) - 4).toFixed(1));
      ring.style.fill = look.ring;
      ring.style.opacity = "1";
    } else {
      ring.style.opacity = "0";
    }

    var ppt = $("ppt");
    ppt.textContent = "";
    if (look && look.ppt) {
      var rand = rng(77);
      for (var i = 0; i < 26; i++) {
        var c = document.createElementNS(SVG_NS, "circle");
        c.setAttribute("cx", (46 + rand() * 28).toFixed(1));
        c.setAttribute("cy", (204 + rand() * 20).toFixed(1));
        c.setAttribute("r", (1.5 + rand() * 2.2).toFixed(1));
        c.setAttribute("class", "ppt");
        c.style.fill = look.ppt;
        ppt.appendChild(c);
      }
    }
  }

  function currentFill() {
    if (!state.step) return COL.clear;
    if (state.test === "benedict" && state.vols.reagent) return COL.benedict;
    if (state.test === "barfoed" && state.vols.reagent) return COL.barfoed;
    if (state.test === "seliwanoff" && state.vols.reagent) return COL.seliw;
    return COL.clear;
  }

  function rng(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paintBath(on) {
    var boil = $("boil");
    boil.textContent = "";
    $("bath-cap").textContent = on ? "Water bath, boiling" : "Water bath, off";
    if (!on) return;
    var rand = rng(13);
    for (var i = 0; i < 16; i++) {
      var c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", (26 + rand() * 128).toFixed(1));
      c.setAttribute("cy", (80 + rand() * 50).toFixed(1));
      c.setAttribute("r", (1.5 + rand() * 2.5).toFixed(1));
      boil.appendChild(c);
    }
  }

  function paintRack() {
    var rack = $("rack");
    rack.textContent = "";
    var recent = matrix.slice(-6);
    if (recent.length) {
      var rail = document.createElementNS(SVG_NS, "rect");
      rail.setAttribute("x", 16);
      rail.setAttribute("y", 38);
      rail.setAttribute("width", 10 + recent.length * 24);
      rail.setAttribute("height", 8);
      rail.setAttribute("rx", 4);
      rail.setAttribute("class", "rack__rail");
      rack.appendChild(rail);
    }
    recent.forEach(function (row, i) {
      var x = 24 + i * 24;
      var g = document.createElementNS(SVG_NS, "g");
      var body = document.createElementNS(SVG_NS, "rect");
      body.setAttribute("x", x);
      body.setAttribute("y", 12);
      body.setAttribute("width", 14);
      body.setAttribute("height", 40);
      body.setAttribute("rx", 7);
      body.setAttribute("class", "rack__tube");
      body.style.fill = row.fill;
      g.appendChild(body);
      var label = document.createElementNS(SVG_NS, "title");
      label.textContent = row.sample + ", " + row.test + ": " + row.observation;
      g.appendChild(label);
      rack.appendChild(g);
    });
  }

  function renderLog() {
    var body = $("log-body");
    body.textContent = "";
    if (!state.log.length) {
      body.appendChild(emptyRow(5, "No steps performed yet."));
      return;
    }
    state.log.forEach(function (e) {
      var tr = document.createElement("tr");
      [e.n, e.action, e.reagent, e.time, e.effect].forEach(function (v, i) {
        var td = document.createElement("td");
        td.textContent = v;
        if (i === 1 || i === 2 || i === 4) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  function emptyRow(cols, text) {
    var tr = document.createElement("tr");
    var td = document.createElement("td");
    td.colSpan = cols;
    td.className = "t-left";
    var span = document.createElement("span");
    span.className = "field__hint";
    span.textContent = text;
    td.appendChild(span);
    tr.appendChild(td);
    return tr;
  }

  function renderMatrix() {
    var body = $("matrix-body");
    body.textContent = "";
    if (!matrix.length) {
      body.appendChild(emptyRow(6, "No test has been read yet."));
      $("download").disabled = true;
      return;
    }
    matrix.forEach(function (row, i) {
      var tr = document.createElement("tr");
      [i + 1, row.sample, row.test, row.time, row.observation, row.inference].forEach(function (v, j) {
        var td = document.createElement("td");
        td.textContent = v;
        if (j === 1 || j === 2 || j === 4 || j === 5) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("download").disabled = false;
  }

  function addLog(action, reagent, time, effect) {
    state.log.push({ n: state.log.length + 1, action: action, reagent: reagent, time: time, effect: effect });
    renderLog();
  }

  function render() {
    renderStepList();
    renderCard();
    paintTube();
  }

  /* ---------- Running a step ---------- */
  function runTimer(minutes, done) {
    var timer = $("timer");
    var fill = $("timer-fill");
    timer.hidden = false;
    $("timer-label").textContent = "Boiling in the water bath";
    paintBath(true);

    if (reduce || minutes === 0) {
      fill.style.width = "100%";
      $("timer-time").textContent = V.fmt(minutes, 2) + " min of " + V.fmt(minutes, 2) + " min";
      paintBath(false);
      done();
      return;
    }
    var duration = 1200;
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      fill.style.width = (p * 100).toFixed(1) + "%";
      $("timer-time").textContent = V.fmt(Math.round(p * minutes * 4) / 4, 2) + " min of " + V.fmt(minutes, 2) + " min";
      if (p < 1) window.requestAnimationFrame(frame);
      else {
        paintBath(false);
        done();
      }
    }
    window.requestAnimationFrame(frame);
  }

  function apply() {
    if (busy || state.read) return;
    var steps = TESTS[state.test].steps;
    var step = steps[state.step];

    if (step.id === "read") {
      readTube();
      return;
    }

    if (step.time) {
      var t = Number($("time").value);
      state.time = t;
      busy = true;
      renderCard();
      setStatus("");
      runTimer(t, function () {
        addLog(step.title, "–", V.fmt(t, 2) + " min", t === 0 ? "The tube was not heated." : "Boiled for " + V.fmt(t, 2) + " min in the water bath.");
        state.step += 1;
        busy = false;
        render();
        setStatus(t === 0 ? "The tube was never heated. Read it and see." : "Boiled for " + V.fmt(t, 2) + " min. Now read the tube.", t === 0 ? "warn" : "ok");
      });
      return;
    }

    var v = Number($("vol").value);
    state.vols[step.id] = v;
    if (step.choice === "acid") {
      state.acid = document.querySelector('input[name="acid"]:checked').value;
    }
    var amount = V.fmt(v, 2) + " " + step.vol.unit;
    var effect;
    if (v === 0) {
      effect = "Nothing was added.";
    } else if (step.choice === "acid" && state.acid === "shake") {
      effect = "The acid is poured in and the tube shaken: the layers mix and the contents warm up.";
    } else if (step.choice === "acid") {
      effect = "The dense acid settles as a clear lower layer, with a sharp junction.";
    } else if (v < step.vol.lo) {
      effect = "Less than the recommended amount: the result will be faint.";
    } else if (v > step.vol.hi) {
      effect = "More than the recommended amount; the tube is over-full but the test still works.";
    } else {
      effect = "Added and mixed.";
    }
    addLog(step.title, step.reagent + " " + amount, "–", effect);
    state.step += 1;
    render();
    setStatus(effect, v === 0 || (step.choice === "acid" && state.acid === "shake") ? "warn" : v < step.vol.lo ? "warn" : "ok");
  }

  function skip() {
    if (busy || state.read) return;
    var steps = TESTS[state.test].steps;
    var step = steps[state.step];
    if (step.id === "read") return;
    state.skipped[step.id] = true;
    if (step.vol) state.vols[step.id] = 0;
    if (step.time) state.time = 0;
    var effect = step.time
      ? "The tube was not heated at all."
      : "No " + (step.reagent || "reagent").toLowerCase() + " was added.";
    addLog("Skipped: " + step.title, "–", "–", effect);
    state.step += 1;
    render();
    setStatus(effect, "warn");
  }

  function readTube() {
    var sugarKey = sugarKeyOf(state.sample);
    var out = outcome(sugarKey, state);
    state.outcome = out;
    state.read = true;
    addLog("Read the tube", "–", state.time === null ? "–" : V.fmt(state.time, 2) + " min", out.observation);

    if (out.valid) {
      matrix.push({
        sample: sampleLabel(state.sample),
        sampleKey: state.sample,
        test: TESTS[state.test].name,
        testKey: state.test,
        time: state.time === null ? "–" : V.fmt(state.time, 2),
        observation: out.observation,
        inference: out.inference,
        key: out.key,
        fill: out.ppt || out.fills.upper,
        snapshot: {
          test: state.test,
          time: state.time,
          vols: JSON.parse(JSON.stringify(state.vols)),
          skipped: JSON.parse(JSON.stringify(state.skipped)),
          acid: state.acid
        }
      });
      renderMatrix();
      paintRack();
    }
    render();
    setStatus(out.inference, out.tone);
  }

  /* ---------- Identification ---------- */
  function rowsFor(sample) {
    return matrix.filter(function (r) { return r.sampleKey === sample; });
  }

  function candidates(sample) {
    var rows = rowsFor(sample);
    return Object.keys(SUGARS).filter(function (key) {
      return rows.every(function (row) {
        return outcome(key, row.snapshot).key === row.key;
      });
    });
  }

  function checkGuess() {
    var sample = state.sample;
    if (!UNKNOWNS[sample]) return;
    var guess = $("guess").value;
    if (!guess) return;
    var truth = UNKNOWNS[sample];
    var rows = rowsFor(sample);
    var cands = candidates(sample);

    var verdict = $("verdict");
    verdict.className = "verdict";
    verdict.textContent = "";
    var tone;
    var title;
    var lines = [];

    if (guess === truth) {
      if (cands.length === 1) {
        title = "Correct, and your evidence settles it";
        tone = null;
        lines.push(sampleLabel(sample) + " is " + SUGARS[truth].name.toLowerCase() + ", a " + SUGARS[truth].klass.toLowerCase() + ".");
      } else {
        title = "Correct, but the tests you ran do not prove it yet";
        tone = "warn";
        lines.push(sampleLabel(sample) + " is indeed " + SUGARS[truth].name.toLowerCase() + ", but your results also fit " +
          cands.filter(function (c) { return c !== truth; }).map(function (c) { return SUGARS[c].name.toLowerCase(); }).join(", ") + ".");
        lines.push(nextTestHint(cands));
      }
    } else {
      title = "Not quite";
      tone = "warn";
      lines.push(sampleLabel(sample) + " is " + SUGARS[truth].name.toLowerCase() + ", a " + SUGARS[truth].klass.toLowerCase() + ", not " + SUGARS[guess].name.toLowerCase() + ".");
      var why = contradiction(guess, rows);
      if (why) lines.push(why);
      else lines.push("Your results so far do not rule " + SUGARS[guess].name.toLowerCase() + " out. " + nextTestHint(cands));
    }

    rows.forEach(function (r) {
      lines.push(r.test + " test: " + r.observation + " " + r.inference);
    });

    verdict.setAttribute("data-tone", tone || "");
    if (!tone) verdict.removeAttribute("data-tone");
    var strong = document.createElement("strong");
    strong.textContent = title;
    verdict.appendChild(strong);
    var span = document.createElement("span");
    span.textContent = lines.join(" ");
    verdict.appendChild(span);
  }

  function contradiction(guess, rows) {
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (outcome(guess, row.snapshot).key !== row.key) {
        return "Your own " + row.test + " result (" + row.observation.toLowerCase().replace(/\.$/, "") + ") does not fit " + SUGARS[guess].name.toLowerCase() + ".";
      }
    }
    return "";
  }

  function nextTestHint(cands) {
    var set = {};
    cands.forEach(function (c) {
      set.reducing = set.reducing || SUGARS[c].reducing;
      set.nonReducing = set.nonReducing || !SUGARS[c].reducing;
      set.mono = set.mono || SUGARS[c].mono;
      set.di = set.di || (!SUGARS[c].mono && SUGARS[c].klass !== "Polysaccharide");
      set.ketose = set.ketose || SUGARS[c].ketose;
      set.aldose = set.aldose || (!SUGARS[c].ketose && SUGARS[c].reducing);
    });
    if (set.reducing && set.nonReducing) return "Benedict’s test would separate the reducing sugars from sucrose and starch.";
    if (set.mono && set.di) return "Barfoed’s test, read at 2 to 3 min, would separate a monosaccharide from a disaccharide.";
    if (set.ketose && set.aldose) return "Seliwanoff’s test, read at about 1 min, would separate the ketose from the aldoses.";
    return "These four tests cannot separate the remaining candidates; another method, such as osazone formation or an iodine test for starch, would be needed.";
  }

  /* ---------- Reset and CSV ---------- */
  function cleanTube(keepMatrix) {
    if (busy) return;
    state = freshState($("sample").value, $("test").value);
    $("timer").hidden = true;
    $("timer-fill").style.width = "0";
    paintBath(false);
    if (!keepMatrix) {
      matrix = [];
      renderMatrix();
      paintRack();
      clearVerdict();
    }
    renderLog();
    render();
    setStatus("Clean tube: " + sampleLabel(state.sample) + ", " + TESTS[state.test].name + " test. Start with the first step.");
  }

  function clearVerdict() {
    var verdict = $("verdict");
    verdict.className = "sim-empty";
    verdict.removeAttribute("data-tone");
    verdict.textContent = "Run the tests on an unknown, then name it to have your reasoning checked.";
  }

  function download() {
    if (!matrix.length) return;
    var rows = [["S. no.", "Sample", "Test", "Time (min)", "Observation", "Inference"]];
    matrix.forEach(function (r, i) {
      rows.push([i + 1, r.sample, r.test, r.time, r.observation, r.inference]);
    });
    V.downloadCSV("carbohydrate-tests.csv", rows);
  }

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", apply);
  $("skip").addEventListener("click", skip);
  $("reset").addEventListener("click", function () { cleanTube(true); });
  $("download").addEventListener("click", download);
  $("check").addEventListener("click", checkGuess);
  $("guess").addEventListener("change", renderCard);
  $("sample").addEventListener("change", function () { cleanTube(true); });
  $("test").addEventListener("change", function () { cleanTube(true); });
  $("vol").addEventListener("input", function (e) {
    var steps = TESTS[state.test].steps;
    var step = steps[Math.min(state.step, steps.length - 1)];
    var unit = step.vol ? step.vol.unit : "";
    $("vol-out").textContent = V.fmt(Number(e.target.value), 2) + " " + unit;
  });
  $("time").addEventListener("input", function (e) {
    $("time-out").textContent = V.fmt(Number(e.target.value), 2) + " min";
  });
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
    reduce = mq.matches;
  });

  state = freshState($("sample").value, $("test").value);
  renderMatrix();
  renderLog();
  paintBath(false);
  render();
  setStatus("Clean tube: " + sampleLabel(state.sample) + ", " + TESTS[state.test].name + " test. Start with the first step.");
})();
