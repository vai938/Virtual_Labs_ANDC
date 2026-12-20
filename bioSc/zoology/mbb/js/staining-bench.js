(function () {
  "use strict";
  var SVG = "http://www.w3.org/2000/svg";
  var reagents = [
    ["water", "Distilled water", "#c4e5ed"], ["tap", "Running tap water", "#a0cbd7"],
    ["alcohol100", "Absolute alcohol", "#e8dfc7"], ["alcohol90", "90% alcohol", "#e8dfc7"],
    ["alcohol70", "70% alcohol", "#e8dfc7"], ["alcohol50", "50% alcohol", "#e8dfc7"], ["alcohol30", "30% alcohol", "#e8dfc7"],
    ["hcl", "1 N HCl", "#edcb9f"], ["periodic", "1% periodic acid", "#e5cfb0"],
    ["mbb", "Mercuric bromophenol blue", "#567db9"], ["schiff", "Colourless Schiff’s reagent", "#eee6df"],
    ["spent", "Pink / spent Schiff’s reagent", "#e0a0bc"], ["acetone", "Acetone", "#e8dfc7"],
    ["xylene", "Xylene", "#dad5b8"], ["dpx", "DPX mountant", "#e5d19b"]
  ];
  function label(reagent) {
    var found = reagents.find(function (item) { return item[0] === reagent; });
    return found ? found[1] : reagent;
  }
  function step(reagent, title, effect, extra) { return Object.assign({ reagent: reagent, title: title, effect: effect }, extra || {}); }
  function toWater() {
    return [100, 90, 70, 50, 30].map(function (strength) {
      return step("alcohol" + strength, "Bring to water: " + (strength === 100 ? "absolute" : strength + "%") + " alcohol", "hydrateAlcohol");
    }).concat([step("water", "Bring to distilled water", "hydrate")]);
  }
  function dehydrate() {
    return [step("water", "Rinse in distilled water before dehydration", "rinse")].concat([30, 50, 70, 90, 100].map(function (strength) {
      return step("alcohol" + strength, "Dehydrate: " + (strength === 100 ? "absolute" : strength + "%") + " alcohol", "dehydrateAlcohol");
    }), [step("acetone", "Finish dehydration in acetone", "dehydrate")]);
  }
  function finish() {
    return [step("xylene", "Clear the dry slide in xylene", "clear"), step("dpx", "Apply DPX and lower a coverslip", "mount"), step("observe", "Examine the mounted slide under the microscope", "observe")];
  }
  function init(protocol) {
    var root = document.querySelector("[data-staining-bench]");
    if (!root) return;
    var state;
    var drag = null;
    var suppressClick = false;
    var renderedIndex = -1;
    var reduce = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: true };
    var bottles = reagents.map(function (item) {
      return '<button type="button" class="sb-bottle" data-reagent="' + item[0] + '" draggable="true" aria-pressed="false" style="--reagent:' + item[2] + '">' +
        '<svg viewBox="0 0 44 64" aria-hidden="true"><path d="M15 3h14v11l7 8v35H8V22l7-8Z"/><path class="sb-bottle__liquid" d="M10 30h24v25H10Z"/><path class="sb-bottle__cap" d="M14 2h16v8H14Z"/></svg><span>' + item[1] + '</span></button>';
    }).join("");
    root.innerHTML = '<div class="sb-intro"><p class="sb-eyebrow">Interactive cytochemistry · qualitative model</p><h2>Prepare the slide. Read the cells.</h2>' +
      '<p>Select a bottle, then apply it to the slide; or drag a bottle/dropper onto the glass. Water bottles wash the slide. Set virtual treatment conditions before running the bath. No real chemicals are used.</p>' +
      '<nav class="sb-links" aria-label="Staining benches"><a href="' + protocol.links.mbb + '">Protein · MBB</a><a href="' + protocol.links.feulgen + '">DNA · Feulgen</a><a href="' + protocol.links.pas + '">Polysaccharide · PAS</a></nav></div>' +
      '<div class="sb-layout"><section class="sb-workspace" aria-labelledby="sb-workspace-title"><div class="sb-section-head"><h3 id="sb-workspace-title">Slide workbench</h3>' +
      '<label for="sb-specimen">Specimen <select id="sb-specimen"><option value="paramecium">Paramecium</option><option value="euplotes">Euplotes</option></select></label></div>' +
      '<p class="sb-instruction" id="sb-instruction"></p><div class="sb-apparatus"><div class="sb-slide-station"><button class="sb-slide" type="button" id="sb-slide" aria-describedby="sb-selection sb-slide-help">' +
      '<svg viewBox="0 0 300 150" role="img" aria-labelledby="sb-slide-desc"><desc id="sb-slide-desc">Glass slide carrying Carnoy-fixed ciliates; apply a selected reagent here.</desc>' +
      '<rect class="sb-glass" x="20" y="62" width="260" height="76" rx="4"/><rect class="sb-frost" x="20" y="62" width="54" height="76" rx="4"/>' +
      '<ellipse id="sb-spot" cx="180" cy="100" rx="50" ry="22"/><rect id="sb-pool" x="86" y="68" width="188" height="64" rx="10"/>' +
      '<g class="sb-dropper"><path d="M172 6h16v14a8 8 0 0 1-16 0z"/><path d="M176 26h8v18l-4 8-4-8z"/><circle cx="180" cy="58" r="3.5"/></g>' +
      '<rect id="sb-coverslip" x="113" y="76" width="134" height="48" rx="2"/></svg><span>Apply selected reagent to slide</span></button>' +
      '<p id="sb-slide-help">Touch: select then tap the slide. Keyboard: Tab to a bottle, Enter/Space to select, then activate the slide or Apply button. Arrow keys move and select within the rack.</p><p id="sb-slide-state"></p></div>' +
      '<figure class="sb-microscope"><svg id="sb-field" viewBox="-150 -150 300 300" role="img" aria-labelledby="sb-field-desc"><desc id="sb-field-desc">Live qualitative microscope field, initially unstained.</desc>' +
      '<defs><clipPath id="sb-field-clip"><circle r="138"/></clipPath></defs><circle id="sb-field-bg" r="138"/><g id="sb-cells" clip-path="url(#sb-field-clip)"></g><circle id="sb-haze" r="138"/><circle class="sb-field-ring" r="138"/></svg>' +
      '<figcaption><strong>Live microscope</strong><label for="sb-objective">Objective <select id="sb-objective"><option value="10">10× · locate cells</option><option value="40" selected>40× · inspect stain</option></select></label><span id="sb-field-summary"></span></figcaption></figure></div>' +
      '<section class="sb-rack" aria-labelledby="sb-rack-title"><div class="sb-section-head"><h3 id="sb-rack-title">Reagent rack</h3><span>Some bottles are deliberately incorrect.</span></div><div class="sb-bottles" role="group" aria-label="Select a reagent">' + bottles + '</div></section></section>' +
      '<aside class="sb-controls" aria-labelledby="sb-controls-title"><h3 id="sb-controls-title">Treatment station</h3><p id="sb-progress"></p><progress id="sb-progress-bar" aria-label="Protocol progress"></progress>' +
      '<p id="sb-selection">No reagent selected.</p><div class="sb-actions"><button type="button" id="sb-apply">Apply selected</button><button type="button" id="sb-wash">Wash with selected water</button></div>' +
      '<fieldset id="sb-bath"><legend>Virtual bath / incubation jar</legend><p id="sb-treatment-hint"></p><label for="sb-time">Treatment time (minutes)</label><input id="sb-time" type="number" min="0" max="120" step="0.5" value="30">' +
      '<label for="sb-temperature">Temperature (°C)</label><input id="sb-temperature" type="number" min="10" max="80" step="1" value="25"><label class="sb-check"><input id="sb-dark" type="checkbox" checked> Closed jar, in the dark (Schiff)</label>' +
      '<p id="sb-bath-state">Bath empty.</p><button type="button" id="sb-incubate">Run virtual treatment</button></fieldset><div class="sb-actions"><button type="button" id="sb-dry">Air-dry completely</button><button type="button" id="sb-observe">Place on microscope</button></div>' +
      '<p id="sb-status" role="status" aria-live="polite" aria-atomic="true"></p><div class="sb-actions sb-secondary"><button type="button" id="sb-omit">Omit current treatment</button><button type="button" id="sb-reset">Reset / fresh slide</button></div>' +
      '<details><summary>Exact protocol plan</summary><ol id="sb-plan"></ol></details></aside></div>' +
      '<section class="sb-results" aria-labelledby="sb-result-title"><h3 id="sb-result-title">Microscope interpretation</h3><p id="sb-verdict" data-outcome="provisional">Place the slide on the microscope at any time to inspect it.</p><dl id="sb-result-readout"></dl>' +
      '<p class="sb-model-note">Qualitative teaching model, not measured microscopy, DNA quantitation or validated reaction kinetics. Treatment minutes advance immediately in virtual time. Only the stated protocol windows are authoritative; other effects and ambient-temperature responses are illustrative.</p></section>' +
      '<details class="sb-record" open><summary>Procedure record <span id="sb-record-count">0 actions</span></summary><ol id="sb-log"></ol></details><section class="sb-safety" aria-labelledby="sb-safety-title"><h3 id="sb-safety-title">Chemical safety · simulation only</h3><p>' + protocol.safety + '</p></section>' +
      '<div id="sb-drag-ghost" class="sb-drag-ghost" hidden aria-hidden="true"><svg viewBox="0 0 32 80"><path d="M8 2h16v20H8Z"/><path d="M12 22h8v32l-4 14-4-14Z"/><circle cx="16" cy="75" r="4"/></svg></div>';
    function find(id) { return root.querySelector("#sb-" + id); }
    function current() { return protocol.steps[state.index]; }
    function complete() { return state.index >= protocol.steps.length; }
    function status(message, level) { find("status").textContent = message; find("status").dataset.level = level || "info"; }
    function record(action, effect, level) {
      var entry = document.createElement("li"); entry.textContent = action + " — " + effect; entry.dataset.level = level || "info";
      find("log").appendChild(entry); state.actions += 1;
      find("record-count").textContent = state.actions + (state.actions === 1 ? " action" : " actions"); status(effect, level);
    }
    function issue(message) { if (state.issues.indexOf(message) < 0) state.issues.push(message); }
    function mix(first, second, amount) {
      return "rgb(" + first.map(function (value, index) { return Math.round(value + (second[index] - value) * Math.max(0, Math.min(1, amount))); }).join(",") + ")";
    }
    function svgNode(tag, attributes, parent) {
      var element = document.createElementNS(SVG, tag);
      Object.keys(attributes).forEach(function (name) { element.setAttribute(name, attributes[name]); }); parent.appendChild(element); return element;
    }
    function drawCells() {
      find("cells").replaceChildren();
      [[-65, -60, -25], [42, -66, 30], [-52, 49, 18], [65, 46, -20]].forEach(function (position) {
        var group = svgNode("g", { transform: "translate(" + position[0] + " " + position[1] + ") rotate(" + position[2] + ")" }, find("cells"));
        var width = state.specimen === "euplotes" ? 34 : 24;
        svgNode("ellipse", { "class": "sb-cell", rx: width, ry: 43, stroke: "#83908d", "stroke-width": 1 }, group);
        for (var index = 0; index < 14; index += 1) {
          var angle = index * Math.PI / 7;
          svgNode("path", { d: "M" + width * Math.cos(angle) + " " + 43 * Math.sin(angle) + "l" + 5 * Math.cos(angle) + " " + 5 * Math.sin(angle), stroke: "#98a4a0", "stroke-width": 1 }, group);
        }
        for (var granule = 0; granule < 12; granule += 1) svgNode("circle", { "class": "sb-granule", cx: Math.sin(granule * 2.4) * width * 0.65, cy: Math.cos(granule * 1.8) * 32, r: 2.7 }, group);
        svgNode("ellipse", { "class": "sb-nucleus", cx: 2, cy: -4, rx: 10, ry: state.specimen === "euplotes" ? 24 : 15 }, group);
        svgNode("circle", { "class": "sb-nucleus", cx: 13, cy: -18, r: 3 }, group);
      });
    }
    function paint() {
      var strength = state.stain * state.penetration * (1 - state.damage);
      var dye = protocol.id === "mbb" ? [43, 83, 164] : [164, 28, 107];
      var body = mix([229, 227, 213], dye, strength * (protocol.id === "pas" ? 0.65 : 1));
      var nucleus = mix([211, 217, 208], dye, protocol.id === "pas" ? 0 : strength);
      root.querySelectorAll(".sb-cell").forEach(function (cell) { cell.setAttribute("fill", body); });
      root.querySelectorAll(".sb-nucleus").forEach(function (cell) { cell.setAttribute("fill", nucleus); });
      root.querySelectorAll(".sb-granule").forEach(function (cell) { cell.setAttribute("fill", mix([202, 210, 191], dye, strength)); });
      find("field-bg").setAttribute("fill", mix([250, 249, 243], dye, state.background));
      find("haze").setAttribute("fill", "#fff"); find("haze").setAttribute("opacity", state.haze);
      find("spot").setAttribute("fill", mix([223, 223, 207], dye, strength));
      var selected = reagents.find(function (item) { return item[0] === (state.pending || state.selected); });
      find("pool").setAttribute("fill", selected ? selected[2] : "#b5d8e3"); find("pool").setAttribute("opacity", state.pending ? 0.65 : state.wet ? 0.2 : 0);
      find("coverslip").style.opacity = state.mounted ? "1" : "0";
      var grade = strength >= 0.7 ? "strong" : strength > 0.1 ? "weak" : "unstained";
      var summary = protocol.id === "mbb" ? "Whole cell: " + grade + " blue protein stain." : "Cytoplasm: " + grade + " granular magenta PAS stain; nuclei unstained.";
      if (state.background > 0.1) summary += " Unwashed reagent colours the background.";
      if (state.haze > 0.1) summary += " Cloudy preparation: water remained before xylene.";
      find("field-summary").textContent = summary; find("field-desc").textContent = summary;
      find("slide-state").textContent = (state.mounted ? "Coverslip mounted" : state.cleared ? "Cleared in xylene" : state.wet ? "Slide wet" : "Slide dry") + (state.pending ? " · " + label(state.pending) + " in treatment jar" : "");
      root.dataset.strength = strength.toFixed(3);
    }
    function render() {
      root.dataset.step = String(state.index); root.dataset.complete = String(complete()); root.dataset.pending = state.pending || "";
      var treatment = current();
      find("instruction").textContent = treatment ? treatment.title : "Protocol complete. Inspect your field and procedure record, or reset for a fresh slide.";
      find("progress").textContent = "Completed " + state.index + " / " + protocol.steps.length + " treatments";
      find("progress-bar").max = protocol.steps.length; find("progress-bar").value = state.index;
      find("selection").textContent = state.selected ? "Selected: " + label(state.selected) : "No reagent selected.";
      root.querySelectorAll("[data-reagent]").forEach(function (bottle) { bottle.setAttribute("aria-pressed", String(bottle.dataset.reagent === state.selected)); bottle.disabled = complete() || Boolean(state.pending); });
      ["apply", "wash", "slide", "dry", "omit"].forEach(function (name) { find(name).disabled = complete() || Boolean(state.pending); });
      find("incubate").disabled = !state.pending; find("time").disabled = !treatment || !treatment.time; find("temperature").disabled = !treatment || !treatment.time;
      find("dark").disabled = !treatment || treatment.reagent !== "schiff";
      find("bath-state").textContent = state.pending ? label(state.pending) + " loaded. Set conditions, then run treatment." : "Bath empty. Apply the indicated reagent to load a timed treatment.";
      if (renderedIndex !== state.index) {
        renderedIndex = state.index; find("time").value = treatment && treatment.time ? treatment.time[0] : 0; find("temperature").value = treatment && treatment.temperature ? treatment.temperature : 25;
        find("treatment-hint").textContent = treatment && treatment.hint ? treatment.hint : "No incubation time is specified for this action in the theory protocol. Apply the reagent directly.";
      }
      root.querySelectorAll("#sb-plan li").forEach(function (item, index) { item.dataset.done = String(index < state.index); if (index === state.index) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current"); });
      paint();
    }
    function advance() { state.index += 1; state.pending = null; state.selected = null; render(); }
    function wrong(reagent) {
      var expected = current();
      var message = "Wrong reagent / order: " + label(reagent) + ". Expected " + (expected.reagent === "dry" ? "complete air-drying" : expected.reagent === "observe" ? "microscope observation" : label(expected.reagent)) + ".";
      if (reagent === "water" || reagent === "tap") { state.wet = true; state.background *= 0.7; message += " This rinse is not the required treatment; the protocol has not advanced."; }
      else {
        state.damage = Math.max(state.damage, reagent === "hcl" || reagent === "periodic" ? 0.7 : 0.35); state.background = Math.max(state.background, 0.4);
        issue("Wrong chemical or order compromised this slide; use Reset for a clean comparison.");
        if (reagent === "schiff") message += " Schiff’s reagent without the required aldehyde-forming treatment gives no specific reaction.";
        if (reagent === "spent") message += " Pink Schiff’s reagent is inactive: use colourless reagent.";
        message += " Sample compromised; reset is recommended.";
      }
      record("Applied " + label(reagent), message, "error"); render();
    }
    function perform(treatment) {
      var message = treatment.title + ".";
      var level = "success";
      switch (treatment.effect) {
        case "hydrateAlcohol": state.wet = true; break;
        case "hydrate": state.wet = true; state.penetration = state.hydrationIncomplete ? 0.5 : 1; message = "Hydrated in distilled water; aqueous reagents can reach the cells."; break;
        case "rinse": state.wet = true; state.acid = false; message = "Distilled water removed residual acid / salts."; break;
        case "wash": state.wet = true; state.background = 0; message = "Running tap water removed unbound stain; the field is clear."; break;
        case "dehydrateAlcohol": state.wet = true; break;
        case "dehydrate": state.wet = state.dehydrationIncomplete; message = state.wet ? "Incomplete alcohol series: residual water remains before clearing." : "Alcohol series and acetone removed the water."; break;
        case "dry": state.wet = false; message = "Slide air-dried completely; ready for xylene."; break;
        case "clear": state.cleared = true; state.haze = state.wet ? 0.7 : 0; if (state.wet) { message = "Water remained: xylene turned milky. Dry / dehydrate completely before clearing; reset for a clean mount."; issue(message); level = "warning"; } else message = "Dry slide cleared in xylene."; break;
        case "mount": state.mounted = true; message = "DPX applied and coverslip lowered at an angle. " + (state.cleared ? "Preparation mounted." : "Clearing was omitted: poor optical clarity."); if (!state.cleared) state.haze = Math.max(state.haze, 0.3); break;
      }
      record(treatment.title, message, level); advance();
    }
    function apply(reagent) {
      if (complete()) { status("This slide is complete. Reset to start again."); return; }
      if (state.pending) { status("Run the loaded treatment before adding another reagent.", "warning"); return; }
      if (!reagent) { status("Select a reagent bottle first, then apply it to the glass slide.", "warning"); return; }
      if (reagent !== current().reagent) { wrong(reagent); return; }
      if (current().time) { state.pending = reagent; record("Loaded " + label(reagent), "Reagent covers the slide. Set time / temperature and run the virtual treatment."); render(); }
      else perform(current());
    }
    function incubate() {
      if (!state.pending) { status("Load the timed reagent onto the slide first.", "warning"); return; }
      var treatment = current();
      var duration = Number(find("time").value);
      var temperature = Number(find("temperature").value);
      if (!find("time").value.trim() || !find("temperature").value.trim() || !Number.isFinite(duration) || !Number.isFinite(temperature) || duration < 0 || duration > 120 || temperature < 10 || temperature > 80) {
        status("Enter a finite treatment time from 0–120 minutes and temperature from 10–80 °C. The bath remains loaded.", "error"); return;
      }
      var low = treatment.time[1]; var high = treatment.time[2]; var reference = treatment.temperature || 25;
      var ambient = treatment.roomTemperature && temperature >= 20 && temperature <= 25;
      var effective = ambient ? duration : duration * Math.pow(2, (temperature - reference) / 10);
      var dose = Math.min(1, effective / low);
      var under = duration < low || effective < low; var over = duration > high || effective > high;
      if (over) dose *= Math.max(0.05, Math.exp(-(Math.max(duration, effective) - high) / Math.max(high, 5)));
      var message = under ? "Under-treatment: too little exposure; expect weak staining." : over ? "Over-treatment: excessive exposure; expect weakened specificity / staining." : "Treatment within the protocol window.";
      if (treatment.roomTemperature && (temperature < 20 || temperature > 25)) { message += " The protocol specifies room temperature; 20–25 °C is this model’s ambient assumption, not a prescribed range."; issue("Periodic acid oxidation was not at modelled room temperature."); }
      if (under || over) issue(treatment.title + ": " + (under ? "under-treatment" : "over-treatment") + " at " + duration + " min / " + temperature + " °C.");
      if (treatment.effect === "aldehydes") {
        state.aldehydes = dose * state.penetration; state.acid = true; state.wet = true;
        if (over) message += " Excess oxidation can reduce the available aldehyde reaction sites in this qualitative model.";
        message += " Aldehyde groups exposed for Schiff’s reagent.";
      } else if (treatment.effect === "stain") {
        state.stain = dose * (protocol.id === "mbb" ? 1 : state.aldehydes) * (state.acid ? 0.65 : 1); state.background = 0.55; state.wet = true;
        if (protocol.id !== "mbb") {
          if (state.aldehydes === 0) message += " No aldehyde-forming treatment: no specific magenta reaction (negative control).";
          if (state.acid) { message += " Residual acid carried into Schiff’s reagent weakened the reaction."; issue("Acid rinse omitted before Schiff’s reagent."); }
          if (!find("dark").checked) { state.stain *= 0.5; message += " Open / illuminated jar: keep Schiff’s reagent closed and in the dark."; issue("Schiff’s reagent was not in a closed, dark jar."); }
        }
        message += " Unbound stain remains; wash as specified.";
      } else if (treatment.effect === "wash") {
        state.wet = true; state.background = under ? 0.35 : 0;
        message += under ? " Incomplete wash leaves a pink background." : " Full magenta colour developed; unbound reagent removed.";
      }
      record(label(state.pending) + ": " + duration + " min at " + temperature + " °C", message, under || over || state.issues.length ? "warning" : "success"); advance();
    }
    function observe() {
      if (current() && current().reagent === "observe") advance();
      var clean = complete() && state.mounted && state.cleared && Number(root.dataset.strength) >= 0.7 && state.background < 0.1 && state.haze < 0.1 && !state.issues.length;
      var verdict = find("verdict"); verdict.dataset.outcome = !complete() ? "provisional" : clean ? "success" : "problem";
      verdict.textContent = !complete() ? "Provisional field — preparation is not complete. " + find("field-summary").textContent : clean ? protocol.result : "Protocol / staining problem. " + (state.issues.join(" ") || "Specific stain is weak or absent.") + " " + find("field-summary").textContent;
      find("result-readout").replaceChildren();
      [["Visible stain", find("field-summary").textContent], ["Preparation", state.mounted ? "Mounted in DPX" : "Not yet mounted"], ["Interpretation", complete() ? clean ? "Expected qualitative result" : "Do not infer absence of the target from a failed protocol" : "Finish the protocol before interpreting"]].forEach(function (row) {
        var term = document.createElement("dt"); var value = document.createElement("dd"); term.textContent = row[0]; value.textContent = row[1]; find("result-readout").append(term, value);
      });
      record("Microscope " + find("objective").value + "×", verdict.textContent, clean ? "success" : "info");
    }
    function omit() {
      if (state.pending || complete()) return;
      var treatment = current();
      if (treatment.reagent === "observe") { status("Inspect the slide to finish; observation cannot be omitted.", "warning"); return; }
      var message = "Omitted " + treatment.title + "."; issue(message);
      if (treatment.effect === "hydrateAlcohol" || treatment.effect === "hydrate") { state.hydrationIncomplete = true; state.penetration = 0.5; message += " Uneven reagent penetration."; }
      if (treatment.effect === "dehydrateAlcohol" || treatment.effect === "dehydrate") { state.dehydrationIncomplete = true; state.wet = true; message += " Residual water can cloud xylene."; }
      if (treatment.effect === "dry") { state.wet = true; message += " Residual water can cloud xylene."; }
      if (treatment.effect === "aldehydes") { state.aldehydes = 0; message += " No aldehydes: Schiff’s reagent will not give the specific reaction (negative control)."; }
      if (treatment.effect === "wash") { state.background = Math.max(state.background, 0.45); message += " Unbound stain leaves a coloured background."; }
      if (treatment.effect === "clear" || treatment.effect === "mount") state.haze = Math.max(state.haze, 0.3);
      record("Omission", message, "warning"); advance();
    }
    function select(reagent) { if (state.pending || complete()) return; state.selected = reagent; render(); status("Selected " + label(reagent) + ". Apply to the slide or drag the dropper onto the glass."); }
    function reset() {
      drag = null; suppressClick = false; renderedIndex = -1; find("drag-ghost").hidden = true; find("slide").classList.remove("sb-slide--over");
      state = { index: 0, selected: null, pending: null, specimen: find("specimen").value, penetration: 1, wet: true, aldehydes: 0, stain: 0, damage: 0, background: 0, haze: 0, acid: false, mounted: false, cleared: false, hydrationIncomplete: false, dehydrationIncomplete: false, issues: [], actions: 0 };
      find("dark").checked = true; find("objective").value = "40"; find("cells").setAttribute("transform", "scale(1)");
      find("log").replaceChildren(); find("record-count").textContent = "0 actions"; find("result-readout").replaceChildren();
      find("verdict").dataset.outcome = "provisional"; find("verdict").textContent = "Fresh Carnoy-fixed slide, unstained. Place it on the microscope at any time to inspect it.";
      drawCells(); render(); status("Fresh slide. " + current().title + ". Choose a reagent to begin.");
    }
    function overSlide(event) {
      var bounds = find("slide").getBoundingClientRect();
      return bounds.width > 0 && bounds.height > 0 && event.clientX >= bounds.left && event.clientX <= bounds.right && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    }
    root.querySelectorAll("[data-reagent]").forEach(function (bottle) {
      bottle.addEventListener("click", function () { if (!suppressClick) select(bottle.dataset.reagent); });
      bottle.addEventListener("keydown", function (event) {
        var rack = Array.from(root.querySelectorAll("[data-reagent]")); var index = rack.indexOf(bottle);
        if (["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].indexOf(event.key) < 0) return;
        event.preventDefault();
        var next = event.key === "Home" ? 0 : event.key === "End" ? rack.length - 1 : (index + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1) + rack.length) % rack.length;
        if (!rack[next].disabled) { rack[next].focus(); select(rack[next].dataset.reagent); }
      });
      bottle.addEventListener("pointerdown", function (event) { if (event.button !== 0 || bottle.disabled) return; drag = { reagent: bottle.dataset.reagent, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false }; if (bottle.setPointerCapture) bottle.setPointerCapture(event.pointerId); });
      bottle.addEventListener("dragstart", function (event) { drag = null; find("drag-ghost").hidden = true; select(bottle.dataset.reagent); if (event.dataTransfer) { event.dataTransfer.setData("text/plain", bottle.dataset.reagent); event.dataTransfer.effectAllowed = "copy"; } });
    });
    document.addEventListener("pointermove", function (event) {
      if (!drag || event.pointerId !== drag.pointerId || (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 8)) return;
      drag.moved = true; var ghost = find("drag-ghost"); ghost.hidden = false; ghost.style.left = event.clientX - 16 + "px"; ghost.style.top = event.clientY - 55 + "px"; find("slide").classList.toggle("sb-slide--over", overSlide(event));
    });
    document.addEventListener("pointerup", function (event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      var finished = drag; drag = null; find("drag-ghost").hidden = true; find("slide").classList.remove("sb-slide--over");
      if (!finished.moved) return;
      suppressClick = true; window.setTimeout(function () { suppressClick = false; }, 0);
      if (overSlide(event)) { select(finished.reagent); apply(finished.reagent); } else status("Drop cancelled: release over the glass slide, or select and Apply.", "warning");
    });
    document.addEventListener("pointercancel", function () { drag = null; find("drag-ghost").hidden = true; find("slide").classList.remove("sb-slide--over"); });
    find("slide").addEventListener("dragover", function (event) { event.preventDefault(); find("slide").classList.add("sb-slide--over"); });
    find("slide").addEventListener("dragleave", function () { find("slide").classList.remove("sb-slide--over"); });
    find("slide").addEventListener("drop", function (event) {
      event.preventDefault(); find("slide").classList.remove("sb-slide--over"); var reagent = event.dataTransfer && event.dataTransfer.getData("text/plain");
      if (!reagents.some(function (item) { return item[0] === reagent; })) { status("Drop a reagent from this bench’s rack.", "warning"); return; } select(reagent); apply(reagent);
    });
    find("slide").addEventListener("click", function () { if (!suppressClick) apply(state.selected); });
    find("apply").addEventListener("click", function () { apply(state.selected); });
    find("wash").addEventListener("click", function () { if (state.selected !== "water" && state.selected !== "tap") { status("Select distilled or running tap water before washing.", "warning"); return; } apply(state.selected); });
    find("incubate").addEventListener("click", incubate);
    find("dry").addEventListener("click", function () { if (current() && current().reagent === "dry") perform(current()); else if (!complete()) record("Air-dry", "Wrong order: air-drying is only specified after the final distilled-water wash in MBB.", "error"); });
    find("observe").addEventListener("click", observe); find("omit").addEventListener("click", omit); find("reset").addEventListener("click", reset); find("specimen").addEventListener("change", reset);
    find("objective").addEventListener("change", function () { find("cells").setAttribute("transform", find("objective").value === "10" ? "scale(0.65)" : "scale(1)"); });
    protocol.steps.forEach(function (treatment) { var item = document.createElement("li"); item.textContent = treatment.title; find("plan").appendChild(item); });
    root.classList.toggle("sb-reduced-motion", reduce.matches);
    if (reduce.addEventListener) reduce.addEventListener("change", function (event) { root.classList.toggle("sb-reduced-motion", event.matches); });
    reset();
  }
  window.StainingBench = { init: init, step: step, toWater: toWater, dehydrate: dehydrate, finish: finish };
})();
