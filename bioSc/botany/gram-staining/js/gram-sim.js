/*
 * Gram staining simulation.
 *
 * The smear goes through the six steps of the procedure. A small model
 * tracks how much crystal violet each kind of cell holds (0 to 1) and how
 * much safranin it has taken up, and colours the cells in the microscope
 * field from those two numbers.
 *
 * The model is qualitative, built on the standard behaviour of the stain:
 *   - crystal violet stains every cell (full colour after about 30 s);
 *   - iodine forms the crystal violet-iodine complex (complete after ~30 s);
 *   - 95% ethanol washes the stain out of Gram-negative cells within a few
 *     seconds; Gram-positive cells hold the complex for about 30 s and then
 *     start to lose it (over-decolourisation). Without iodine, Gram-positive
 *     cells also lose the stain quickly;
 *   - safranin colours any cell that has lost the crystal violet pink;
 *   - if the smear is not heat-fixed, many cells wash off at the first rinse.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var ORGANISMS = {
    saureus: { name: "Staphylococcus aureus", short: "S. aureus", gram: "pos", shape: "Cocci in grape-like clusters", kind: "cocci" },
    bsubtilis: { name: "Bacillus subtilis", short: "B. subtilis", gram: "pos", shape: "Rods, single or in short chains", kind: "chains" },
    ecoli: { name: "Escherichia coli", short: "E. coli", gram: "neg", shape: "Short rods, single", kind: "rods" }
  };

  var SAMPLES = {
    mixed: { label: "Mixed smear", orgs: ["saureus", "ecoli"] },
    saureus: { label: "S. aureus", species: true, orgs: ["saureus"] },
    bsubtilis: { label: "B. subtilis", species: true, orgs: ["bsubtilis"] },
    ecoli: { label: "E. coli", species: true, orgs: ["ecoli"] }
  };

  var STEPS = [
    {
      id: "fix", title: "Heat-fix the smear", button: "Heat-fix the smear",
      text: "Pass the air-dried slide, smear side up, through the flame two or three times so the cells stick to the glass."
    },
    {
      id: "cv", title: "Primary stain: crystal violet", button: "Apply crystal violet", reagent: "Crystal violet",
      text: "Flood the smear with crystal violet, then rinse gently with water.",
      time: { min: 10, max: 120, step: 5, value: 60, hint: "Recommended: 60 s." }, color: "#5b2a86"
    },
    {
      id: "iodine", title: "Mordant: Gram’s iodine", button: "Apply Gram’s iodine", reagent: "Gram’s iodine",
      text: "Flood the smear with Gram’s iodine, then rinse gently with water.",
      time: { min: 10, max: 120, step: 5, value: 60, hint: "Recommended: 60 s." }, color: "#8a5a12"
    },
    {
      id: "decol", title: "Decolourise: 95% ethanol", button: "Decolourise", reagent: "95% ethanol",
      text: "Add ethanol drop by drop until the run-off is nearly colourless, then rinse with water at once. This step decides the result.",
      time: { min: 0, max: 90, step: 1, value: 15, hint: "Recommended: 10 to 20 s. Try 3 s or 60 s to see what goes wrong." }, color: "#cfe3ea"
    },
    {
      id: "saf", title: "Counterstain: safranin", button: "Apply safranin", reagent: "Safranin",
      text: "Flood the smear with safranin, then rinse gently with water.",
      time: { min: 10, max: 120, step: 5, value: 60, hint: "Recommended: 60 s." }, color: "#c8416a"
    },
    {
      id: "observe", title: "Blot dry and observe", button: "Observe under oil immersion",
      text: "Blot the slide dry without rubbing, add a drop of immersion oil and examine it under the 100× objective."
    }
  ];

  var COLORS = {
    blank: [226, 219, 207],
    pink: [208, 84, 122],
    purple: [76, 40, 124]
  };

  var state;
  var busy = false;
  var reduce = V.prefersReducedMotion();

  function freshState(sample) {
    return {
      sample: sample,
      step: 0,
      fixed: null,
      washed: false,
      cv: { pos: 0, neg: 0 },
      iodine: 0,
      saf: 0,
      skipped: {},
      log: [],
      observed: false,
      last: "None"
    };
  }

  /* ---------- Cells ---------- */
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

  function drawCells() {
    var group = $("cells");
    group.innerHTML = "";
    var orgs = SAMPLES[state.sample].orgs;
    var rand = rng(orgs.join("").length * 7919 + 17);
    var placed = [];
    var mixed = orgs.length > 1;

    function free(x, y, r) {
      if (Math.hypot(x, y) > 128 - r) return false;
      for (var i = 0; i < placed.length; i++) {
        if (Math.hypot(x - placed[i][0], y - placed[i][1]) < r + placed[i][2]) return false;
      }
      return true;
    }

    function spot(r) {
      for (var tries = 0; tries < 400; tries++) {
        var x = (rand() * 2 - 1) * 128;
        var y = (rand() * 2 - 1) * 128;
        if (free(x, y, r)) {
          placed.push([x, y, r]);
          return [x, y];
        }
      }
      return null;
    }

    function rod(org, x, y, len, wid, ang) {
      var el = document.createElementNS(SVG_NS, "rect");
      el.setAttribute("class", "cell");
      el.setAttribute("x", (-len / 2).toFixed(1));
      el.setAttribute("y", (-wid / 2).toFixed(1));
      el.setAttribute("width", len.toFixed(1));
      el.setAttribute("height", wid.toFixed(1));
      el.setAttribute("rx", (wid / 2).toFixed(1));
      el.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + ang.toFixed(0) + ")");
      el.setAttribute("data-org", org);
      group.appendChild(el);
    }

    function coccus(org, x, y, r) {
      var el = document.createElementNS(SVG_NS, "circle");
      el.setAttribute("class", "cell");
      el.setAttribute("cx", x.toFixed(1));
      el.setAttribute("cy", y.toFixed(1));
      el.setAttribute("r", r.toFixed(1));
      el.setAttribute("data-org", org);
      group.appendChild(el);
    }

    orgs.forEach(function (key) {
      var kind = ORGANISMS[key].kind;
      var i, p;
      if (kind === "cocci") {
        var clusters = mixed ? 7 : 11;
        for (i = 0; i < clusters; i++) {
          p = spot(17);
          if (!p) continue;
          var n = 6 + Math.floor(rand() * 5);
          for (var k = 0; k < n; k++) {
            var a = rand() * Math.PI * 2;
            var d = k === 0 ? 0 : 6 + rand() * 7;
            coccus(key, p[0] + Math.cos(a) * d, p[1] + Math.sin(a) * d, 5.2);
          }
        }
      } else if (kind === "rods") {
        var rods = mixed ? 24 : 38;
        for (i = 0; i < rods; i++) {
          p = spot(11);
          if (p) rod(key, p[0], p[1], 18 + rand() * 5, 8, rand() * 180);
        }
      } else {
        var chains = 14;
        for (i = 0; i < chains; i++) {
          var count = 2 + Math.floor(rand() * 3);
          var len = 25;
          p = spot(12 + count * 6);
          if (!p) continue;
          var ang = rand() * Math.PI;
          for (var j = 0; j < count; j++) {
            var off = (j - (count - 1) / 2) * (len + 2);
            rod(key, p[0] + Math.cos(ang) * off, p[1] + Math.sin(ang) * off, len, 9, (ang * 180) / Math.PI);
          }
        }
      }
    });
  }

  /* ---------- Colour model ---------- */
  function mix(a, b, t) {
    return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); });
  }

  function cellColor(gram) {
    var base = mix(COLORS.blank, COLORS.pink, state.saf);
    return mix(base, COLORS.purple, state.cv[gram]);
  }

  function rgb(c) {
    return "rgb(" + c.join(",") + ")";
  }

  function category(gram) {
    var cv = state.cv[gram];
    if (cv > 0.6) return "purple";
    if (cv < 0.25) return state.saf > 0.5 ? "pink" : "colourless";
    return "purple-pink";
  }

  var CATEGORY_TEXT = {
    purple: "Purple",
    pink: "Pink",
    colourless: "Almost colourless",
    "purple-pink": "Mixed purple and pink"
  };

  function reactionFor(cat) {
    if (cat === "purple") return "Gram-positive";
    if (cat === "pink") return "Gram-negative";
    return "Cannot be read";
  }

  function paint() {
    var orgs = SAMPLES[state.sample].orgs;
    var cells = $("cells").querySelectorAll(".cell");
    Array.prototype.forEach.call(cells, function (cell, index) {
      var org = ORGANISMS[cell.getAttribute("data-org")];
      var c = cellColor(org.gram);
      cell.style.fill = rgb(c);
      cell.style.stroke = rgb(mix(c, [40, 30, 30], 0.25));
      // Unfixed smears lose roughly three cells in five at the first rinse.
      cell.style.opacity = state.washed && index % 5 < 3 ? "0" : "1";
    });
    var avg = orgs
      .map(function (k) { return cellColor(ORGANISMS[k].gram); })
      .reduce(function (acc, c) { return [acc[0] + c[0], acc[1] + c[1], acc[2] + c[2]]; }, [0, 0, 0])
      .map(function (v) { return Math.round(v / orgs.length); });
    $("smear").style.fill = rgb(avg);
    $("smear").classList.toggle("is-fixed", state.fixed === true);
  }

  function describeCells() {
    return SAMPLES[state.sample].orgs
      .map(function (k) {
        return ORGANISMS[k].short + ": " + CATEGORY_TEXT[category(ORGANISMS[k].gram)].toLowerCase();
      })
      .join("; ");
  }

  /* ---------- Steps ---------- */
  function applyModel(step, t) {
    switch (step.id) {
      case "fix":
        state.fixed = true;
        return "Cells killed and fixed to the slide.";
      case "cv":
        var amount = Math.min(1, t / 30);
        state.cv.pos = Math.max(state.cv.pos, amount);
        state.cv.neg = Math.max(state.cv.neg, amount);
        return amount >= 1 ? "Every cell stained purple." : "Cells stained only pale purple: the staining time was short.";
      case "iodine":
        state.iodine = Math.min(1, t / 30);
        if (state.cv.pos === 0) return "No crystal violet to bind: no visible change.";
        return "Crystal violet–iodine complex formed; cells stay purple.";
      case "decol":
        var grip = t <= 30 ? 1 : Math.exp(-(t - 30) / 15);
        var keep = state.iodine * grip + (1 - state.iodine) * Math.exp(-t / 8);
        state.cv.pos *= keep;
        state.cv.neg *= Math.exp(-t / 3);
        return describeCells() + ".";
      case "saf":
        state.saf = Math.min(1, t / 30);
        return describeCells() + ".";
    }
    return "";
  }

  function checkWash() {
    // The first rinse removes many cells from a smear that was not heat-fixed.
    if (state.fixed === false && !state.washed) {
      state.washed = true;
      return " Many cells washed off: the smear was not heat-fixed.";
    }
    return "";
  }

  function addLog(action, time, effect) {
    state.log.push({ n: state.log.length + 1, action: action, time: time, effect: effect });
    renderLog();
  }

  function renderLog() {
    var body = $("log-body");
    body.innerHTML = "";
    if (!state.log.length) {
      body.innerHTML = '<tr><td colspan="4" class="t-left"><span class="field__hint">No steps performed yet.</span></td></tr>';
      return;
    }
    state.log.forEach(function (entry) {
      var tr = document.createElement("tr");
      [entry.n, entry.action, entry.time, entry.effect].forEach(function (v, i) {
        var td = document.createElement("td");
        td.textContent = v;
        if (i === 1 || i === 3) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function renderSteps() {
    Array.prototype.forEach.call($("steps").children, function (li, i) {
      var st = i < state.step ? (state.skipped[i] ? "skipped" : "done") : i === state.step && !state.observed ? "current" : i === state.step ? "done" : "todo";
      li.setAttribute("data-state", st);
      if (i === state.step && !state.observed) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function renderCard() {
    var done = state.observed;
    var step = STEPS[Math.min(state.step, STEPS.length - 1)];
    $("card-title").textContent = done ? "Procedure complete" : step.title;
    $("card-text").textContent = done ? "Read the result below, or start a new slide to try different times." : step.text;
    var hasTime = !done && !!step.time;
    $("time-field").hidden = !hasTime;
    if (hasTime) {
      var input = $("time");
      input.min = step.time.min;
      input.max = step.time.max;
      input.step = step.time.step;
      input.value = step.time.value;
      $("time-label").textContent = step.reagent + " time";
      $("time-hint").textContent = step.time.hint;
      $("time-out").textContent = input.value + " s";
      V.syncRange(input);
    }
    $("apply").textContent = done ? "Observed" : step.button;
    $("apply").disabled = done || busy;
    $("skip").hidden = done || step.id === "observe";
    $("skip").disabled = busy;
    $("time").disabled = busy;
    $("sample").disabled = busy;
    $("reset").disabled = busy;

    var sample = SAMPLES[state.sample];
    $("ro-sample").innerHTML = sample.species ? "<i>" + sample.label + "</i>" : sample.label;
    $("ro-step").textContent = done ? "Complete" : state.step + 1 + " of " + STEPS.length;
    $("ro-last").textContent = state.last;
    $("slide-cap").textContent = state.fixed === true ? "Smear heat-fixed" : state.fixed === false ? "Smear not fixed" : "Smear not yet fixed";
    $("stage-note").textContent = done ? "Observed under oil immersion" : state.step === 0 ? "Fresh smear, unstained" : "After: " + state.last.toLowerCase();
  }

  function render() {
    renderSteps();
    renderCard();
    paint();
  }

  /* ---------- Animation ---------- */
  function animateReagent(step, seconds, done) {
    var timer = $("timer");
    var fill = $("timer-fill");
    var pool = $("pool");
    var dropper = $("dropper");
    timer.hidden = false;
    $("timer-label").textContent = step.reagent || step.title;
    pool.style.fill = step.color || "#cfe3ea";

    if (reduce) {
      fill.style.width = "100%";
      $("timer-time").textContent = seconds + " s of " + seconds + " s";
      $("timer-label").textContent = (step.reagent || step.title) + " applied and rinsed off";
      done();
      return;
    }

    pool.classList.add("is-on");
    dropper.classList.add("is-on");
    var duration = 1400 + Math.min(seconds, 120) * 8;   // shown much faster than real time
    var start = null;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      fill.style.width = (p * 100).toFixed(1) + "%";
      $("timer-time").textContent = Math.round(p * seconds) + " s of " + seconds + " s";
      if (p < 1) {
        window.requestAnimationFrame(frame);
      } else {
        dropper.classList.remove("is-on");
        $("timer-label").textContent = "Rinsing with water";
        setTimeout(function () {
          pool.classList.remove("is-on");
          $("timer-label").textContent = (step.reagent || step.title) + " applied and rinsed off";
          done();
        }, 450);
      }
    }
    window.requestAnimationFrame(frame);
  }

  function finish(message, tone) {
    busy = false;
    render();
    if (message) setStatus(message, tone);
  }

  function apply() {
    if (busy || state.observed) return;
    var step = STEPS[state.step];

    if (step.id === "observe") {
      state.observed = true;
      state.last = "Observed";
      addLog("Blot dry, observe under oil immersion", "–", describeCells() + ".");
      showResult();
      render();
      setStatus("");
      return;
    }

    if (step.id === "fix") {
      applyModel(step, 0);
      state.last = "Heat fixing";
      addLog("Heat-fix the smear", "–", "Cells killed and fixed to the slide.");
      state.step += 1;
      render();
      setStatus("Smear fixed. Next, apply the primary stain.");
      return;
    }

    var t = Number($("time").value);
    busy = true;
    renderCard();
    setStatus("");
    animateReagent(step, t, function () {
      var effect = applyModel(step, t) + checkWash();
      state.last = step.reagent;
      addLog(step.reagent + ", then rinse", t + " s", effect);
      state.step += 1;
      var tone = /washed off|pale|no visible/i.test(effect) ? "warn" : null;
      finish(effect, tone);
    });
  }

  function skip() {
    if (busy || state.observed) return;
    var step = STEPS[state.step];
    if (step.id === "observe") return;
    state.skipped[state.step] = true;
    var effect = "No change.";
    if (step.id === "fix") {
      state.fixed = false;
      effect = "Smear left unfixed; cells may wash off when rinsed.";
    } else if (step.id === "iodine") {
      effect = "No mordant: the crystal violet is not locked into the cells.";
    } else if (step.id === "saf") {
      effect = "No counterstain: decolourised cells stay colourless.";
    } else if (step.id === "cv") {
      effect = "No primary stain: Gram-positive cells will have nothing to keep.";
    } else if (step.id === "decol") {
      effect = "Not decolourised: every cell keeps the crystal violet.";
    }
    state.last = "Skipped " + (step.reagent || "heat fixing").toLowerCase();
    addLog("Skipped: " + step.title.replace(/^.*?: /, ""), "–", effect);
    state.step += 1;
    render();
    setStatus(effect, "warn");
  }

  /* ---------- Result ---------- */
  function showResult() {
    var orgs = SAMPLES[state.sample].orgs;
    var body = $("result-body");
    body.innerHTML = "";
    var problems = [];
    orgs.forEach(function (k) {
      var org = ORGANISMS[k];
      var cat = category(org.gram);
      var seen = reactionFor(cat);
      var correct = org.gram === "pos" ? "Gram-positive" : "Gram-negative";
      var tr = document.createElement("tr");
      var c = rgb(cellColor(org.gram));
      tr.innerHTML =
        "<td><i>" + org.name + "</i></td>" +
        '<td class="t-left">' + org.shape + "</td>" +
        '<td class="t-left"><span class="swatch" style="background:' + c + '"></span>' + CATEGORY_TEXT[cat] + "</td>" +
        '<td class="t-left">' + seen + "</td>" +
        '<td class="t-left">' + correct + "</td>";
      body.appendChild(tr);
      if (seen !== correct) problems.push({ org: org, cat: cat });
    });
    $("result-wrap").hidden = false;

    var verdict = $("verdict");
    verdict.className = "verdict";
    var title;
    var text;
    if (!problems.length) {
      title = "Correct Gram reaction";
      text = orgs.map(function (k) {
        var o = ORGANISMS[k];
        return o.short + " is " + (o.gram === "pos" ? "Gram-positive (purple)" : "Gram-negative (pink)");
      }).join("; ") + ".";
      verdict.removeAttribute("data-tone");
    } else {
      verdict.setAttribute("data-tone", "warn");
      title = "The stain did not give the correct reaction";
      text = problems.map(function (p) { return explain(p.org, p.cat); }).join(" ");
    }
    if (state.washed) text += " Fewer cells are visible because the smear was not heat-fixed.";
    verdict.innerHTML = "<strong></strong><span></span>";
    verdict.querySelector("strong").textContent = title;
    verdict.querySelector("span").textContent = text;
  }

  function explain(org, cat) {
    var name = org.short;
    if (org.gram === "pos") {
      if (state.skipped[1] || state.cv.pos === 0) return name + " has no crystal violet to keep, so it cannot show as Gram-positive.";
      if (state.skipped[2]) return name + " lost the crystal violet because the iodine step was skipped, so it looks Gram-negative.";
      if (cat === "colourless") return name + " lost the crystal violet and, with no safranin, is almost invisible.";
      return name + " was over-decolourised: it lost the crystal violet and looks Gram-negative. Decolourise for 10 to 20 s.";
    }
    if (cat === "purple" || cat === "purple-pink") {
      if (state.skipped[3]) return name + " kept the crystal violet because the decolourising step was skipped, so it looks Gram-positive.";
      return name + " was under-decolourised: it kept the crystal violet and looks Gram-positive. Decolourise for 10 to 20 s.";
    }
    if (cat === "colourless") return name + " is almost colourless because the safranin counterstain was skipped.";
    return name + " could not be read.";
  }

  function clearResult() {
    var verdict = $("verdict");
    verdict.className = "sim-empty";
    verdict.removeAttribute("data-tone");
    verdict.textContent = "Finish the procedure and observe the slide to see the Gram reaction.";
    $("result-wrap").hidden = true;
    $("result-body").innerHTML = "";
  }

  function reset() {
    if (busy) return;
    state = freshState($("sample").value);
    $("timer").hidden = true;
    $("timer-fill").style.width = "0";
    clearResult();
    drawCells();
    renderLog();
    render();
    setStatus("New slide with a smear of " + SAMPLES[state.sample].label + ". Start by heat-fixing it.");
  }

  /* ---------- Wiring ---------- */
  $("apply").addEventListener("click", apply);
  $("skip").addEventListener("click", skip);
  $("reset").addEventListener("click", reset);
  $("sample").addEventListener("change", reset);
  $("time").addEventListener("input", function (e) {
    $("time-out").textContent = e.target.value + " s";
  });
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
    reduce = mq.matches;
  });

  state = freshState($("sample").value);
  drawCells();
  render();
  setStatus("Start by heat-fixing the smear.");
})();
