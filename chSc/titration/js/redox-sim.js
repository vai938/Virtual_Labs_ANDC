/*
 * Redox titration simulation: Mohr's salt against potassium dichromate.
 *
 * Chemistry (equation 7 of the experiment page):
 *   Cr2O7^2- + 6 Fe^2+ + 14 H+ -> 2 Cr^3+ + 6 Fe^3+ + 7 H2O
 * Mohr's salt gives one electron per formula unit, so its normality equals
 * its molarity (molar mass 392.14 g/mol); one mole of dichromate takes six
 * electrons, so N(dichromate) = 6 M(dichromate).
 *
 *   Standard solution:  N_std = (w2 - w3) x 10 / 392.14   (100 mL flask)
 *   Equivalence volume: V_eq  = N_Mohr x 10 mL / N_dichr
 *
 * Volumes are counted in drops of 0.05 mL, so every burette reading is a
 * multiple of 0.05 mL. With diphenylamine and phosphoric acid the flask
 * turns blue-violet on the first drop that brings the added volume to V_eq
 * or beyond. Without phosphoric acid the violet appears gradually from
 * about 97% of V_eq (the indicator's potential is too close to that of
 * Fe3+/Fe2+); without indicator there is no colour change at all, but the
 * external ferricyanide spot test still shows when Fe2+ is used up.
 * The true concentrations are hidden from the student until the end.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var MOLAR_MASS = 392.14;   // g/mol, FeSO4·(NH4)2SO4·6H2O
  var DROP = 0.05;           // mL
  var BURETTE_DROPS = 1000;  // 50 mL
  var ALIQUOT = 10;          // mL of Mohr's salt per titration
  var RUN_RATE = 10;         // drops per second with the tap open (0.5 mL/s)
  var EARLY = 0.97;          // fraction of V_eq where violet starts without H3PO4
  var BURETTE_TOP = 16;      // SVG y of the 0 mL mark
  var PX_PER_ML = 3.6;       // 50 mL = 180 px

  var reduce = V.prefersReducedMotion();

  var STEPS = [
    { title: "Weigh the empty bottle", text: "Place the clean, dry weighing bottle on the balance without its lid and record its mass as w₁." },
    { title: "Weigh out Mohr’s salt", text: "You need about 0.98 g for 100 mL of N/40 solution (0.025 × 392.14 × 0.1). Take the bottle off the pan to add or remove salt, then weigh it again. Record w₂ when the salt is between 0.90 and 1.10 g." },
    { title: "Transfer and reweigh", text: "Tip the salt through a funnel into the 100 mL measuring flask, then put the bottle back on the pan and record w₃. A few milligrams stay in the bottle, which is why you weigh it again." },
    { title: "Make up the standard solution", text: "Dissolve the salt in a little distilled water, add a few drops of concentrated H₂SO₄ to stop hydrolysis, make up to the 100 mL mark and mix well." },
    { title: "Standardise the dichromate", text: "Pipette 10 mL of your standard Mohr’s salt into the conical flask with acid and indicator, then titrate with K₂Cr₂O₇ until the green turns blue-violet. Repeat for three concordant readings." },
    { title: "Titrate the unknown solution", text: "Repeat the titration with 10 mL of the Mohr’s salt solution of unknown strength until you have three concordant readings." }
  ];

  var COLORS = {
    empty: null,
    pale: [236, 243, 228],     // acidified Fe2+ solution, almost colourless
    green: [178, 214, 170],    // Cr3+ formed at the equivalence point
    yellowish: [226, 228, 186],// Fe3+ tint without phosphoric acid
    violet: [112, 78, 178],    // diphenylbenzidine violet, first excess drop
    deep: [66, 36, 132],       // with a large excess
    olive: [204, 206, 140],    // excess dichromate over Cr3+, no indicator
    blue: [34, 78, 160],       // Turnbull's blue on the tile
    brown: [206, 176, 112]     // ferricyanide with Fe3+ only
  };

  var state;
  var runTimer = null;
  var lastTick = 0;
  var dropCarry = 0;

  /* ---------- Random helpers ---------- */
  function rand(min, max) { return min + Math.random() * (max - min); }
  function round4(x) { return Math.round(x * 10000) / 10000; }

  function freshState() {
    return {
      step: 0,
      // hidden truths
      nDichr: rand(0.022, 0.028),
      nUnknown: rand(0.020, 0.030),
      // weighing
      bottle: round4(rand(12.5, 12.8)),
      salt: 0,
      weighed: null,         // last balance reading shown, or null
      weighedFresh: false,   // true if nothing changed since the last weighing
      w1: null, w2: null, w3: null,
      transferred: false,
      made: false,
      nStd: null,
      // burette and flask
      buretteDrops: 0,       // drops delivered since last refill (reading = drops x 0.05)
      flask: null,           // { kind: "std"|"unk", veq, phos, ind, acid, startDrops, addedDrops }
      wells: [],
      std: [],               // { r1, r2, vol } in mL
      unk: [],
      nDichrMeasured: null,
      nUnkMeasured: null
    };
  }

  /* ---------- Chemistry ---------- */
  function normalityFromMass(mass) {
    return mass * 10 / MOLAR_MASS;              // g in 100 mL -> g/L / eq. mass
  }

  function equivalenceVolume(nMohr, nDichr) {
    return nMohr * ALIQUOT / nDichr;            // mL
  }

  function endPointDrops(veq) {
    // first whole number of drops whose volume reaches V_eq
    return Math.ceil(veq / DROP - 1e-9);
  }

  function addedVolume(f) { return f.addedDrops * DROP; }

  function mix(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); });
  }

  // Colour and description of the flask contents.
  function flaskAppearance(f) {
    if (!f) return { rgb: null, text: "Empty" };
    var v = addedVolume(f);
    var frac = Math.min(1, v / f.veq);
    var base = f.phos > 0 ? mix(COLORS.pale, COLORS.green, frac)
                          : mix(COLORS.yellowish, COLORS.green, frac * 0.85);
    var reached = f.addedDrops >= endPointDrops(f.veq);
    var excess = v - f.veq;
    if (f.ind === 0) {
      if (reached && excess > 0.2) return { rgb: mix(base, COLORS.olive, excess / 1.5), text: "Green with a yellow-brown tinge: excess dichromate, but no indicator to show the end point" };
      return { rgb: base, text: frac < 0.05 ? "Very pale green" : "Green (Cr³⁺ forming); no indicator added" };
    }
    if (f.phos === 0) {
      var start = EARLY * f.veq;
      if (v >= start) {
        var t = (v - start) / (f.veq + 0.6 - start);
        return { rgb: mix(base, COLORS.violet, 0.25 + 0.75 * t), text: t < 1 ? "Murky green turning slowly violet: no sharp change" : "Violet" };
      }
      return { rgb: base, text: "Yellowish green (Fe³⁺ not complexed)" };
    }
    if (reached) {
      return { rgb: mix(COLORS.violet, COLORS.deep, excess / 0.5), text: excess > 0.12 ? "Deep blue-violet" : "Blue-violet: end point" };
    }
    return { rgb: base, text: frac < 0.05 ? "Very pale green" : frac > 0.9 ? "Green, close to the end point" : "Light green (Cr³⁺ forming)" };
  }

  function spotTestColour(f) {
    return f.addedDrops * DROP < f.veq - 1e-9 ? "blue" : "brown";
  }

  // Three readings agreeing within 0.1 mL, smallest spread first, latest on ties.
  function concordant(rows) {
    if (rows.length < 3) return null;
    var idx = rows.map(function (r, i) { return i; }).sort(function (a, b) { return rows[a].vol - rows[b].vol || a - b; });
    var best = null;
    for (var i = 0; i + 2 < idx.length; i++) {
      var trio = [idx[i], idx[i + 1], idx[i + 2]];
      var spread = rows[trio[2]].vol - rows[trio[0]].vol;
      if (spread <= 0.1 + 1e-9) {
        var latest = Math.max.apply(null, trio);
        if (!best || spread < best.spread - 1e-9 || (Math.abs(spread - best.spread) < 1e-9 && latest > best.latest)) {
          best = { rows: trio, spread: spread, latest: latest };
        }
      }
    }
    if (!best) return null;
    var mean = best.rows.reduce(function (s, i) { return s + rows[i].vol; }, 0) / 3;
    return { rows: best.rows, mean: mean };
  }

  /* ---------- Drawing ---------- */
  function svgEl(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    parent.appendChild(node);
    return node;
  }

  function buildScale() {
    var g = $("burette-scale");
    for (var ml = 0; ml <= 50; ml += 1) {
      var y = BURETTE_TOP + ml * PX_PER_ML;
      var major = ml % 5 === 0;
      svgEl("line", { class: "burette__tick" + (major ? " burette__tick--major" : ""), x1: 409, x2: major ? 417 : 413, y1: y, y2: y }, g);
      if (ml % 10 === 0) {
        var t = svgEl("text", { class: "burette__num", x: 402, y: y + 3, "text-anchor": "end" }, g);
        t.textContent = String(ml);
      }
    }
    var wells = $("wells");
    for (var i = 0; i < 6; i++) {
      svgEl("circle", { class: "well", id: "well-" + i, cx: 527 + i * 16.4, cy: 307, r: 6 }, wells);
    }
  }

  function rgb(c) { return "rgb(" + c[0] + ", " + c[1] + ", " + c[2] + ")"; }

  function flaskLiquidPath(totalMl) {
    var h = Math.min(52, totalMl * 0.9);
    var top = 316 - h;
    var k = 38 / 58;
    var lx = 407 - (top - 258) * k;
    var rx = 427 + (top - 258) * k;
    return "M" + lx.toFixed(1) + " " + top.toFixed(1) + "H" + rx.toFixed(1) + "L465 316H369Z";
  }

  function fmtMl(drops) { return (drops * DROP).toFixed(2); }

  function render() {
    var s = state;
    // steps list and card
    Array.prototype.forEach.call($("steps").children, function (li, i) {
      li.setAttribute("data-state", i < s.step ? "done" : i === s.step ? "current" : "todo");
      if (i === s.step) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
    var done = s.step >= STEPS.length;
    var card = STEPS[Math.min(s.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Experiment complete" : card.title;
    $("card-text").textContent = done ? "Both titrations are concordant. The result is below. Start again for new solutions." : card.text;
    $("pane-w1").hidden = s.step !== 0;
    $("pane-salt").hidden = s.step !== 1;
    $("pane-transfer").hidden = s.step !== 2;
    $("pane-makeup").hidden = s.step !== 3;
    $("pane-titrate").hidden = s.step < 4 || done;
    $("stage-note").textContent = s.step < 4 ? "Stage 1: standard solution" : s.step === 4 ? "Stage 2: standardise K₂Cr₂O₇" : s.step === 5 ? "Stage 3: unknown solution" : "Complete";

    // balance and bottle
    $("bal-text").textContent = s.weighed === null ? "0.0000" : s.weighed.toFixed(4);
    $("ro-bal").innerHTML = s.weighed === null ? "–" : s.weighed.toFixed(4) + "<small>g</small>";
    var saltH = Math.min(30, s.salt * 24);
    $("bottle-salt").setAttribute("height", saltH.toFixed(1));
    $("bottle-salt").setAttribute("y", (232 - saltH).toFixed(1));
    $("act-w2").disabled = !s.weighedFresh || s.salt <= 0;
    $("act-remove").disabled = s.salt <= 0;
    $("act-w3").disabled = !s.transferred;
    $("act-transfer").disabled = s.transferred;
    $("vflask").classList.toggle("is-full", s.made);

    // burette
    var level = BURETTE_TOP + s.buretteDrops * DROP * PX_PER_ML;
    var liquid = $("burette-liquid");
    liquid.setAttribute("y", level.toFixed(1));
    liquid.setAttribute("height", Math.max(0, BURETTE_TOP + 50 * PX_PER_ML - level).toFixed(1));
    $("ro-burette").innerHTML = fmtMl(s.buretteDrops) + "<small>mL</small>";
    $("tap-handle").classList.toggle("is-open", runTimer !== null);

    // flask
    var f = s.flask;
    var look = flaskAppearance(f);
    var path = $("flask-liquid");
    if (f) {
      path.setAttribute("d", flaskLiquidPath(ALIQUOT + f.acid + f.phos + addedVolume(f)));
      path.style.fill = rgb(look.rgb);
      $("ro-added").innerHTML = addedVolume(f).toFixed(2) + "<small>mL</small>";
    } else {
      path.style.fill = "transparent";
      $("ro-added").textContent = "–";
    }
    $("ro-flask").textContent = look.text;
    $("flask-swirl").classList.toggle("is-on", !!f);

    // wells
    for (var i = 0; i < 6; i++) {
      var w = s.wells[i];
      $("well-" + i).style.fill = w ? rgb(COLORS[w]) : "";
    }

    // titration controls
    var titrating = s.step === 4 || s.step === 5;
    var canAdd = titrating && !!f && s.buretteDrops < BURETTE_DROPS;
    Array.prototype.forEach.call(document.querySelectorAll("[data-drops]"), function (b) { b.disabled = !canAdd; });
    $("act-tap").disabled = !canAdd && runTimer === null;
    $("act-tap").textContent = runTimer !== null ? "Close the tap" : "Open the tap";
    $("act-tap").setAttribute("aria-pressed", String(runTimer !== null));
    $("act-spot").disabled = !f;
    $("act-record").disabled = !f || f.addedDrops === 0 || runTimer !== null;
    $("act-prepare").disabled = !!f;
    $("act-fill").disabled = runTimer !== null || s.buretteDrops === 0 || (!!f && f.addedDrops > 0);
    ["acid", "ind", "phos"].forEach(function (id) { $(id).disabled = !!f; });
    var rows = s.step === 5 ? s.unk : s.std;
    var conc = concordant(rows);
    $("act-next").hidden = !conc;
    $("act-next").textContent = s.step === 5 ? "Calculate the result" : "Continue to the unknown solution";
  }

  function setStatus(message, tone) {
    var el = $("status");
    el.textContent = message || "";
    if (tone) el.setAttribute("data-tone", tone);
    else el.removeAttribute("data-tone");
  }

  /* ---------- Results ---------- */
  function cell(row, text, cls) {
    var td = document.createElement("td");
    td.textContent = text;
    if (cls) td.className = cls;
    row.appendChild(td);
  }

  function emptyRow(body, cols, text) {
    var tr = document.createElement("tr");
    var td = document.createElement("td");
    td.colSpan = cols;
    td.className = "t-left";
    var span = document.createElement("span");
    span.className = "field__hint";
    span.textContent = text;
    td.appendChild(span);
    tr.appendChild(td);
    body.appendChild(tr);
  }

  function renderTable(body, rows, emptyText) {
    body.textContent = "";
    if (!rows.length) { emptyRow(body, 4, emptyText); return; }
    var conc = concordant(rows);
    rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (conc && conc.rows.indexOf(i) !== -1) tr.className = "is-final";
      cell(tr, String(i + 1));
      cell(tr, r.r1.toFixed(2));
      cell(tr, r.r2.toFixed(2));
      cell(tr, r.vol.toFixed(2));
      body.appendChild(tr);
    });
  }

  function renderResults() {
    var s = state;
    var wb = $("weigh-body");
    wb.textContent = "";
    if (s.w1 === null) {
      emptyRow(wb, 5, "Weigh the empty bottle to start the record.");
    } else {
      var tr = document.createElement("tr");
      var mass = s.w3 !== null ? s.w2 - s.w3 : null;
      cell(tr, s.w1.toFixed(4));
      cell(tr, s.w2 !== null ? s.w2.toFixed(4) : "–");
      cell(tr, s.w3 !== null ? s.w3.toFixed(4) : "–");
      cell(tr, mass !== null ? mass.toFixed(4) : "–");
      cell(tr, mass !== null ? (mass * 10).toFixed(3) : "–");
      wb.appendChild(tr);
    }
    renderTable($("std-body"), s.std, s.step < 4 ? "Prepare the standard solution first." : "Record titrations to fill the table.");
    renderTable($("unk-body"), s.unk, s.step < 5 ? "Standardise the dichromate first." : "Record titrations to fill the table.");

    $("sum-nstd").innerHTML = s.nStd === null ? "–" : s.nStd.toFixed(5) + "<small>N</small>";
    $("sum-ndichr").innerHTML = s.nDichrMeasured === null ? "–" : s.nDichrMeasured.toFixed(5) + "<small>N</small>";
    $("sum-nunk").innerHTML = s.nUnkMeasured === null ? "–" : s.nUnkMeasured.toFixed(5) + "<small>N</small>";
    $("sum-strength").innerHTML = s.nUnkMeasured === null ? "–" : (s.nUnkMeasured * MOLAR_MASS).toFixed(3) + "<small>g L⁻¹</small>";

    var verdict = $("verdict");
    if (s.nUnkMeasured !== null) {
      var trueStrength = s.nUnknown * MOLAR_MASS;
      var mine = s.nUnkMeasured * MOLAR_MASS;
      var diff = (mine - trueStrength) / trueStrength * 100;
      verdict.hidden = false;
      verdict.setAttribute("data-tone", Math.abs(diff) <= 1 ? "ok" : "warn");
      verdict.textContent = "Your result: " + mine.toFixed(3) + " g L⁻¹. True strength of the unknown solution: " +
        trueStrength.toFixed(3) + " g L⁻¹ (" + s.nUnknown.toFixed(5) + " N), a difference of " + V.fmt(diff, 2) +
        "%. The true normality of the dichromate was " + s.nDichr.toFixed(5) + " N." +
        (Math.abs(diff) <= 1 ? " Well within the drop-size limit of the burette." : " Check for overshoot or a reading taken before the colour change.");
    } else {
      verdict.hidden = true;
    }

    $("clear-std").disabled = !s.std.length || s.step !== 4;
    $("clear-unk").disabled = !s.unk.length || s.step !== 5;
    $("download").disabled = s.w1 === null;
  }

  function update() {
    render();
    renderResults();
  }

  /* ---------- Stage 1 actions ---------- */
  function weigh() {
    state.weighed = round4(state.bottle + state.salt);
    state.weighedFresh = true;
  }

  function recordW1() {
    if (state.step !== 0) return;
    state.salt = 0;
    weigh();
    state.w1 = state.weighed;
    state.step = 1;
    setStatus("w₁ = " + state.w1.toFixed(4) + " g. Take the bottle off the pan and add Mohr’s salt with the spatula.", "ok");
    update();
  }

  function addSalt() {
    if (state.step !== 1) return;
    state.salt = round4(state.salt + rand(0.15, 0.25));
    state.weighedFresh = false;
    state.weighed = null;
    setStatus("Salt added off the balance. Weigh the bottle to see how much it holds.");
    update();
  }

  function removeSalt() {
    if (state.step !== 1) return;
    state.salt = round4(Math.max(0, state.salt - rand(0.05, 0.12)));
    state.weighedFresh = false;
    state.weighed = null;
    setStatus("Some salt removed with the spatula. Weigh the bottle again.");
    update();
  }

  function weighSalt() {
    if (state.step !== 1) return;
    weigh();
    var m = state.weighed - state.w1;
    if (m < 0.9) setStatus("Bottle and salt: " + state.weighed.toFixed(4) + " g, so about " + m.toFixed(4) + " g of salt. Add a little more (aim for 0.98 g).", "warn");
    else if (m > 1.1) setStatus("Bottle and salt: " + state.weighed.toFixed(4) + " g, about " + m.toFixed(4) + " g of salt. That is too much; remove some.", "warn");
    else setStatus("Bottle and salt: " + state.weighed.toFixed(4) + " g, about " + m.toFixed(4) + " g of salt. Record this as w₂.", "ok");
    update();
  }

  function recordW2() {
    if (state.step !== 1 || !state.weighedFresh) return;
    var m = state.weighed - state.w1;
    if (m < 0.9 || m > 1.1) {
      setStatus("The salt must be between 0.90 and 1.10 g for an N/40 solution; you have " + m.toFixed(4) + " g. Adjust it and weigh again.", "error");
      return;
    }
    state.w2 = state.weighed;
    state.step = 2;
    setStatus("w₂ = " + state.w2.toFixed(4) + " g. Now transfer the salt to the measuring flask.", "ok");
    update();
  }

  function transfer() {
    if (state.step !== 2 || state.transferred) return;
    var left = round4(rand(0.0005, 0.003));
    state.salt = Math.min(state.salt, left);
    state.transferred = true;
    state.weighed = null;
    state.weighedFresh = false;
    setStatus("Salt transferred through the funnel. Put the bottle back on the pan and record w₃.");
    update();
  }

  function recordW3() {
    if (state.step !== 2 || !state.transferred) return;
    weigh();
    state.w3 = state.weighed;
    state.step = 3;
    setStatus("w₃ = " + state.w3.toFixed(4) + " g. Mass transferred, w₂ − w₃ = " + (state.w2 - state.w3).toFixed(4) + " g.", "ok");
    update();
  }

  function makeUp() {
    if (state.step !== 3) return;
    state.made = true;
    state.nStd = normalityFromMass(state.w2 - state.w3);
    state.step = 4;
    setStatus("Standard solution made: " + ((state.w2 - state.w3) * 10).toFixed(3) + " g L⁻¹, N = " + state.nStd.toFixed(5) +
      ". Fill the burette with K₂Cr₂O₇ and prepare the first flask.", "ok");
    update();
  }

  /* ---------- Titration actions ---------- */
  function readNumber(id, min, max, label, unit) {
    var el = $(id);
    var v = Number(el.value);
    if (el.value.trim() === "" || !Number.isFinite(v) || v < min || v > max) {
      setStatus(label + " must be between " + min + " and " + max + " " + unit + ".", "error");
      el.focus();
      return null;
    }
    return v;
  }

  function prepareFlask() {
    var acid = readNumber("acid", 0, 20, "Dilute H₂SO₄", "mL");
    if (acid === null) return;
    var ind = readNumber("ind", 0, 5, "Diphenylamine", "drops");
    if (ind === null) return;
    var phos = readNumber("phos", 0, 5, "Phosphoric acid", "mL");
    if (phos === null) return;
    if (Math.round(ind) !== ind) { setStatus("Add a whole number of indicator drops.", "error"); return; }
    if (acid === 0) {
      setStatus("No acid: dichromate oxidises Fe²⁺ only in acid solution (it consumes 14 H⁺ per ion, and in neutral solution it is partly converted to the weaker oxidant chromate). Add about 10 mL of dilute H₂SO₄.", "error");
      return;
    }
    var kind = state.step === 5 ? "unk" : "std";
    var nMohr = kind === "std" ? state.nStd : state.nUnknown;
    state.flask = {
      kind: kind,
      veq: equivalenceVolume(nMohr, state.nDichr),
      acid: acid, ind: ind, phos: phos,
      startDrops: state.buretteDrops,
      addedDrops: 0
    };
    state.wells = [];
    var notes = [];
    if (ind === 0) notes.push("No indicator: the colour will not change at the end point, so use the spot test.");
    if (phos === 0) notes.push("No phosphoric acid: expect the violet to creep in before the equivalence point.");
    setStatus("10 mL of " + (kind === "std" ? "standard" : "unknown") + " Mohr’s salt pipetted, with " + acid + " mL H₂SO₄, " + ind +
      " drops of diphenylamine and " + phos + " mL H₃PO₄. Initial burette reading " + fmtMl(state.buretteDrops) + " mL. " + notes.join(" "), notes.length ? "warn" : "ok");
    update();
  }

  function refill() {
    state.buretteDrops = 0;
    if (state.flask) state.flask.startDrops = 0;
    setStatus("Burette refilled and set to 0.00 mL.");
    update();
  }

  function animateDrop(running) {
    var d = $("drop");
    if (reduce) return;
    if (running) { d.classList.add("is-running"); return; }
    d.classList.remove("is-running", "is-falling");
    void d.getBoundingClientRect();
    d.classList.add("is-falling");
  }

  function deliver(drops) {
    var f = state.flask;
    if (!f) return 0;
    var room = BURETTE_DROPS - state.buretteDrops;
    var n = Math.min(drops, room);
    state.buretteDrops += n;
    f.addedDrops += n;
    return n;
  }

  function afterDelivery() {
    var f = state.flask;
    if (state.buretteDrops >= BURETTE_DROPS) {
      stopTap();
      setStatus("The burette is empty at 50.00 mL. Discard this titration (refill and prepare a new flask).", "error");
    } else if (f.ind > 0 && f.phos > 0 && f.addedDrops >= endPointDrops(f.veq)) {
      var excess = addedVolume(f) - f.veq;
      if (runTimer !== null) stopTap();
      setStatus(excess > 0.12
        ? "Deep blue-violet: you have gone past the end point. Record it if you like, then repeat, adding single drops near this volume."
        : "Blue-violet: the end point. Record the final reading.", excess > 0.12 ? "warn" : "ok");
    }
    update();
  }

  function addDrops(n) {
    if (!state.flask) return;
    var got = deliver(n);
    if (got) animateDrop(false);
    afterDelivery();
  }

  function tick(now) {
    if (runTimer === null) return;
    var dt = (now - lastTick) / 1000;
    lastTick = now;
    dropCarry += dt * RUN_RATE;
    var n = Math.floor(dropCarry);
    if (n > 0) {
      dropCarry -= n;
      deliver(n);
      afterDelivery();
    }
    if (runTimer !== null) runTimer = window.requestAnimationFrame(tick);
  }

  function openTap() {
    if (!state.flask) return;
    dropCarry = 0;
    lastTick = performance.now();
    runTimer = window.requestAnimationFrame(tick);
    animateDrop(true);
    setStatus("Tap open: dichromate is running in at 0.5 mL per second. Close it well before the end point.");
    update();
  }

  function stopTap() {
    if (runTimer !== null) window.cancelAnimationFrame(runTimer);
    runTimer = null;
    $("drop").classList.remove("is-running");
  }

  function toggleTap() {
    if (runTimer !== null) {
      stopTap();
      setStatus("Tap closed at " + fmtMl(state.buretteDrops) + " mL.");
      update();
    } else {
      openTap();
    }
  }

  function spotTest() {
    var f = state.flask;
    if (!f) return;
    var c = spotTestColour(f);
    state.wells.push(c);
    if (state.wells.length > 6) state.wells.shift();
    setStatus(c === "blue"
      ? "Spot test at " + addedVolume(f).toFixed(2) + " mL: Turnbull’s blue. Fe²⁺ is still present; keep titrating."
      : "Spot test at " + addedVolume(f).toFixed(2) + " mL: no blue, only a yellow-brown colour. All the Fe²⁺ has been oxidised.", c === "blue" ? "" : "ok");
    update();
  }

  function recordEndPoint() {
    var f = state.flask;
    if (!f || f.addedDrops === 0) return;
    var look = flaskAppearance(f);
    var visible = f.ind > 0 && (f.phos > 0 ? f.addedDrops >= endPointDrops(f.veq) : addedVolume(f) >= EARLY * f.veq);
    if (f.ind > 0 && !visible) {
      setStatus("The solution is still green: the end point has not been reached. Keep adding dichromate.", "warn");
      return;
    }
    var r1 = f.startDrops * DROP;
    var r2 = state.buretteDrops * DROP;
    var row = { r1: r1, r2: r2, vol: Math.round((r2 - r1) * 100) / 100 };
    var rows = f.kind === "std" ? state.std : state.unk;
    rows.push(row);
    state.flask = null;
    state.wells = [];
    var conc = concordant(rows);
    var msg = "Reading " + rows.length + " recorded: " + row.vol.toFixed(2) + " mL. Flask: " + look.text + ". ";
    if (conc) msg += "Three concordant readings, mean " + conc.mean.toFixed(3) + " mL. " + (f.kind === "std" ? "Continue to the unknown solution, or take more readings." : "Calculate the result, or take more readings.");
    else msg += "Prepare a fresh flask and titrate again until three readings agree within 0.1 mL.";
    setStatus(msg, conc ? "ok" : "");
    update();
  }

  function next() {
    var s = state;
    if (s.step === 4) {
      var c = concordant(s.std);
      if (!c) return;
      s.nDichrMeasured = s.nStd * ALIQUOT / c.mean;
      s.step = 5;
      s.flask = null;
      setStatus("N(K₂Cr₂O₇) = " + s.nStd.toFixed(5) + " × 10 / " + c.mean.toFixed(3) + " = " + s.nDichrMeasured.toFixed(5) +
        " N. Now titrate 10 mL portions of the unknown Mohr’s salt solution.", "ok");
    } else if (s.step === 5) {
      var u = concordant(s.unk);
      if (!u) return;
      s.nUnkMeasured = s.nDichrMeasured * u.mean / ALIQUOT;
      s.step = 6;
      s.flask = null;
      setStatus("N(unknown) = " + s.nDichrMeasured.toFixed(5) + " × " + u.mean.toFixed(3) + " / 10 = " + s.nUnkMeasured.toFixed(5) +
        " N, strength = N × 392.14 = " + (s.nUnkMeasured * MOLAR_MASS).toFixed(3) + " g L⁻¹.", "ok");
    }
    update();
  }

  function download() {
    var s = state;
    var rows = [["Redox titration: Mohr's salt against potassium dichromate"], [],
      ["Weighing", "w1 (g)", "w2 (g)", "w3 (g)", "w2 - w3 (g)", "Strength (g/L)", "N standard"],
      ["", s.w1 !== null ? s.w1.toFixed(4) : "", s.w2 !== null ? s.w2.toFixed(4) : "", s.w3 !== null ? s.w3.toFixed(4) : "",
        s.w3 !== null ? (s.w2 - s.w3).toFixed(4) : "", s.w3 !== null ? ((s.w2 - s.w3) * 10).toFixed(3) : "", s.nStd !== null ? s.nStd.toFixed(5) : ""], []];
    [["Table 1. Standardisation of K2Cr2O7 (10 mL standard Mohr's salt)", s.std], ["Table 2. Unknown Mohr's salt (10 mL)", s.unk]].forEach(function (t) {
      var conc = concordant(t[1]);
      rows.push([t[0]]);
      rows.push(["S. no.", "R1 (mL)", "R2 (mL)", "Volume (mL)", "Concordant"]);
      t[1].forEach(function (r, i) {
        rows.push([i + 1, r.r1.toFixed(2), r.r2.toFixed(2), r.vol.toFixed(2), conc && conc.rows.indexOf(i) !== -1 ? "yes" : ""]);
      });
      if (conc) rows.push(["Mean of concordant readings (mL)", conc.mean.toFixed(3)]);
      rows.push([]);
    });
    rows.push(["N K2Cr2O7", s.nDichrMeasured !== null ? s.nDichrMeasured.toFixed(5) : ""]);
    rows.push(["N unknown Mohr's salt", s.nUnkMeasured !== null ? s.nUnkMeasured.toFixed(5) : ""]);
    rows.push(["Strength of unknown (g/L)", s.nUnkMeasured !== null ? (s.nUnkMeasured * MOLAR_MASS).toFixed(3) : ""]);
    V.downloadCSV("redox-titration.csv", rows);
  }

  function clearRows(kind) {
    if (kind === "std") state.std = []; else state.unk = [];
    setStatus("Readings cleared. Prepare a fresh flask and titrate again.");
    update();
  }

  function reset() {
    stopTap();
    state = freshState();
    $("acid").value = "10";
    $("ind").value = "2";
    $("phos").value = "2";
    setStatus("New solutions made up. Start by weighing the empty bottle.");
    update();
  }

  /* ---------- Wiring ---------- */
  buildScale();
  $("act-w1").addEventListener("click", recordW1);
  $("act-add").addEventListener("click", addSalt);
  $("act-remove").addEventListener("click", removeSalt);
  $("act-weigh").addEventListener("click", weighSalt);
  $("act-w2").addEventListener("click", recordW2);
  $("act-transfer").addEventListener("click", transfer);
  $("act-w3").addEventListener("click", recordW3);
  $("act-makeup").addEventListener("click", makeUp);
  $("act-prepare").addEventListener("click", prepareFlask);
  $("act-fill").addEventListener("click", refill);
  Array.prototype.forEach.call(document.querySelectorAll("[data-drops]"), function (b) {
    b.addEventListener("click", function () { addDrops(Number(b.getAttribute("data-drops"))); });
  });
  $("act-tap").addEventListener("click", toggleTap);
  $("act-spot").addEventListener("click", spotTest);
  $("act-record").addEventListener("click", recordEndPoint);
  $("act-next").addEventListener("click", next);
  $("download").addEventListener("click", download);
  $("clear-std").addEventListener("click", function () { clearRows("std"); });
  $("clear-unk").addEventListener("click", function () { clearRows("unk"); });
  $("reset").addEventListener("click", reset);

  // Expose the pure chemistry for checking from the console.
  V.redox = {
    normalityFromMass: normalityFromMass,
    equivalenceVolume: equivalenceVolume,
    endPointDrops: endPointDrops,
    concordant: concordant
  };

  state = freshState();
  setStatus("Start by weighing the empty bottle.");
  update();
})();
