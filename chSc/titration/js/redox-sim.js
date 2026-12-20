(function () {
  "use strict";
  var V = window.VLab;
  var byId = function (id) { return document.getElementById(id); };
  var MOLAR_MASS = 392.14;
  var DROP = 0.05;
  var ALIQUOT = 10;
  var CAPACITY = 50;
  var DICHROMATE_N = 0.025;
  var UNKNOWN_N = 0.020;
  var timer = null;
  var drag = null;
  var plot = null;
  function freshState() {
    return {
      balanceOn: false, onBalance: false, salt: 0, w1: null, w2: null, w3: null,
      funnel: false, transferred: false, dissolved: false, standardAcid: false,
      standardReady: false, nStandard: null, bulb: false, pipette: null,
      source: "standard", flask: null, burette: null, initial: null,
      open: false, standard: [], unknown: []
    };
  }
  var state = freshState();
  function status(text, tone) {
    byId("status").textContent = text;
    byId("status").setAttribute("data-tone", tone || "");
  }
  function fail(text) { status(text, "warn"); return false; }
  function round4(value) { return Math.round(value * 10000) / 10000; }
  function concordant(rows) {
    var eligible = rows.filter(function (row) { return row.valid; });
    for (var last = eligible.length - 1; last >= 2; last--) {
      for (var middle = last - 1; middle >= 1; middle--) {
        for (var first = middle - 1; first >= 0; first--) {
          var group = [eligible[first], eligible[middle], eligible[last]];
          var volumes = group.map(function (row) { return row.volume; });
          if (Math.max.apply(null, volumes) - Math.min.apply(null, volumes) <= 0.100001) {
            return { mean: volumes.reduce(function (sum, volume) { return sum + volume; }, 0) / 3, rows: group };
          }
        }
      }
    }
    return null;
  }
  function equivalenceVolume(normality, aliquot, titrant) { return normality * aliquot / titrant; }
  function normalityFromMass(mass) { return mass * 10 / MOLAR_MASS; }
  function colour() {
    var flask = state.flask;
    if (!flask) return { fill: "#f7faf9", text: "Empty, rinsed flask", endpoint: false };
    if (!flask.acid) return { fill: "#e9eee0", text: "Unacidified analyte — titration invalid", endpoint: false };
    var delivered = flask.drops * DROP;
    var ratio = delivered / equivalenceVolume(flask.normality, ALIQUOT, DICHROMATE_N);
    if (!flask.indicator) return { fill: ratio >= 1 ? "#afc99c" : "#d5e2b9", text: "Green solution; no indicator endpoint is visible", endpoint: false };
    var threshold = flask.phosphoric ? 1 : 0.97;
    if (ratio >= threshold) {
      if (!flask.mixed) return { fill: "#b3cba6", text: "Violet streak at the drop — swirl to test persistence", endpoint: false };
      if (!flask.phosphoric) return { fill: "#a898c3", text: "Premature violet: add phosphoric acid before relying on this endpoint", endpoint: false };
      var excess = delivered - equivalenceVolume(flask.normality, ALIQUOT, DICHROMATE_N);
      return { fill: excess > 0.10 ? "#684491" : "#8b68b5", text: excess > 0.10 ? "Deep violet — overshot; record only as a rough trial" : "Persistent blue-violet endpoint after swirling", endpoint: true };
    }
    return { fill: ratio > 0.7 ? "#accb9d" : "#d9e6cf", text: ratio > 0.7 ? "Green; approach dropwise and swirl" : "Pale green; Fe²⁺ remains", endpoint: false };
  }
  function meanText(rows) {
    var group = concordant(rows);
    return group ? group.mean.toFixed(3) + " mL (three concordant trials)" : "Need three endpoint trials agreeing within 0.10 mL";
  }
  function renderRows(id, rows) {
    var body = byId(id);
    body.textContent = "";
    if (!rows.length) {
      var empty = document.createElement("tr");
      var note = document.createElement("td");
      note.colSpan = 5;
      note.textContent = "No readings yet. Operate the apparatus and record a closed-stopcock endpoint.";
      empty.appendChild(note);
      body.appendChild(empty);
    }
    rows.forEach(function (row, index) {
      var tr = document.createElement("tr");
      [index + 1, row.initial.toFixed(2), row.final.toFixed(2), row.volume.toFixed(2), row.valid ? "Endpoint" : "Rough / overshot"].forEach(function (value) {
        var td = document.createElement("td");
        td.textContent = value;
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }
  function renderResults() {
    renderRows("std-body", state.standard);
    renderRows("unk-body", state.unknown);
    byId("std-mean").textContent = meanText(state.standard);
    byId("unk-mean").textContent = meanText(state.unknown);
    var standard = concordant(state.standard);
    var unknown = concordant(state.unknown);
    var nTitrant = standard && state.nStandard ? state.nStandard * ALIQUOT / standard.mean : null;
    var nUnknown = nTitrant && unknown ? nTitrant * unknown.mean / ALIQUOT : null;
    byId("n-titrant").textContent = nTitrant ? nTitrant.toFixed(5) + " N" : "Not standardised";
    byId("n-unknown").textContent = nUnknown ? nUnknown.toFixed(5) + " N" : "Await both concordant sets";
    byId("strength").textContent = nUnknown ? (nUnknown * MOLAR_MASS).toFixed(3) + " g L⁻¹" : "—";
    byId("download").disabled = !state.standard.length && !state.unknown.length;
    var host = byId("trial-plot");
    if (!state.standard.length && !state.unknown.length) {
      host.textContent = "Recorded titres will appear here; no example readings are preloaded.";
      plot = null;
    } else {
      var options = {
        label: "Idealized recorded titre volumes by trial", xLabel: "Trial number", yLabel: "Titre (mL)",
        x: { min: 0, max: Math.max(4, state.standard.length + 1, state.unknown.length + 1) },
        y: { min: 0, max: Math.max(15, CAPACITY) }, aspect: 0.5,
        series: [
          { name: "Standard", points: state.standard.map(function (row, index) { return [index + 1, row.volume]; }), style: "points", color: 1 },
          { name: "Unknown", points: state.unknown.map(function (row, index) { return [index + 1, row.volume]; }), style: "points", color: 2 }
        ]
      };
      if (plot) plot.update(options);
      else { host.textContent = ""; plot = V.plot(host, options); }
    }
  }
  function render() {
    var bottleMass = 24.5678 + (state.transferred ? 0.005 : state.salt);
    byId("balance-reading").textContent = !state.balanceOn ? "OFF" : state.onBalance ? bottleMass.toFixed(4) + " g" : "0.0000 g";
    byId("balance-power").setAttribute("aria-pressed", String(state.balanceOn));
    ["w1", "w2", "w3"].forEach(function (id) { byId(id).textContent = state[id] === null ? "Not recorded" : state[id].toFixed(4) + " g"; });
    byId("standard-state").textContent = state.standardReady ? "100 mL standard · " + state.nStandard.toFixed(5) + " N" : state.dissolved ? "Dissolved; acidify and make to the mark" : state.transferred ? "Salt transferred; add water and swirl" : "Standard solution not prepared";
    byId("salt-state").textContent = state.salt.toFixed(4) + " g loaded";
    byId("funnel-state").textContent = state.funnel ? "Funnel fitted" : "Fit funnel before transfer";
    byId("bulb-state").textContent = state.bulb ? "Bulb attached" : "Attach pipette bulb";
    byId("pipette-state").textContent = state.pipette ? "10.00 mL drawn · deliver to flask" : "Empty · draw selected analyte";
    byId("source-standard").setAttribute("aria-pressed", String(state.source === "standard"));
    byId("source-unknown").setAttribute("aria-pressed", String(state.source === "unknown"));
    byId("flask-state").textContent = state.flask ? "10.00 mL " + state.flask.source + " analyte · acid " + (state.flask.acid ? "10 mL" : "missing") + " · indicator " + (state.flask.indicator ? "2 drops" : "missing") + " · H₃PO₄ " + (state.flask.phosphoric ? "2 mL" : "missing") : "Rinsed flask; pipette an aliquot";
    byId("burette-reading").textContent = state.burette === null ? "Empty" : state.burette.toFixed(2) + " mL";
    byId("initial-reading").textContent = state.initial === null ? "Not read" : state.initial.toFixed(2) + " mL";
    byId("delivered-reading").textContent = state.flask ? (state.flask.drops * DROP).toFixed(2) + " mL" : "0.00 mL";
    byId("stopcock").setAttribute("aria-pressed", String(state.open));
    byId("stopcock").textContent = state.open ? "Close stopcock" : "Open stopcock";
    byId("apparatus-tuti-1").style.display = state.open ? "inline" : "none";
    byId("apparatus-tuti-2").style.display = state.open ? "none" : "inline";
    byId("falling-drop").classList.toggle("is-flowing", state.open);
    var look = colour();
    byId("colour-state").textContent = look.text;
    ["apparatus-solB1", "apparatus-solB2"].forEach(function (id) {
      byId(id).setAttribute("fill", look.fill);
      byId(id).style.display = state.flask ? "inline" : "none";
    });
    var level = 6918 + (state.burette === null ? CAPACITY : state.burette) / CAPACITY * 12800;
    byId("burette-fluid-clip").setAttribute("y", String(level));
    byId("burette-fluid-clip").setAttribute("height", String(Math.max(0, 21000 - level)));
    byId("apparatus-bFill").style.display = state.burette === null || state.burette >= CAPACITY ? "none" : "inline";
    byId("meniscus-line").setAttribute("y1", String(level));
    byId("meniscus-line").setAttribute("y2", String(level));
    byId("meniscus-line").style.display = state.burette === null ? "none" : "inline";
    byId("meniscus-gauge").setAttribute("transform", "translate(0 " + (state.burette === null ? 0 : state.burette * 4.4) + ")");
    byId("meniscus-gauge").style.display = state.burette === null ? "none" : "inline";
    byId("gauge-fluid").setAttribute("y", String(22 + (state.burette === null ? CAPACITY : state.burette) * 4.4));
    byId("gauge-fluid").setAttribute("height", String(state.burette === null ? 0 : (CAPACITY - state.burette) * 4.4));
    byId("meniscus-text").textContent = state.burette === null ? "Empty" : state.burette.toFixed(2);
    byId("pipette-tool").classList.toggle("is-filled", !!state.pipette);
    byId("standard-tool").classList.toggle("is-filled", state.standardReady);
    byId("pipette-tool").querySelector("img").src = "images/original-mainPpt-" + (state.pipette ? "filled" : "empty") + ".svg";
    byId("standard-tool").querySelector("img").src = "images/original-golaFlask-" + (state.standardReady || state.dissolved ? "filled" : "empty") + ".svg";
  }
  function closeTap() {
    state.open = false;
    if (timer !== null) window.clearInterval(timer);
    timer = null;
  }
  function readyToDispense() {
    if (!state.flask) return fail("Pipette 10 mL of analyte into the flask before opening the stopcock.");
    if (!state.flask.acid) return fail("Add 10 mL dilute H₂SO₄. Dichromate requires an acidic medium; unacidified readings are invalid.");
    if (state.burette === null) return fail("Fill the burette with potassium dichromate first.");
    if (state.initial === null) return fail("Read and record the initial meniscus before dispensing.");
    if (state.burette >= CAPACITY) return fail("Burette empty. Close the stopcock, rinse the flask and start a fresh trial before refilling.");
    return true;
  }
  function dispense() {
    if (!readyToDispense()) { closeTap(); render(); return; }
    state.burette = Math.min(CAPACITY, Math.round((state.burette + DROP) * 100) / 100);
    state.flask.drops++;
    state.flask.mixed = false;
    if (state.burette >= CAPACITY) { closeTap(); status("Burette empty at 50.00 mL. Rinse the flask and begin a new trial.", "warn"); }
    render();
  }
  function setTap(open) {
    if (!open) { closeTap(); status("Stopcock closed. Swirl the flask and inspect the colour before recording."); render(); return; }
    if (!readyToDispense()) return;
    if (state.open) return;
    state.open = true;
    status("Stopcock open: 0.05 mL drops flow at 5 drops/s. Close it before the endpoint; finish with individual drops.");
    timer = window.setInterval(dispense, 200);
    render();
  }
  function action(name) {
    if (name === "balance-power") {
      state.balanceOn = !state.balanceOn;
      status(state.balanceOn ? "Balance on. Place the empty weighing bottle on its pan." : "Balance off.");
    } else if (name === "bottle") {
      state.onBalance = !state.onBalance;
      status(state.onBalance ? "Bottle on the balance. Read its mass before recording." : "Bottle removed from the pan; add salt or transfer it through the funnel.");
    } else if (name === "weigh-empty") {
      if (!state.balanceOn || !state.onBalance) return fail("Turn on the balance and place the bottle on the pan.");
      if (state.salt || state.transferred) return fail("The bottle is not empty. Reset preparation to weigh a clean, dry bottle.");
      state.w1 = round4(24.5678);
      status("Empty bottle recorded as w₁ = " + state.w1.toFixed(4) + " g.", "ok");
    } else if (name === "salt") {
      if (state.w1 === null) return fail("Weigh and record the empty bottle first.");
      if (state.onBalance) return fail("Remove the bottle from the balance before adding salt.");
      if (state.transferred || state.w2 !== null) return fail("Salt mass already recorded. Reset preparation to change it.");
      if (state.salt >= 1.1) return fail("Enough salt is loaded. Record w₂ rather than adding more.");
      state.salt += 0.19708;
      status("A spatula scoop added. Five scoops give approximately 0.98 g; weigh the bottle again.");
    } else if (name === "weigh-loaded") {
      if (!state.balanceOn || !state.onBalance) return fail("Place the loaded bottle on the powered balance.");
      if (state.w1 === null || state.salt < 0.9 || state.salt > 1.1) return fail("Aim for 0.90–1.10 g of salt before recording w₂.");
      if (state.transferred) return fail("Salt has already been transferred; read w₃ now.");
      state.w2 = round4(24.5678 + state.salt);
      status("Loaded bottle mass recorded as w₂ = " + state.w2.toFixed(4) + " g.", "ok");
    } else if (name === "funnel") {
      state.funnel = true;
      status("Funnel fitted to the 100 mL volumetric flask.");
    } else if (name === "transfer") {
      if (state.w2 === null || !state.funnel) return fail("Record w₂ and fit the funnel before transferring salt.");
      if (state.onBalance) return fail("Remove the bottle from the balance to transfer the salt.");
      if (state.transferred) return fail("The salt has already been transferred.");
      state.transferred = true;
      status("Salt transferred through the funnel; a small residue remains. Reweigh the bottle as w₃.", "ok");
    } else if (name === "weigh-residue") {
      if (!state.balanceOn || !state.onBalance || !state.transferred) return fail("Transfer the salt, then place the bottle back on the powered balance.");
      state.w3 = round4(24.5728);
      state.nStandard = normalityFromMass(state.w2 - state.w3);
      status("w₃ recorded. Transferred mass = w₂ − w₃ = " + (state.w2 - state.w3).toFixed(4) + " g.", "ok");
    } else if (name === "water") {
      if (!state.transferred || state.w3 === null) return fail("Transfer and reweigh the bottle before dissolving the salt.");
      state.dissolved = true;
      status("Distilled water added; salt dissolved by swirling. Acidify the stock before making up to the mark.");
    } else if (name === "stock-acid") {
      if (!state.dissolved) return fail("Dissolve the salt before acidifying the stock solution.");
      state.standardAcid = true;
      status("Stock acidified with a few drops of H₂SO₄ to prevent hydrolysis.");
    } else if (name === "make-mark") {
      if (!state.dissolved || !state.standardAcid) return fail("Dissolve and acidify the stock first.");
      state.standardReady = true;
      state.funnel = false;
      status("Funnel removed, solution made to 100 mL and mixed. The prepared standard is ready for pipetting.", "ok");
    } else if (name === "bulb") {
      state.bulb = true;
      status("Safety bulb attached to the pipette. Never mouth-pipette.");
    } else if (name === "pipette") {
      if (!state.bulb) return fail("Attach the safety bulb before drawing the analyte.");
      if (!state.pipette) {
        if (state.source === "standard" && !state.standardReady) return fail("Prepare the standard solution before drawing it into the pipette.");
        state.pipette = { source: state.source, normality: state.source === "standard" ? state.nStandard : UNKNOWN_N };
        status("10.00 mL drawn to the pipette mark. Touch the pipette to the flask to deliver; do not blow out the residual film.");
      } else {
        if (state.flask) return fail("Rinse the flask before delivering another aliquot.");
        state.flask = { source: state.pipette.source, normality: state.pipette.normality, drops: 0, acid: false, indicator: false, phosphoric: false, mixed: true };
        state.pipette = null;
        status("10.00 mL aliquot delivered by pipette. Add dilute sulphuric acid, indicator and phosphoric acid.", "ok");
      }
    } else if (["acid", "indicator", "phosphoric"].indexOf(name) !== -1) {
      if (!state.flask) return fail("Pipette the analyte into the flask before adding reagents.");
      if (state.open || state.flask.drops) return fail("Add reagents before titration; rinse and prepare a fresh aliquot to correct an incomplete preparation.");
      state.flask[name] = true;
      status(name === "acid" ? "10 mL dilute H₂SO₄ added; the medium is now acidic." : name === "indicator" ? "Two drops of diphenylamine added; watch for persistent blue-violet." : "2 mL 1:1 H₃PO₄ added to complex Fe³⁺ and sharpen the endpoint.");
    } else if (name === "fill") {
      if (state.open) return fail("Close the stopcock before filling the burette.");
      if (state.flask && state.flask.drops) return fail("Do not refill midway through a trial. Record or rinse the flask first.");
      state.burette = 0;
      state.initial = null;
      status("Burette rinsed with dichromate, filled, tip primed without an air bubble, and funnel removed. Read the bottom of the meniscus at eye level.", "ok");
    } else if (name === "read-initial") {
      if (state.burette === null || state.open) return fail("Fill the burette and close the stopcock before reading the initial meniscus.");
      if (state.flask && state.flask.drops) return fail("The initial reading cannot be changed after dispensing.");
      state.initial = state.burette;
      status("Initial burette reading R₁ = " + state.initial.toFixed(2) + " mL recorded.", "ok");
    } else if (name === "drop") {
      if (state.open) return fail("Close the running stopcock before adding one controlled drop.");
      dispense();
    } else if (name === "swirl") {
      if (!state.flask) return fail("The flask is empty; pipette an aliquot first.");
      state.flask.mixed = true;
      status("Flask swirled. " + colour().text, colour().endpoint ? "ok" : "");
      byId("titration-station").classList.remove("is-swirling");
      if (!V.prefersReducedMotion()) window.requestAnimationFrame(function () { byId("titration-station").classList.add("is-swirling"); });
    } else if (name === "record") {
      if (state.open) return fail("Close the stopcock before reading the final meniscus.");
      if (!state.flask || !colour().endpoint) return fail("No persistent endpoint to record. Complete preparation, titrate dropwise and swirl the flask.");
      var flask = state.flask;
      var volume = Math.round((state.burette - state.initial) * 100) / 100;
      var excess = volume - equivalenceVolume(flask.normality, ALIQUOT, DICHROMATE_N);
      var valid = excess <= 0.100001;
      state[flask.source].push({ initial: state.initial, final: state.burette, volume: volume, valid: valid });
      state.flask = null;
      state.initial = null;
      renderResults();
      status("Final meniscus recorded; titre " + volume.toFixed(2) + " mL. " + (valid ? "Rinse, pipette a fresh aliquot and repeat for three concordant trials." : "Overshot: retained as a rough trial, excluded from concordant means."), valid ? "ok" : "warn");
    } else if (name === "rinse") {
      closeTap();
      state.flask = null;
      state.pipette = null;
      state.initial = null;
      status("Flask rinsed with distilled water; a wet flask does not change analyte equivalents. Prepare a fresh 10 mL aliquot.");
    } else if (name === "source-standard" || name === "source-unknown") {
      if (state.open || state.pipette || state.flask) return fail("Finish or rinse the current aliquot before changing analyte source.");
      state.source = name === "source-standard" ? "standard" : "unknown";
      status("Selected " + state.source + " analyte. Draw 10 mL with the pipette.");
    } else if (name === "reset") {
      closeTap();
      state = freshState();
      renderResults();
      status("Bench reset. Prepare a standard by weighing by difference, or explore the unknown apparatus. All readings are cleared.");
    }
    render();
  }
  Array.prototype.forEach.call(document.querySelectorAll("[data-action]"), function (button) {
    button.addEventListener("click", function () { action(button.getAttribute("data-action")); });
  });
  byId("stopcock").addEventListener("click", function () { setTap(!state.open); });
  var tapDrag = null;
  var suppressTapClick = false;
  byId("stopcock").addEventListener("pointerdown", function (event) {
    if (event.button !== undefined && event.button !== 0) return;
    tapDrag = { id: event.pointerId, x: event.clientX };
    suppressTapClick = false;
    if (event.currentTarget.setPointerCapture) event.currentTarget.setPointerCapture(event.pointerId);
  });
  byId("stopcock").addEventListener("pointermove", function (event) {
    if (!tapDrag || tapDrag.id !== event.pointerId || Math.abs(event.clientX - tapDrag.x) < 12) return;
    suppressTapClick = true;
    setTap(event.clientX > tapDrag.x);
  });
  byId("stopcock").addEventListener("click", function (event) {
    if (suppressTapClick) { event.stopImmediatePropagation(); suppressTapClick = false; }
  }, true);
  byId("stopcock").addEventListener("pointerup", function () { tapDrag = null; });
  byId("stopcock").addEventListener("pointercancel", function () { tapDrag = null; setTap(false); });
  var routes = {
    "salt:bottle": "salt", "bottle:balance": "bottle", "funnel:stock": "funnel", "bottle:stock": "transfer",
    "water:stock": "water", "acid:stock": "stock-acid", "bulb:pipette": "bulb", "pipette:stock": "pipette",
    "pipette:flask": "pipette", "acid:flask": "acid", "indicator:flask": "indicator", "phosphoric:flask": "phosphoric", "titrant:burette": "fill"
  };
  Array.prototype.forEach.call(document.querySelectorAll("[data-tool]"), function (tool) {
    var suppressClick = false;
    tool.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0) return;
      drag = { id: event.pointerId, tool: tool, x: event.clientX, y: event.clientY, moved: false };
      suppressClick = false;
      if (tool.setPointerCapture) tool.setPointerCapture(event.pointerId);
    });
    tool.addEventListener("pointermove", function (event) {
      if (!drag || drag.tool !== tool || drag.id !== event.pointerId) return;
      var horizontal = event.clientX - drag.x;
      var vertical = event.clientY - drag.y;
      if (Math.abs(horizontal) + Math.abs(vertical) > 10) drag.moved = true;
      if (!drag.moved) return;
      tool.classList.add("is-dragging");
      tool.style.transform = "translate(" + horizontal + "px," + vertical + "px)";
    });
    tool.addEventListener("pointerup", function (event) {
      if (!drag || drag.tool !== tool) return;
      var moved = drag.moved;
      drag = null;
      tool.classList.remove("is-dragging");
      tool.style.transform = "";
      if (!moved) return;
      suppressClick = true;
      tool.style.pointerEvents = "none";
      var hit = document.elementFromPoint(event.clientX, event.clientY);
      tool.style.pointerEvents = "";
      var target = hit && hit.closest("[data-target]");
      var route = target && routes[tool.getAttribute("data-tool") + ":" + target.getAttribute("data-target")];
      if (!route) { fail("That apparatus cannot be used at this target. Click the labelled tool for the same keyboard-accessible operation."); return; }
      if (route === "pipette" && target.getAttribute("data-target") === "flask" && !state.pipette) { fail("Draw analyte into the pipette before delivering to the flask."); return; }
      if (route === "pipette" && target.getAttribute("data-target") === "stock" && state.pipette) { fail("Pipette already filled. Deliver into the conical flask."); return; }
      if (route === "bottle" && state.onBalance) { fail("The bottle is already on the balance."); return; }
      action(route);
    });
    tool.addEventListener("click", function (event) { if (suppressClick) { suppressClick = false; event.stopImmediatePropagation(); } }, true);
    tool.addEventListener("pointercancel", function () { drag = null; tool.style.transform = ""; tool.classList.remove("is-dragging"); suppressClick = false; });
  });
  byId("download").addEventListener("click", function () {
    var rows = [["Idealized redox titration — calculated apparatus readings, not real measurements"], ["w1 (g)", "w2 (g)", "w3 (g)", "N standard"], [state.w1, state.w2, state.w3, state.nStandard], [], ["Source", "Trial", "R1 (mL)", "R2 (mL)", "Titre (mL)", "Endpoint quality"]];
    ["standard", "unknown"].forEach(function (source) { state[source].forEach(function (row, index) { rows.push([source, index + 1, row.initial.toFixed(2), row.final.toFixed(2), row.volume.toFixed(2), row.valid ? "endpoint" : "rough"]); }); });
    rows.push([], ["N titrant", byId("n-titrant").textContent], ["N unknown", byId("n-unknown").textContent], ["Strength", byId("strength").textContent]);
    V.downloadCSV("redox-titration-idealized.csv", rows);
  });
  document.addEventListener("visibilitychange", function () { if (document.hidden) { closeTap(); render(); status("Flow paused because the page is hidden. Reopen the stopcock explicitly to continue."); } });
  window.addEventListener("pagehide", closeTap);
  V.redox = { normalityFromMass: normalityFromMass, equivalenceVolume: equivalenceVolume, concordant: concordant, dropVolume: DROP };
  status("Operate the labelled apparatus directly: prepare the standard, fill the burette, pipette an aliquot, add reagents and titrate. No Next button or automatic readings.");
  render();
  renderResults();
})();
