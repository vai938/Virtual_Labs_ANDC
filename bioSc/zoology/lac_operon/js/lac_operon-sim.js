/*
 * Lac operon simulation: predict, then observe.
 *
 * The student picks a strain and a medium, predicts how strongly the
 * lacZ, lacY and lacA genes are expressed, then "grows and assays" the
 * culture. The drawing shows what happens at the operon and a meter shows
 * the relative beta-galactosidase activity.
 *
 * The model is qualitative and follows the textbook logic of the operon:
 *   - the repressor (lacI product) binds the operator unless the inducer
 *     allolactose, made from lactose, is bound to it;
 *   - lacI- makes no working repressor; lacOc has an operator the
 *     repressor cannot bind; lacIs makes a repressor that cannot bind the
 *     inducer, so it never leaves the operator;
 *   - CAP-cAMP binds next to the promoter only when glucose is absent
 *     (glucose keeps cAMP low) and is needed for strong transcription.
 * Expression is reported as off (basal), low or high; no numbers are
 * claimed.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };

  var STRAINS = {
    wt: { name: "Wild type", short: "lacI⁺ O⁺", csv: "wild type" },
    iminus: { name: "lacI⁻ (no repressor)", short: "lacI⁻", csv: "lacI-" },
    oc: { name: "lacOᶜ (constitutive operator)", short: "lacOᶜ", csv: "lacOc" },
    is: { name: "lacIˢ (super-repressor)", short: "lacIˢ", csv: "lacIs" }
  };

  var LEVELS = {
    off: { label: "Off (basal)", meter: 0.04 },
    low: { label: "Low", meter: 0.3 },
    high: { label: "High", meter: 1 }
  };

  /* ---------- Model (no DOM) ---------- */
  function operon(strain, glucose, lactose) {
    var repressorMade = strain !== "iminus";
    var operatorBinds = strain !== "oc";
    var inducerWorks = strain !== "is";
    var induced = lactose && inducerWorks && repressorMade;
    var repressorBound = repressorMade && operatorBinds && !induced;
    var capBound = !glucose;
    var level = repressorBound ? "off" : capBound ? "high" : "low";
    return {
      repressorMade: repressorMade,
      operatorBinds: operatorBinds,
      induced: induced,
      repressorBound: repressorBound,
      capBound: capBound,
      level: level
    };
  }

  function explain(strain, glucose, lactose, s) {
    var parts = [];
    if (strain === "iminus") parts.push("lacI⁻ makes no working repressor, so the operator is always free.");
    else if (strain === "oc") parts.push("The lacOᶜ operator cannot bind the repressor, so the operator is always free, whatever the lactose.");
    else if (strain === "is") parts.push("The lacIˢ repressor cannot bind allolactose, so it stays on the operator even with lactose.");
    else if (lactose) parts.push("Lactose is converted to allolactose, which binds the repressor and releases it from the operator.");
    else parts.push("Without lactose there is no inducer, so the repressor sits on the operator.");

    if (s.repressorBound) {
      parts.push("RNA polymerase is blocked: only a basal trickle of transcription" + (s.capBound ? ", even though CAP–cAMP is bound." : "."));
    } else if (s.capBound) {
      parts.push("With no glucose, cAMP is high and CAP–cAMP helps RNA polymerase bind the promoter: transcription is high.");
    } else {
      parts.push("Glucose keeps cAMP low, so CAP is not bound and RNA polymerase transcribes only weakly (catabolite repression): expression is low.");
    }
    return parts.join(" ");
  }

  /* ---------- State ---------- */
  var state = { glucose: true, lactose: false, log: [], tried: {} };
  var reduce = V.prefersReducedMotion();

  function setStatus(message, tone) {
    var el = $("status");
    el.textContent = message || "";
    if (tone) el.setAttribute("data-tone", tone);
    else el.removeAttribute("data-tone");
  }

  function prediction() {
    var checked = document.querySelector('input[name="predict"]:checked');
    return checked ? checked.value : null;
  }

  function mediumText(glucose, lactose) {
    if (glucose && lactose) return "Glucose and lactose";
    if (glucose) return "Glucose only";
    if (lactose) return "Lactose only";
    return "Neither sugar";
  }

  /* ---------- Drawing ---------- */
  function show(id, on) {
    $(id).classList.toggle("is-on", !!on);
  }

  function drawMedium() {
    show("sugar-glucose", state.glucose);
    show("sugar-lactose", state.lactose);
    $("ro-medium").textContent = mediumText(state.glucose, state.lactose);
  }

  function drawOperon(strain, s, observed) {
    var svg = $("operon");
    svg.setAttribute("data-strain", strain);
    show("op-mutant", strain === "oc");
    show("i-mutant", strain === "iminus" || strain === "is");
    $("i-label").textContent = strain === "iminus" ? "lacI⁻" : strain === "is" ? "lacIˢ" : "lacI";
    $("o-label").textContent = strain === "oc" ? "Oᶜ" : "O";

    if (!observed) {
      ["rep-on", "rep-free", "rep-inducer", "cap", "rnap-p", "rnap-run", "mrna-low", "mrna-high", "enzymes"].forEach(function (id) { show(id, false); });
      $("ro-level").textContent = "–";
      $("meter-fill").style.width = "0";
      $("stage-note").textContent = "Set up the culture, predict, then grow it";
      return;
    }

    show("rep-on", s.repressorBound && s.repressorMade);
    show("rep-free", s.repressorMade && !s.repressorBound);
    show("rep-inducer", s.induced);
    show("cap", s.capBound);
    show("rnap-p", s.level === "off" || s.level === "low");
    show("rnap-run", s.level !== "off");
    show("mrna-low", s.level === "low");
    show("mrna-high", s.level === "high");
    show("enzymes", s.level !== "off");
    $("ro-level").textContent = LEVELS[s.level].label;
    $("meter-fill").style.width = (LEVELS[s.level].meter * 100).toFixed(0) + "%";
    $("meter").setAttribute("aria-valuenow", String(Math.round(LEVELS[s.level].meter * 100)));
    $("meter").setAttribute("aria-valuetext", LEVELS[s.level].label);
    $("stage-note").textContent = STRAINS[strain].short + ", " + mediumText(state.glucose, state.lactose).toLowerCase();
  }

  /* ---------- Record ---------- */
  function renderLog() {
    var body = $("table-body");
    body.textContent = "";
    if (!state.log.length) {
      body.innerHTML = '<tr><td colspan="7" class="t-left"><span class="field__hint">No cultures grown yet.</span></td></tr>';
      $("download").disabled = true;
      return;
    }
    state.log.forEach(function (e) {
      var tr = document.createElement("tr");
      [String(e.n), STRAINS[e.strain].short, e.glucose ? "+" : "−", e.lactose ? "+" : "−", LEVELS[e.predicted].label, LEVELS[e.level].label, e.right ? "Right" : "Wrong"].forEach(function (v, i) {
        var td = document.createElement("td");
        td.textContent = v;
        if (i === 1 || i >= 4) td.className = "t-left";
        if (i === 6) td.setAttribute("data-tone", e.right ? "ok" : "warn");
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    $("download").disabled = false;
    var tried = Object.keys(state.tried).length;
    var right = state.log.filter(function (e) { return e.right; }).length;
    $("score").textContent = right + " of " + state.log.length + " predictions right; " + tried + " of 16 strain and medium combinations tried.";
  }

  /* ---------- Actions ---------- */
  function run() {
    var p = prediction();
    if (!p) {
      setStatus("Choose your prediction first: off, low or high.", "warn");
      document.querySelector('input[name="predict"]').focus();
      return;
    }
    var strain = $("strain").value;
    var s = operon(strain, state.glucose, state.lactose);
    var right = p === s.level;
    state.log.push({ n: state.log.length + 1, strain: strain, glucose: state.glucose, lactose: state.lactose, predicted: p, level: s.level, right: right });
    state.tried[strain + state.glucose + state.lactose] = true;

    var svg = $("operon");
    svg.classList.remove("is-running");
    if (!reduce) {
      void svg.getBoundingClientRect();
      svg.classList.add("is-running");
    }
    drawOperon(strain, s, true);
    renderLog();

    var why = explain(strain, state.glucose, state.lactose, s);
    $("why").textContent = why;
    $("why-title").textContent = right ? "Your prediction was right" : "Your prediction was wrong: expression is " + LEVELS[s.level].label.toLowerCase();
    $("verdict").className = "verdict";
    if (right) $("verdict").removeAttribute("data-tone");
    else $("verdict").setAttribute("data-tone", "warn");
    setStatus(right ? "Right. Change the strain or the medium and predict again." : "Not quite. Read why below, then try another combination.", right ? "ok" : "warn");
  }

  function changed() {
    drawMedium();
    drawOperon($("strain").value, null, false);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="predict"]'), function (r) { r.checked = false; });
    $("verdict").className = "sim-empty";
    $("verdict").removeAttribute("data-tone");
    $("why-title").textContent = "";
    $("why").textContent = "Grow a culture to see what happens at the operon.";
    setStatus("Predict the expression of lacZ, lacY and lacA for this strain and medium.");
  }

  function reset() {
    state = { glucose: true, lactose: false, log: [], tried: {} };
    $("strain").value = "wt";
    $("glucose").setAttribute("aria-checked", "true");
    $("lactose").setAttribute("aria-checked", "false");
    $("score").textContent = "";
    renderLog();
    changed();
    setStatus("Start with the wild type in glucose only. Predict, then grow the culture.");
  }

  /* ---------- Wiring ---------- */
  $("strain").addEventListener("change", changed);
  $("glucose").addEventListener("switch-change", function (e) {
    state.glucose = e.detail.checked;
    changed();
  });
  $("lactose").addEventListener("switch-change", function (e) {
    state.lactose = e.detail.checked;
    changed();
  });
  $("run").addEventListener("click", run);
  $("reset").addEventListener("click", reset);
  $("download").addEventListener("click", function () {
    var rows = [["S. no.", "Strain", "Glucose", "Lactose", "Prediction", "Observed expression", "Prediction right"]];
    state.log.forEach(function (e) {
      rows.push([e.n, STRAINS[e.strain].csv, e.glucose ? "present" : "absent", e.lactose ? "present" : "absent", e.predicted, e.level, e.right ? "yes" : "no"]);
    });
    V.downloadCSV("lac-operon-record.csv", rows);
  });
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", function (mq) { reduce = mq.matches; });

  // Expose the model for checking against the textbook truth table.
  window.LacModel = { operon: operon };

  reset();
})();
