/*
 * Casting bench: casting a plastic impression of a shoe print in plaster
 * of Paris.
 *
 * The model is qualitative. It keeps three numbers between 0 and 1 for the
 * finished cast - how much tread detail it holds, how complete its edges
 * are and how strong it is - and lowers them for the mistakes a student
 * can actually make at the bench:
 *   - no boundary: the paste spreads over the sand and the cast has no
 *     clean edge;
 *   - too little fixative: loose grains are washed into the paste and the
 *     fine tread marks are lost;
 *   - too much water: a weak, fragile cast; too little: a stiff paste that
 *     traps air and does not reach into the tread;
 *   - lumps (no stirring): air pockets in the casting surface;
 *   - pouring straight onto the print: the impression itself is damaged;
 *   - lifting before the plaster has set: the cast cracks;
 *   - cleaning before it has hardened: detail is brushed away.
 * The numbers are illustrative; they are not measurements of a real cast.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var STEPS = [
    {
      id: "frame",
      title: "Document the print and build a boundary",
      button: "Build the boundary",
      text: "Photograph and measure the print first. Then build a slightly raised boundary of soil or a frame around it, so the paste cannot flow away.",
      facts: [["Material", "Soil ridge or a wooden frame"], ["Amount", "About 2 cm high, clear of the print"], ["Time", "–"]],
      material: "Boundary frame"
    },
    {
      id: "fix",
      title: "Spray the fixative",
      button: "Spray the fixative",
      text: "Spray dust hardener or hair spray into the print from above, in short passes, and let it dry. The fixative binds the loose grains so the print survives the pour.",
      facts: [["Material", "Dust hardener or hair spray"], ["Amount", "A light, even coat"], ["Time", "About 5 min to dry"]],
      material: "Fixative spray",
      time: { min: 0, max: 10, step: 1, value: 5, unit: "min", label: "Drying time", hint: "Recommended: about 5 min. Try 0 to 2 min to see what happens." }
    },
    {
      id: "mix",
      title: "Mix the plaster of Paris",
      button: "Mix the plaster",
      text: "Add the water to the plaster slowly and stir. Aim for a paste as thick as thin cream: thick enough to hold detail, thin enough to flow into the tread.",
      facts: [["Material", "Plaster of Paris"], ["Amount", "About 500 g for one shoe print"], ["Time", "Mix for 1 to 2 min"]],
      material: "Plaster of Paris, 500 g"
    },
    {
      id: "pour",
      title: "Pour the plaster",
      button: "Pour the plaster",
      text: "Pour from one end of the print, over a spatula or your gloved hand, and let the paste flow across the impression until it is covered to about 2 cm above the sand.",
      facts: [["Material", "Mixed plaster"], ["Amount", "Until 2 cm above the sand"], ["Time", "Pour over about 1 min"]],
      material: "Mixed plaster"
    },
    {
      id: "set",
      title: "Let it set, then lift",
      button: "Lift the cast",
      text: "Leave the cast undisturbed while it sets. The plaster warms as it hardens. Then lift it with the soil still on it and lay it in a cardboard box.",
      facts: [["Material", "–"], ["Amount", "–"], ["Time", "2 to 3 h before lifting"]],
      material: "–",
      time: { min: 0, max: 6, step: 0.5, value: 2.5, unit: "h", label: "Setting time", hint: "Recommended: 2 to 3 h. Lift at 1 h to see what happens." }
    },
    {
      id: "cure",
      title: "Harden in a box, then rinse",
      button: "Rinse the cast",
      text: "Leave the cast in the box to harden, then rinse the soil off under a gentle stream of water.",
      facts: [["Material", "Water"], ["Amount", "Gentle stream"], ["Time", "72 h in the box first"]],
      material: "Water rinse",
      time: { min: 0, max: 96, step: 12, value: 72, unit: "h", label: "Hardening before cleaning", hint: "Recommended: 72 h. Rinse at 12 h to see what happens." }
    },
    {
      id: "examine",
      title: "Examine the cast",
      button: "Examine the cast",
      text: "Compare the cast with your photographs of the print: the tread pattern, the outline and any wear marks are what the analyst will work from.",
      facts: [["Material", "–"], ["Amount", "–"], ["Time", "–"]],
      material: "–"
    }
  ];

  var state;
  var busy = false;
  var reduce = V.prefersReducedMotion();

  function freshState() {
    return {
      step: 0,
      frame: null,
      fixTime: null,
      ratio: null,
      stirred: null,
      pour: null,
      setTime: null,
      cureTime: null,
      log: [],
      skipped: {},
      flags: {},
      last: "None",
      examined: false,
      score: null
    };
  }

  /* ---------- Drawing ---------- */
  function rng(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function line(parent, x1, y1, x2, y2) {
    var el = document.createElementNS(SVG_NS, "line");
    el.setAttribute("x1", x1.toFixed(1));
    el.setAttribute("y1", y1.toFixed(1));
    el.setAttribute("x2", x2.toFixed(1));
    el.setAttribute("y2", y2.toFixed(1));
    parent.appendChild(el);
    return el;
  }

  function circle(parent, cx, cy, r, cls) {
    var el = document.createElementNS(SVG_NS, "circle");
    el.setAttribute("cx", cx.toFixed(1));
    el.setAttribute("cy", cy.toFixed(1));
    el.setAttribute("r", r.toFixed(1));
    if (cls) el.setAttribute("class", cls);
    parent.appendChild(el);
    return el;
  }

  function drawTread(group) {
    group.textContent = "";
    var y;
    for (y = 40; y < 128; y += 11) line(group, 72, y, 168, y + 2);
    for (y = 150; y < 268; y += 10) line(group, 66, y, 174, y - 2);
    line(group, 120, 130, 120, 150);
  }

  function drawGrains() {
    var g = $("grains");
    g.textContent = "";
    var rand = rng(4711);
    for (var i = 0; i < 70; i++) {
      circle(g, 10 + rand() * 220, 10 + rand() * 280, 1 + rand() * 1.6);
    }
  }

  function drawLumps(on) {
    var g = $("lumps");
    g.textContent = "";
    if (!on) return;
    var rand = rng(991);
    for (var i = 0; i < 7; i++) {
      circle(g, 160 + rand() * 48, 30 + rand() * 12, 1.8 + rand() * 1.6);
    }
  }

  /* ---------- Model ---------- */
  function clamp01(v) { return Math.max(0, Math.min(1, v)); }

  function consistency(ratio) {
    if (ratio < 45) return "stiff, almost crumbly";
    if (ratio < 55) return "stiff: hard to pour";
    if (ratio <= 75) return "thick but pourable";
    if (ratio <= 85) return "runny";
    return "watery";
  }

  function score() {
    var detail = 1;
    var edges = 1;
    var strength = 1;
    var notes = [];

    if (state.frame === false) {
      edges *= 0.3;
      detail *= 0.85;
      notes.push("With no boundary the paste ran out over the sand, so the cast is thin and its outline is ragged.");
    }

    var fix = state.fixTime === null ? 0 : state.fixTime;
    if (fix < 5) {
      var loose = (5 - fix) / 5;
      detail *= 1 - 0.5 * loose;
      notes.push(fix === 0
        ? "Without fixative the sand grains were washed into the paste and the fine tread marks are blurred."
        : "The fixative had only " + fix + " min to dry, so some grains lifted into the paste and the tread is blurred.");
    }

    if (state.ratio === null) {
      detail = 0;
      edges = 0;
      strength = 0;
      notes.push("No plaster was mixed, so there is nothing to cast with.");
    } else {
      var r = state.ratio;
      if (r < 55) {
        var thick = (55 - r) / 20;
        detail *= 1 - 0.45 * thick;
        strength *= 1 - 0.2 * thick;
        notes.push("At " + r + " mL of water per 100 g the paste was too stiff to reach into the tread, and it trapped air.");
      } else if (r > 75) {
        var thin = Math.min(1, (r - 75) / 25);
        detail *= 1 - 0.3 * thin;
        strength *= 1 - 0.65 * thin;
        notes.push("At " + r + " mL of water per 100 g the paste was too thin: the cast is weak and crumbles at the edges.");
      }
      if (state.stirred === false) {
        detail *= 0.72;
        state.flags.pockets = true;
        notes.push("Lumps of dry plaster left air pockets in the casting surface.");
      }
    }

    if (state.pour === "direct") {
      detail *= 0.5;
      state.flags.damaged = true;
      notes.push("Pouring straight onto the print drove the paste into the sand and damaged the impression.");
    } else if (state.pour === null) {
      detail = 0;
      edges = 0;
      strength = 0;
    }

    var set = state.setTime === null ? 0 : state.setTime;
    if (set < 2) {
      var early = (2 - set) / 2;
      strength *= 1 - 0.85 * early;
      if (set < 1.5) state.flags.cracked = true;
      notes.push("The cast was lifted after " + fmtTime(set, "h") + ", before the plaster had set, so it broke as it came up.");
    }

    var cure = state.cureTime === null ? 0 : state.cureTime;
    if (cure < 72) {
      var soon = (72 - cure) / 72;
      detail *= 1 - 0.5 * soon;
      state.flags.worn = true;
      notes.push("Rinsing after only " + fmtTime(cure, "h") + " brushed soft plaster, and some of the detail, off the surface.");
    }

    var overall = 0.5 * detail + 0.25 * edges + 0.25 * strength;
    return {
      detail: clamp01(detail),
      edges: clamp01(edges),
      strength: clamp01(strength),
      overall: clamp01(overall),
      notes: notes
    };
  }

  function word(v) {
    if (v >= 0.85) return "Excellent";
    if (v >= 0.65) return "Good";
    if (v >= 0.4) return "Poor";
    if (v > 0.05) return "Very poor";
    return "None";
  }

  function fmtTime(v, unit) {
    return V.fmt(v, 2) + " " + unit;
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
      if (i < state.step || (state.examined && i === state.step)) {
        st = state.skipped[i] ? "skipped" : state.flags["warn" + i] ? "warn" : "done";
      } else if (i === state.step) {
        st = "current";
      } else {
        st = "todo";
      }
      li.setAttribute("data-state", st);
      if (i === state.step && !state.examined) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function renderFacts(step) {
    var dl = $("card-facts");
    dl.textContent = "";
    step.facts.forEach(function (pair) {
      var dt = document.createElement("dt");
      dt.textContent = pair[0];
      var dd = document.createElement("dd");
      dd.textContent = pair[1];
      dl.appendChild(dt);
      dl.appendChild(dd);
    });
  }

  function renderCard() {
    var done = state.examined;
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Casting complete" : step.title;
    $("card-text").textContent = done
      ? "Read the result below, or start a new print to try different times and a different mix."
      : step.text;
    renderFacts(done ? { facts: [["Material", "–"], ["Amount", "–"], ["Time", "–"]] } : step);

    var hasTime = !done && !!step.time;
    $("f-time").hidden = !hasTime;
    if (hasTime) {
      var input = $("time");
      input.min = step.time.min;
      input.max = step.time.max;
      input.step = step.time.step;
      input.value = step.time.value;
      $("time-label").textContent = step.time.label;
      $("time-hint").textContent = step.time.hint;
      $("time-out").textContent = fmtTime(step.time.value, step.time.unit);
      $("scale-min").textContent = fmtTime(step.time.min, step.time.unit);
      $("scale-mid").textContent = fmtTime((step.time.min + step.time.max) / 2, step.time.unit);
      $("scale-max").textContent = fmtTime(step.time.max, step.time.unit);
      V.syncRange(input);
    }
    $("f-mix").hidden = done || step.id !== "mix";
    $("f-pour").hidden = done || step.id !== "pour";

    $("apply").textContent = done ? "Examined" : step.button;
    $("apply").disabled = done || busy;
    $("skip").hidden = done || step.id === "examine";
    $("skip").disabled = busy;
    $("time").disabled = busy;
    $("ratio").disabled = busy;
    $("stir").disabled = busy;
    $("reset").disabled = busy;

    $("ro-step").textContent = done ? "Complete" : state.step + 1 + " of " + STEPS.length;
    $("ro-last").textContent = state.last;
    $("ro-score").textContent = state.score ? word(state.score.overall) : "–";
    $("stage-note").textContent = done
      ? "Cast lifted, cleaned and examined"
      : state.step === 0
        ? "Fresh shoe print in sand"
        : "After: " + state.last.toLowerCase();
  }

  function paint() {
    var cast = $("cast");
    var plaster = $("pour-fill");

    $("frame").classList.toggle("is-on", state.frame === true);
    $("posts").classList.toggle("is-on", state.frame === true);

    var mist = $("mist");
    mist.classList.toggle("is-on", state.fixTime !== null && state.fixTime >= 5);
    mist.classList.toggle("is-wet", state.fixTime !== null && state.fixTime > 0 && state.fixTime < 5);
    $("fixline").classList.toggle("is-on", state.fixTime !== null && state.fixTime > 0);

    $("bowl").classList.toggle("is-on", state.ratio !== null);
    drawLumps(state.stirred === false);

    var poured = state.pour !== null && state.pour !== undefined && state.step > 3;
    cast.classList.toggle("is-poured", poured && state.setTime === null);
    cast.classList.toggle("is-lifted", state.setTime !== null);
    plaster.classList.toggle("is-on", poured);
    plaster.classList.toggle("is-lifted", state.setTime !== null);
    plaster.classList.toggle("is-spread", poured && state.frame === false);
    $("spill").classList.toggle("is-on", poured && state.frame === false);

    var tread = $("cast-tread");
    if (state.examined && state.score) {
      drawTread(tread);
      var keep = state.score.detail;
      Array.prototype.forEach.call(tread.children, function (el, i) {
        el.style.opacity = (i % 7) / 7 < keep ? "1" : "0.08";
      });
      drawFlaws();
      $("cast-crack").setAttribute("d", state.flags.cracked ? "M78 120l24 34-14 30 20 36" : "");
      $("cast-body").style.opacity = state.score.edges < 0.5 ? "0.75" : "1";
    } else {
      tread.textContent = "";
      $("cast-flaws").textContent = "";
      $("cast-crack").setAttribute("d", "");
      $("cast-body").style.opacity = "1";
    }

    $("tray-cap").textContent = state.examined
      ? "The lifted cast, cleaned"
      : state.setTime !== null
        ? "Cast lifted out of the sand"
        : state.pour && state.step > 3
          ? "Plaster poured into the print"
          : "Print in sand, seen from above";
    $("section-cap").textContent = state.setTime !== null
      ? "Cast raised out of the impression"
      : "Cross-section through the print";
  }

  function drawFlaws() {
    var g = $("cast-flaws");
    g.textContent = "";
    var rand = rng(2026);
    var i;
    if (state.flags.pockets) {
      for (i = 0; i < 14; i++) {
        circle(g, 70 + rand() * 100, 40 + rand() * 220, 2 + rand() * 4, "cast__flaw");
      }
    }
    if (state.flags.worn) {
      for (i = 0; i < 6; i++) {
        circle(g, 70 + rand() * 100, 40 + rand() * 220, 10 + rand() * 14, "cast__wear");
      }
    }
    if (state.score && state.score.edges < 0.5) {
      for (i = 0; i < 10; i++) {
        circle(g, 60 + rand() * 120, 24 + rand() * 250, 8 + rand() * 10, "cast__edge");
      }
    }
  }

  function renderLog() {
    var body = $("log-body");
    body.textContent = "";
    if (!state.log.length) {
      var tr = document.createElement("tr");
      var td = document.createElement("td");
      td.colSpan = 5;
      td.className = "t-left";
      var hint = document.createElement("span");
      hint.className = "field__hint";
      hint.textContent = "No steps performed yet.";
      td.appendChild(hint);
      tr.appendChild(td);
      body.appendChild(tr);
      $("download").disabled = true;
      return;
    }
    state.log.forEach(function (e) {
      var tr = document.createElement("tr");
      [e.n, e.step, e.material, e.time, e.effect].forEach(function (v, i) {
        var td = document.createElement("td");
        td.textContent = v;
        if (i === 1 || i === 2 || i === 4) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("download").disabled = false;
  }

  function addLog(stepName, material, time, effect) {
    state.log.push({ n: state.log.length + 1, step: stepName, material: material, time: time, effect: effect });
    renderLog();
  }

  function render() {
    renderSteps();
    renderCard();
    paint();
  }

  /* ---------- Timed steps ---------- */
  function runTimer(label, value, unit, done) {
    var timer = $("timer");
    var fill = $("timer-fill");
    timer.hidden = false;
    $("timer-label").textContent = label;

    if (reduce || value === 0) {
      fill.style.width = "100%";
      $("timer-time").textContent = fmtTime(value, unit) + " of " + fmtTime(value, unit);
      done();
      return;
    }
    var duration = 1100;
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      fill.style.width = (p * 100).toFixed(1) + "%";
      $("timer-time").textContent = fmtTime(Math.round(p * value * 2) / 2, unit) + " of " + fmtTime(value, unit);
      if (p < 1) window.requestAnimationFrame(frame);
      else done();
    }
    window.requestAnimationFrame(frame);
  }

  function finish(message, tone) {
    busy = false;
    render();
    setStatus(message, tone);
  }

  /* ---------- Steps ---------- */
  function apply() {
    if (busy || state.examined) return;
    var step = STEPS[state.step];
    var i = state.step;

    if (step.id === "frame") {
      state.frame = true;
      state.last = "Boundary built";
      addLog(step.title, step.material, "–", "The print is photographed and enclosed; the paste cannot run away.");
      state.step += 1;
      render();
      setStatus("Boundary in place. Next, fix the print with spray.", "ok");
      return;
    }

    if (step.id === "mix") {
      var ratio = Number($("ratio").value);
      var stirred = $("stir").checked;
      state.ratio = ratio;
      state.stirred = stirred;
      state.last = "Plaster mixed";
      if (ratio < 55 || ratio > 75 || !stirred) state.flags["warn" + i] = true;
      var effect = "Paste is " + consistency(ratio) + (stirred ? ", smooth and lump-free." : ", with lumps of dry plaster in it.");
      addLog(step.title, "Plaster of Paris 500 g + " + Math.round(ratio * 5) + " mL water", "1 to 2 min", effect);
      state.step += 1;
      render();
      setStatus(effect, ratio >= 55 && ratio <= 75 && stirred ? "ok" : "warn");
      return;
    }

    if (step.id === "pour") {
      var how = document.querySelector('input[name="pour"]:checked').value;
      state.pour = how;
      state.last = "Plaster poured";
      if (how === "direct") state.flags["warn" + i] = true;
      busy = true;
      renderCard();
      var stream = $("stream");
      stream.classList.remove("is-on");
      void stream.getBoundingClientRect();
      if (!reduce) stream.classList.add("is-on");
      window.setTimeout(function () {
        var eff = how === "side"
          ? "The paste flows across the print and fills the tread without disturbing it."
          : "The paste lands straight on the impression and pushes the sand out of shape.";
        addLog(step.title, step.material, "About 1 min", eff);
        state.step += 1;
        finish(eff, how === "side" ? "ok" : "warn");
      }, reduce ? 0 : 1200);
      return;
    }

    if (step.id === "examine") {
      state.examined = true;
      state.last = "Cast examined";
      state.score = score();
      addLog(step.title, "–", "–", "Detail retained: " + word(state.score.detail).toLowerCase() + "; overall " + word(state.score.overall).toLowerCase() + ".");
      showResult();
      render();
      setStatus("");
      return;
    }

    // Timed steps: fix, set, cure
    var t = Number($("time").value);
    busy = true;
    renderCard();
    setStatus("");
    runTimer(step.time.label, t, step.time.unit, function () {
      var effect = "";
      if (step.id === "fix") {
        state.fixTime = t;
        state.last = "Fixative sprayed";
        effect = t >= 5
          ? "The surface grains are bound; the print holds its shape when touched."
          : t === 0
            ? "No drying time: the spray is still wet and the grains are loose."
            : "Only " + t + " min: the surface is still soft in places.";
      } else if (step.id === "set") {
        state.setTime = t;
        state.last = "Cast lifted";
        effect = t >= 2
          ? "The plaster is hard and warm; the cast lifts in one piece."
          : "The plaster is still soft; the cast bends and breaks as it is lifted.";
      } else if (step.id === "cure") {
        state.cureTime = t;
        state.last = "Cast rinsed";
        effect = t >= 72
          ? "The soil rinses off cleanly and the tread pattern stands out."
          : "The surface is still soft, and soil and plaster come away together.";
      }
      if (/Only|No drying|still soft/.test(effect)) state.flags["warn" + i] = true;
      addLog(step.title, step.material, fmtTime(t, step.time.unit), effect);
      state.step += 1;
      finish(effect, /Only|No drying|still soft/.test(effect) ? "warn" : "ok");
    });
  }

  function skip() {
    if (busy || state.examined) return;
    var step = STEPS[state.step];
    if (step.id === "examine") return;
    state.skipped[state.step] = true;
    var effect = "";
    switch (step.id) {
      case "frame":
        state.frame = false;
        effect = "No boundary: the paste will spread over the sand instead of filling the print.";
        break;
      case "fix":
        state.fixTime = 0;
        effect = "No fixative: the grains are loose and will wash into the paste.";
        break;
      case "mix":
        state.ratio = null;
        state.stirred = null;
        effect = "No plaster mixed: there is nothing to pour.";
        break;
      case "pour":
        state.pour = null;
        effect = "Nothing poured: there will be no cast.";
        break;
      case "set":
        state.setTime = 0;
        effect = "The cast is pulled straight out of the wet plaster and falls apart.";
        break;
      case "cure":
        state.cureTime = 0;
        effect = "The cast is scrubbed clean at once, while the plaster is still soft.";
        break;
    }
    state.last = "Skipped " + step.title.toLowerCase();
    addLog("Skipped: " + step.title, "–", "–", effect);
    state.step += 1;
    render();
    setStatus(effect, "warn");
  }

  /* ---------- Result ---------- */
  function showResult() {
    var s = state.score;
    $("summary").hidden = false;
    $("sum-detail").textContent = word(s.detail);
    $("sum-edges").textContent = word(s.edges);
    $("sum-strength").textContent = word(s.strength);
    $("sum-overall").textContent = word(s.overall);

    var verdict = $("verdict");
    verdict.className = "verdict";
    verdict.textContent = "";
    var title;
    var tone = null;
    if (s.overall >= 0.85) {
      title = "A cast fit for the record";
    } else if (s.overall >= 0.6) {
      title = "A usable cast, with some detail lost";
      tone = "warn";
    } else if (s.overall > 0.1) {
      title = "The cast would not stand up as evidence";
      tone = "warn";
    } else {
      title = "No usable cast was made";
      tone = "error";
    }
    if (tone) verdict.setAttribute("data-tone", tone);
    else verdict.removeAttribute("data-tone");

    var strong = document.createElement("strong");
    strong.textContent = title;
    verdict.appendChild(strong);
    var span = document.createElement("span");
    span.textContent = s.notes.length
      ? s.notes.join(" ")
      : "Every step was done within the recommended range: the tread pattern, the outline and the strength of the cast are all preserved.";
    verdict.appendChild(span);
  }

  function clearResult() {
    var verdict = $("verdict");
    verdict.className = "sim-empty";
    verdict.removeAttribute("data-tone");
    verdict.textContent = "Finish the procedure and examine the cast to see how much detail it kept.";
    $("summary").hidden = true;
  }

  function download() {
    if (!state.log.length) return;
    var rows = [["S. no.", "Step", "Material and amount", "Time", "What you see"]];
    state.log.forEach(function (e) {
      rows.push([e.n, e.step, e.material, e.time, e.effect]);
    });
    if (state.score) {
      rows.push([]);
      rows.push(["Detail retained", word(state.score.detail)]);
      rows.push(["Edges", word(state.score.edges)]);
      rows.push(["Strength", word(state.score.strength)]);
      rows.push(["Overall", word(state.score.overall)]);
    }
    V.downloadCSV("plastic-impression-record.csv", rows);
  }

  function reset() {
    if (busy) return;
    state = freshState();
    $("timer").hidden = true;
    $("timer-fill").style.width = "0";
    $("stream").classList.remove("is-on");
    $("ratio").value = 65;
    $("ratio-out").textContent = "65 mL";
    $("ratio-word").textContent = consistency(65);
    V.syncRange($("ratio"));
    $("stir").checked = true;
    document.querySelector('input[name="pour"][value="side"]').checked = true;
    clearResult();
    drawTread($("tread"));
    renderLog();
    render();
    setStatus("New print in sand. Start by documenting it and building a boundary.");
  }

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", apply);
  $("skip").addEventListener("click", skip);
  $("reset").addEventListener("click", reset);
  $("download").addEventListener("click", download);
  $("time").addEventListener("input", function (e) {
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    var unit = step.time ? step.time.unit : "";
    $("time-out").textContent = fmtTime(Number(e.target.value), unit);
  });
  $("ratio").addEventListener("input", function (e) {
    var v = Number(e.target.value);
    $("ratio-out").textContent = v + " mL";
    $("ratio-word").textContent = consistency(v);
  });
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
    reduce = mq.matches;
  });

  drawGrains();
  state = freshState();
  drawTread($("tread"));
  renderLog();
  render();
  setStatus("Start by documenting the print and building a boundary around it.");
})();
