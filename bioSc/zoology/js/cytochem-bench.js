/*
 * Cytochemistry staining bench.
 *
 * Shared engine for the zoology stain simulators (Feulgen reaction,
 * mercuric bromophenol blue, PAS reaction). Each experiment calls
 * CytoBench.init(protocol) from its own js/{name}-sim.js with:
 *
 *   steps     the procedure, in order. Each step has
 *               id, title, button, text, reagent (name for the record),
 *               qty (quantity and conditions, shown on the card),
 *               time { min, max, step, value, unit: "min" | "s", hint } (optional),
 *               color (colour of the reagent pool on the slide, optional),
 *               tag (condition shown on the slide, e.g. "60 °C"), dark (true
 *               when the step runs in the dark),
 *               apply(m, t) -> sentence describing the effect,
 *               skip(m)     -> sentence describing what skipping does.
 *             The last step must have id "observe".
 *   fresh()   a new model object (the state of the stain on the slide).
 *   paint(m, k) colours for one cell: { body, granule, nucleus, micro, field,
 *             haze } as [r, g, b] (haze is 0 to 1). k is a per-cell number
 *             between 0 and 1, used for uneven staining.
 *   observe(m, skipped) the result: { ok, title, text, rows: [{ structure,
 *             seen, colour: [r, g, b], expected, ok }] }.
 *   start     the first status message.
 *
 * The bench draws Carnoy-fixed ciliates (Paramecium or Euplotes) from a
 * seeded random generator, so the same specimen always gives the same field.
 * All colour models are qualitative: they follow the expected behaviour of
 * each stain, not measured absorbances.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var SVG_NS = "http://www.w3.org/2000/svg";

  var SPECIMENS = {
    paramecium: { name: "Paramecium caudatum", short: "Paramecium", seed: 4271 },
    euplotes: { name: "Euplotes sp.", short: "Euplotes", seed: 9157 }
  };

  /* ---------- Small helpers ---------- */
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

  function mix(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * t); });
  }

  function rgb(c) {
    return "rgb(" + c.join(",") + ")";
  }

  function svg(name, attrs, parent) {
    var el = document.createElementNS(SVG_NS, name);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  function fmtTime(t, unit) {
    return t + (unit === "s" ? " s" : " min");
  }

  /* ---------- Engine ---------- */
  function init(P) {
    var STEPS = P.steps;
    var state;
    var busy = false;
    var reduce = V.prefersReducedMotion();

    function freshState() {
      return {
        specimen: $("specimen").value,
        step: 0,
        skipped: {},
        log: [],
        observed: false,
        last: "None",
        m: P.fresh()
      };
    }

    /* Cells in the microscope field */
    function drawCells() {
      var group = $("cells");
      group.textContent = "";
      var sp = SPECIMENS[state.specimen];
      var rand = rng(sp.seed);
      var placed = [];
      var isPara = state.specimen === "paramecium";
      var radius = isPara ? 40 : 36;
      var count = isPara ? 9 : 10;

      function free(x, y) {
        if (Math.hypot(x, y) > 130 - radius * 0.6) return false;
        for (var i = 0; i < placed.length; i++) {
          if (Math.hypot(x - placed[i][0], y - placed[i][1]) < radius * 1.55) return false;
        }
        return true;
      }

      for (var n = 0, tries = 0; n < count && tries < 3000; tries++) {
        var x = (rand() * 2 - 1) * 128;
        var y = (rand() * 2 - 1) * 128;
        if (!free(x, y)) continue;
        placed.push([x, y]);
        var ang = Math.round(rand() * 360);
        var scale = (0.88 + rand() * 0.24).toFixed(2);
        var g = svg("g", {
          "class": "cell",
          "data-k": rand().toFixed(3),
          transform: "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ") rotate(" + ang + ") scale(" + scale + ")"
        }, group);
        if (isPara) paramecium(g, rand);
        else euplotes(g, rand);
        n++;
      }
    }

    function granules(g, rand, count, rx, ry) {
      for (var i = 0; i < count; i++) {
        var a = rand() * Math.PI * 2;
        var d = Math.sqrt(rand());
        svg("circle", {
          "class": "cell__granule",
          cx: (Math.cos(a) * d * rx).toFixed(1),
          cy: (Math.sin(a) * d * ry).toFixed(1),
          r: (1 + rand() * 1.6).toFixed(1)
        }, g);
      }
    }

    function paramecium(g, rand) {
      // Slipper-shaped outline with the oral groove on one side.
      svg("path", {
        "class": "cell__body",
        d: "M-36 0C-36-12-18-15 2-13C22-11 37-7 37 0C37 7 25 12 9 13C-1 14-6 8-15 9C-27 11-36 9-36 0Z"
      }, g);
      granules(g, rand, 16, 26, 8);
      svg("ellipse", { "class": "cell__nuc", cx: "3", cy: "-1", rx: "10", ry: "6" }, g);
      svg("circle", { "class": "cell__mic", cx: "15", cy: "-4", r: "2.3" }, g);
    }

    function euplotes(g, rand) {
      // Broad oval outline, longer than wide, with a long C-shaped
      // macronucleus down one side and the micronucleus near its front end.
      svg("path", {
        "class": "cell__body",
        d: "M0-28C14-28 22-17 22 0C22 17 14 28 0 28C-15 28-22 17-22 0C-22-17-15-28 0-28Z"
      }, g);
      granules(g, rand, 14, 15, 22);
      svg("path", { "class": "cell__nuc cell__nuc--ring", d: "M7-20C-5-22-12-11-12 0C-12 11-6 21 7 20" }, g);
      svg("circle", { "class": "cell__mic", cx: "9", cy: "-14", r: "2.2" }, g);
    }

    /* Colour */
    function paint() {
      var cells = $("cells").querySelectorAll(".cell");
      var last = null;
      Array.prototype.forEach.call(cells, function (cell) {
        var k = Number(cell.getAttribute("data-k"));
        var c = P.paint(state.m, k);
        last = c;
        var body = cell.querySelector(".cell__body");
        body.style.fill = rgb(c.body);
        body.style.stroke = rgb(mix(c.body, [60, 50, 50], 0.3));
        Array.prototype.forEach.call(cell.querySelectorAll(".cell__granule"), function (gr) {
          gr.style.fill = rgb(c.granule);
        });
        var nuc = cell.querySelector(".cell__nuc");
        if (nuc.classList.contains("cell__nuc--ring")) nuc.style.stroke = rgb(c.nucleus);
        else {
          nuc.style.fill = rgb(c.nucleus);
          nuc.style.stroke = rgb(mix(c.nucleus, [60, 50, 50], 0.2));
        }
        cell.querySelector(".cell__mic").style.fill = rgb(c.micro);
      });
      var mid = P.paint(state.m, 0.5);
      $("field-bg").style.fill = rgb(mid.field);
      $("haze").style.fillOpacity = String((mid.haze || 0) * 0.75);
      $("spot").style.fill = rgb(mix(mix(mid.field, mid.body, 0.6), mid.nucleus, 0.25));
      return last;
    }

    /* Record */
    function addLog(action, qty, time, effect) {
      state.log.push({ n: state.log.length + 1, action: action, qty: qty, time: time, effect: effect });
      renderLog();
    }

    function renderLog() {
      var body = $("log-body");
      body.textContent = "";
      if (!state.log.length) {
        var tr0 = document.createElement("tr");
        var td0 = document.createElement("td");
        td0.colSpan = 5;
        td0.className = "t-left";
        var hint = document.createElement("span");
        hint.className = "field__hint";
        hint.textContent = "No steps performed yet.";
        td0.appendChild(hint);
        tr0.appendChild(td0);
        body.appendChild(tr0);
        return;
      }
      state.log.forEach(function (entry) {
        var tr = document.createElement("tr");
        [entry.n, entry.action, entry.qty, entry.time, entry.effect].forEach(function (v, i) {
          var td = document.createElement("td");
          td.textContent = v;
          if (i === 1 || i === 2 || i === 4) td.className = "t-left";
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

    /* Panel */
    function buildSteps() {
      var list = $("steps");
      list.textContent = "";
      STEPS.forEach(function (st, i) {
        var li = document.createElement("li");
        li.setAttribute("data-step", String(i));
        li.textContent = st.short || st.title;
        list.appendChild(li);
      });
    }

    function renderSteps() {
      Array.prototype.forEach.call($("steps").children, function (li, i) {
        var st;
        if (i < state.step) st = state.skipped[i] ? "skipped" : "done";
        else if (i === state.step) st = state.observed ? "done" : "current";
        else st = "todo";
        li.setAttribute("data-state", st);
        if (i === state.step && !state.observed) li.setAttribute("aria-current", "step");
        else li.removeAttribute("aria-current");
      });
    }

    function renderCard() {
      var done = state.observed;
      var step = STEPS[Math.min(state.step, STEPS.length - 1)];
      $("card-title").textContent = done ? "Procedure complete" : step.title;
      $("card-text").textContent = done ? "Read the result below, or start a new slide to try a different time or skip a step." : step.text;
      var showQty = !done && !!step.qty;
      $("card-qty").hidden = !showQty;
      if (showQty) {
        $("qty-reagent").textContent = step.reagent || step.title;
        $("qty-amount").textContent = step.qty;
      }
      var hasTime = !done && !!step.time;
      $("time-field").hidden = !hasTime;
      if (hasTime) {
        var input = $("time");
        input.min = step.time.min;
        input.max = step.time.max;
        input.step = step.time.step;
        input.value = step.time.value;
        $("time-label").textContent = (step.reagent || "Step") + " time";
        $("time-hint").textContent = step.time.hint;
        $("time-out").textContent = fmtTime(input.value, step.time.unit);
        $("time-scale-min").textContent = fmtTime(step.time.min, step.time.unit);
        $("time-scale-max").textContent = fmtTime(step.time.max, step.time.unit);
        V.syncRange(input);
      }
      $("apply").textContent = done ? "Observed" : step.button;
      $("apply").disabled = done || busy;
      $("skip").hidden = done || step.id === "observe";
      $("skip").disabled = busy;
      $("time").disabled = busy;
      $("specimen").disabled = busy;
      $("reset").disabled = busy;

      var sp = SPECIMENS[state.specimen];
      $("ro-sample").textContent = sp.short;
      $("ro-step").textContent = done ? "Complete" : state.step + 1 + " of " + STEPS.length;
      $("ro-last").textContent = state.last;
      $("stage-note").textContent = done ? "Observed under the microscope" : state.step === 0 ? "Carnoy-fixed slide, unstained" : "After: " + state.last.toLowerCase();
      $("slide-cap").textContent = sp.name + ", Carnoy-fixed";
    }

    function render() {
      renderSteps();
      renderCard();
      paint();
    }

    /* Animation */
    function animate(step, t, done) {
      var timer = $("timer");
      var fill = $("timer-fill");
      var pool = $("pool");
      var dropper = $("dropper");
      var unit = step.time ? step.time.unit : "min";
      var label = step.reagent || step.title;
      timer.hidden = false;
      $("timer-label").textContent = label;
      pool.style.fill = step.color || "#cfe3ea";
      $("slide-tag").hidden = !step.tag;
      $("slide-tag").textContent = step.tag || "";

      function end() {
        $("shade").classList.remove("is-on");
        pool.classList.remove("is-on");
        dropper.classList.remove("is-on");
        $("slide-tag").hidden = true;
        $("timer-label").textContent = label + ": done";
        done();
      }

      if (reduce || !step.time) {
        fill.style.width = "100%";
        $("timer-time").textContent = step.time ? fmtTime(t, unit) + " of " + fmtTime(t, unit) : "";
        end();
        return;
      }

      pool.classList.add("is-on");
      dropper.classList.add("is-on");
      if (step.dark) $("shade").classList.add("is-on");
      var frac = step.time.max ? Math.min(1, t / step.time.max) : 0;
      var duration = 1200 + frac * 1800;   // shown much faster than real time
      var start = null;
      function frame(ts) {
        if (start === null) start = ts;
        var p = Math.min(1, (ts - start) / duration);
        fill.style.width = (p * 100).toFixed(1) + "%";
        $("timer-time").textContent = fmtTime(Math.round(p * t), unit) + " of " + fmtTime(t, unit);
        if (p < 1) window.requestAnimationFrame(frame);
        else setTimeout(end, 300);
      }
      window.requestAnimationFrame(frame);
    }

    /* Steps */
    function apply() {
      if (busy || state.observed) return;
      var step = STEPS[state.step];

      if (step.id === "observe") {
        state.observed = true;
        state.last = "Observed";
        var res = P.observe(state.m, stepSkipped());
        addLog(step.reagent || "Observe", "–", "–", res.summary || res.title);
        showResult(res);
        render();
        setStatus("");
        return;
      }

      var t = step.time ? Number($("time").value) : null;
      busy = true;
      renderCard();
      setStatus("");
      animate(step, t, function () {
        var effect = step.apply(state.m, t);
        state.last = step.reagent || step.title;
        addLog(step.logText || step.title, step.qty || "–", step.time ? fmtTime(t, step.time.unit) : "–", effect);
        state.step += 1;
        busy = false;
        render();
        var tone = /weak|faint|patchy|little|too short|too long|far too|lost|milky|cloudy|pink background|carried|no free|no aldehyde|no time|lighter|still|pale|not /i.test(effect) ? "warn" : null;
        setStatus(effect, tone);
      });
    }

    function stepSkipped() {
      var out = {};
      STEPS.forEach(function (st, i) { if (state.skipped[i]) out[st.id] = true; });
      return out;
    }

    function skip() {
      if (busy || state.observed) return;
      var step = STEPS[state.step];
      if (step.id === "observe") return;
      state.skipped[state.step] = true;
      var effect = step.skip(state.m);
      state.last = "Skipped " + (step.reagent || step.title).toLowerCase();
      addLog("Skipped: " + (step.short || step.title), "–", "–", effect);
      state.step += 1;
      render();
      setStatus(effect, "warn");
    }

    /* Result */
    function showResult(res) {
      var body = $("result-body");
      body.textContent = "";
      res.rows.forEach(function (r) {
        var tr = document.createElement("tr");
        var td1 = document.createElement("td");
        td1.className = "t-left";
        td1.textContent = r.structure;
        var td2 = document.createElement("td");
        td2.className = "t-left";
        var sw = document.createElement("span");
        sw.className = "swatch";
        sw.style.background = rgb(r.colour);
        td2.appendChild(sw);
        td2.appendChild(document.createTextNode(r.seen));
        var td3 = document.createElement("td");
        td3.className = "t-left";
        td3.textContent = r.expected;
        var td4 = document.createElement("td");
        td4.className = "t-left";
        td4.textContent = r.ok ? "Yes" : "No";
        [td1, td2, td3, td4].forEach(function (td) { tr.appendChild(td); });
        body.appendChild(tr);
      });
      $("result-wrap").hidden = false;
      var verdict = $("verdict");
      verdict.className = "verdict";
      if (res.ok) verdict.removeAttribute("data-tone");
      else verdict.setAttribute("data-tone", "warn");
      verdict.textContent = "";
      var strong = document.createElement("strong");
      strong.textContent = res.title;
      var span = document.createElement("span");
      span.textContent = res.text;
      verdict.appendChild(strong);
      verdict.appendChild(span);
    }

    function clearResult() {
      var verdict = $("verdict");
      verdict.className = "sim-empty";
      verdict.removeAttribute("data-tone");
      verdict.textContent = "Finish the procedure and observe the slide to see the result.";
      $("result-wrap").hidden = true;
      $("result-body").textContent = "";
    }

    function reset() {
      if (busy) return;
      state = freshState();
      $("timer").hidden = true;
      $("timer-fill").style.width = "0";
      $("slide-tag").hidden = true;
      clearResult();
      drawCells();
      renderLog();
      render();
      setStatus("New slide of " + SPECIMENS[state.specimen].short + ". " + P.start);
    }

    /* Wiring */
    $("apply").addEventListener("click", apply);
    $("skip").addEventListener("click", skip);
    $("reset").addEventListener("click", reset);
    $("specimen").addEventListener("change", reset);
    $("time").addEventListener("input", function (e) {
      var step = STEPS[state.step];
      $("time-out").textContent = fmtTime(e.target.value, step.time ? step.time.unit : "min");
    });
    window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) {
      reduce = mq.matches;
    });

    buildSteps();
    state = freshState();
    drawCells();
    renderLog();
    render();
    setStatus(P.start);
  }

  /*
   * Steps that every stain in this set shares. They act on three common
   * model fields: pen (how evenly aqueous reagents reach the cells, 0 to 1),
   * haze (milkiness of the final preparation, 0 to 1) and water (true while
   * water is still on the slide).
   */
  var COMMON = {
    downgrade: function () {
      return {
        id: "downgrade", short: "Bring to water", title: "Bring the slide down to water",
        button: "Bring down to water", reagent: "Alcohol series to water",
        qty: "Absolute, 90%, 70%, 50%, 30% alcohol, then distilled water; about 1 to 2 min in each",
        text: "The fixed cells are in alcohol. Pass the slide down the alcohol series into distilled water so the aqueous reagents can reach every cell.",
        apply: function (m) { m.pen = 1; m.water = true; return "Cells hydrated; aqueous reagents will reach them evenly."; },
        skip: function (m) { m.pen = 0.55; m.water = false; return "Slide not hydrated: aqueous reagents will penetrate unevenly and give patchy staining."; }
      };
    },
    dehydrate: function () {
      return {
        id: "dehydrate", short: "Dehydrate", title: "Dehydrate through the alcohols",
        button: "Dehydrate", reagent: "Alcohol series and acetone",
        qty: "30%, 50%, 70%, 90%, absolute alcohol, then acetone; about 1 to 2 min in each",
        text: "Take the slide up the alcohol series to absolute alcohol and acetone to remove all the water before clearing.",
        apply: function (m) { m.water = false; return "Water removed; the slide is ready for xylene."; },
        skip: function (m) { m.water = true; return "Water left on the slide: xylene will turn milky."; }
      };
    },
    clearMount: function () {
      return {
        id: "mount", short: "Clear and mount", title: "Clear in xylene and mount in DPX",
        button: "Clear and mount", reagent: "Xylene, then DPX",
        qty: "Xylene, 2 changes of about 2 min; one drop of DPX under a coverslip",
        text: "Clear the slide in xylene, then place a drop of DPX on the cells and lower a coverslip at an angle so no air bubbles are trapped.",
        apply: function (m) {
          m.mounted = true;
          if (m.water) { m.haze = 0.65; return "Xylene turned milky where water remained: the preparation is cloudy."; }
          m.haze = 0;
          return "Cleared and mounted: a transparent, permanent preparation.";
        },
        skip: function (m) { m.mounted = false; m.haze = 0.3; return "Not mounted: the cells are refractile and hard to see, and the slide is not permanent."; }
      };
    },
    observe: function (what) {
      return {
        id: "observe", short: "Observe", title: "Observe under the microscope",
        button: "Observe", reagent: "Observe",
        text: "Examine the slide under the low-power and then the high-power objective. Note " + what + "."
      };
    },
    // Problems common to every stain, as sentences for the verdict.
    problems: function (m, skipped) {
      var out = [];
      if (skipped.downgrade) out.push("The slide was not brought down to water, so the staining is patchy from cell to cell.");
      if (m.haze >= 0.6) out.push("Water was left on the slide before xylene, so the preparation is milky: always dehydrate fully before clearing.");
      else if (skipped.mount) out.push("The slide was not cleared and mounted, so the cells are hard to see and the preparation will not keep.");
      return out;
    }
  };

  window.CytoBench = {
    init: init,
    common: COMMON,
    mix: mix,
    clamp: function (v) { return Math.max(0, Math.min(1, v)); },
    // How much reagent reaches one cell: all of it on a hydrated slide,
    // between 20% and 100% (varying cell to cell) on one that was not.
    reach: function (m, k) { return m.pen >= 1 ? 1 : 0.2 + 0.8 * k; },
    // Name a stain strength for the result table.
    grade: function (v, strong, weak, none) { return v >= 0.6 ? strong : v >= 0.25 ? weak : none; }
  };
})();
