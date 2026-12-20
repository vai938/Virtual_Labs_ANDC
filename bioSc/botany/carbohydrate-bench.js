(function () {
  "use strict";
  var names = { molisch: "Molisch’s", benedict: "Benedict’s", barfoed: "Barfoed’s", seliwanoff: "Seliwanoff’s" };
  function fail(message) { return { message: message, tone: "warn" }; }
  function empty() { return { sample: null, sugar: null, volume: 0, test: null, reagent: 0, acid: false, layered: false, heat: 0, temperature: 25, location: "rack", read: false, colour: "#e0edf0", observation: "Empty", interpretable: false }; }
  function reaction(tube) {
    var mono = tube.sugar === "glucose" || tube.sugar === "fructose";
    if (tube.test === "molisch") {
      tube.interpretable = tube.acid && tube.layered && tube.reagent === 2 && tube.volume === 3;
      tube.colour = tube.acid && tube.layered ? "#ae568c" : "#ddd3b8";
      tube.observation = tube.acid && tube.layered ? "Violet ring at the interface: carbohydrate present." : "No clear ring: acid missing or layers mixed.";
    } else if (tube.test === "benedict") {
      tube.interpretable = tube.volume === 2 && tube.reagent === 2 && tube.temperature >= 95 && tube.heat >= 2 && tube.heat <= 5;
      tube.colour = mono && tube.heat >= 2 && tube.temperature >= 95 ? "#c66c3d" : "#6eacd1";
      tube.observation = tube.colour === "#c66c3d" ? "Orange / brick-red precipitate: reducing sugar." : "Blue solution; no precipitate under these conditions.";
    } else if (tube.test === "barfoed") {
      tube.interpretable = tube.volume === 2 && tube.reagent === 2 && tube.temperature >= 95 && tube.heat >= 1 && tube.heat <= 3;
      tube.colour = tube.temperature >= 95 && (mono && tube.heat >= 1 || tube.heat > 5 && tube.sugar === "sucrose") ? "#bb634e" : "#92c1d6";
      tube.observation = tube.colour === "#bb634e" ? "Red precipitate. " + (tube.heat > 3 ? "Prolonged heating is not specific for monosaccharides." : "Early reaction supports a monosaccharide.") : "No early red precipitate.";
    } else if (tube.test === "seliwanoff") {
      tube.interpretable = tube.volume >= 8 && tube.volume <= 10 && tube.reagent === 2 && tube.temperature >= 95 && tube.heat >= 1 && tube.heat <= 2;
      tube.colour = tube.temperature >= 95 && (tube.sugar === "fructose" && tube.heat >= 1 || tube.sugar === "sucrose" && tube.heat >= 3) ? "#b83357" : tube.heat > 3 && tube.sugar === "glucose" ? "#e4a9b7" : "#e7eee9";
      tube.observation = tube.colour === "#b83357" ? "Cherry-red colour. " + (tube.heat > 2 ? "Late colour may reflect hydrolysis; not a specific early ketose result." : "Rapid colour supports a ketose.") : "No rapid cherry-red colour.";
    }
  }
  var tools = [{ id: "sample", label: "Sugar sample pipette", kind: "dropper", defaults: { amount: 2 } }];
  Object.keys(names).forEach(function (test) { tools.push({ id: test, label: names[test] + " reagent", kind: "dropper", color: test === "molisch" ? "#ae568c" : "#629cba", defaults: { amount: 2 } }); });
  tools.push({ id: "acid", label: "Sulphuric acid · virtual", kind: "dropper", defaults: { amount: 1 } }, { id: "tube", label: "Selected tube carrier", kind: "tube" }, { id: "power", label: "Water-bath switch" }, { id: "clock", label: "Bath clock", kind: "clock", defaults: { time: 2, temperature: 100 } }, { id: "read", label: "White viewing card" }, { id: "identify", label: "Check unknown inference" });
  window.BioHandsOn.mount({
    id: "carbohydrate-tests",
    model: "Qualitative carbohydrate test bench. Colours, precipitates and heating thresholds are schematic teaching outcomes, not quantitative measurements. The unknown is a synthetic sample; these tests can narrow a class, not certify identity or purity.",
    guide: "Molisch: 3 mL sample + 2 drops reagent, then layer virtual sulphuric acid down a tilted tube; do not heat. Benedict: 2 mL sample + 2 mL reagent, boiling bath 2–5 min. Barfoed: 2 mL each, observe within 1–3 min. Seliwanoff: 2 mL reagent + 8–10 drops sample, observe rapid colour at 1–2 min. Select a tube before carrying it to the bath, back to the cooling rack, or to the viewing card. A tube carried to the wash beaker is emptied. Real acid handling and boiling baths require supervision and PPE; never heat a Molisch tube.",
    tools: tools,
    fields: [
      { id: "sample", label: "Sugar to pipette", value: "glucose", options: [{ value: "glucose", label: "Glucose" }, { value: "fructose", label: "Fructose" }, { value: "sucrose", label: "Sucrose" }, { value: "starch", label: "Starch" }, { value: "unknown", label: "Unknown · synthetic" }] },
      { id: "amount", label: "Sample / reagent (mL); Molisch / Seliwanoff (drops)", min: .5, max: 10, step: .5, value: 2 },
      { id: "tube", label: "Tube to carry / inspect", value: "T1", options: [1, 2, 3, 4].map(function (index) { return { value: "T" + index, label: "Tube " + index }; }) },
      { id: "time", label: "Bath heating (min)", min: 0, max: 10, step: .5, value: 2 },
      { id: "temperature", label: "Bath temperature (°C)", min: 25, max: 100, value: 100 },
      { id: "direction", label: "Molisch acid pouring", value: "side", options: [{ value: "side", label: "Tilt; layer down tube side" }, { value: "mix", label: "Pour directly and shake" }] },
      { id: "guess", label: "Unknown inference", value: "fructose", options: ["glucose", "fructose", "sucrose", "starch"].map(function (sugar) { return { value: sugar, label: sugar }; }) }
    ],
    targets: [1, 2, 3, 4].map(function (index) { return { id: "T" + index, label: "Tube " + index }; }).concat([{ id: "bath", label: "Boiling water bath" }, { id: "rack", label: "Cooling rack" }, { id: "card", label: "White observation card" }, { id: "wash", label: "Wash / waste beaker" }]),
    fresh: function () { return { phase: "empty-rack", tubes: { T1: empty(), T2: empty(), T3: empty(), T4: empty() }, power: false, records: [], result: "No tubes read yet." }; },
    act: function (state, tool, target, setting) {
      if (state.tubes[target]) {
        var tube = state.tubes[target];
        if (tube.location !== "rack") return fail("Return this tube to the rack before pipetting; do not add reagents to a hot tube.");
        if (tool === "sample") {
          if (tube.sample) return fail("Sample already present; wash the tube before changing sugar or volume.");
          tube.sample = setting.sample;
          tube.sugar = setting.sample === "unknown" ? "fructose" : setting.sample;
          tube.volume = setting.amount;
          state.phase = "sample-pipetted";
          return { message: setting.amount + " mL / selected drops of " + setting.sample + " pipetted into " + target + ". Use the appropriate protocol quantity." };
        }
        if (names[tool]) {
          if (tube.test) return fail("A test reagent is already present. Do not mix tests in one tube; wash first.");
          tube.test = tool;
          tube.reagent = setting.amount;
          tube.observation = names[tool] + " reagent added; not reacted yet.";
          return { message: names[tool] + ": " + setting.amount + (tool === "molisch" ? " drops" : " mL") + " reagent added to " + target + "." };
        }
        if (tool === "acid") {
          if (tube.test !== "molisch" || !tube.sample || tube.acid) return fail("Layer acid once only after sample and Molisch reagent. It does not belong in the other tests.");
          tube.acid = true;
          tube.layered = setting.direction === "side";
          reaction(tube);
          return { message: tube.layered ? "Tube tilted; virtual acid layered down the side. A violet interface ring appears." : "Layers mixed: no clear interface ring. Wash the tube and repeat safely.", tone: tube.layered ? "info" : "warn" };
        }
        return fail("Pipette a sample or test reagent onto this tube. Use the carrier for moving tubes.");
      }
      var selected = state.tubes[setting.tube];
      if (tool === "power" && target === "bath") { state.power = !state.power; return { message: "Water bath switched " + (state.power ? "on" : "off") + "." }; }
      if (tool === "clock" && target === "bath") {
        var heating = Object.keys(state.tubes).filter(function (id) { return state.tubes[id].location === "bath"; });
        if (!state.power || !heating.length) return fail("Switch on the water bath and carry prepared tubes into it first.");
        return { wait: true, commit: function () {
          heating.forEach(function (id) { var tube = state.tubes[id]; tube.heat += setting.time; tube.temperature = setting.temperature; reaction(tube); });
          state.phase = "heated";
          return { message: heating.join(", ") + " heated for " + setting.time + " min at " + setting.temperature + " °C. Transfer to the cooling rack before reading. Prolonged heating can destroy test specificity." };
        } };
      }
      if (tool === "tube") {
        if (target === "wash") { state.tubes[setting.tube] = empty(); state.phase = "tube-washed"; return { message: setting.tube + " emptied and rinsed. Earlier notebook observations retained." }; }
        if (!selected.sample || !selected.test) return fail("Prepare the selected tube with sample and reagent before transferring it.");
        if (target === "bath") {
          if (selected.test === "molisch") return fail("Do not heat the strongly acidic Molisch tube; read its interface on the card.");
          if (selected.location !== "rack") return fail("Selected tube is not on the rack.");
          selected.location = "bath";
          return { message: setting.tube + " placed in the water bath. Switch on and set a heating clock." };
        }
        if (target === "rack") { selected.location = "rack"; return { message: setting.tube + " transferred to the cooling rack; cooling is a grouped qualitative operation." }; }
        if (target === "card") {
          if (selected.location === "bath") return fail("Cool the selected hot tube on the rack before placing it on the card.");
          selected.location = "card";
          return { message: setting.tube + " placed against the white observation card. Use the reading tool." };
        }
      }
      if (tool === "read" && target === "card") {
        if (selected.location !== "card") return fail("Carry the selected prepared, cooled tube to the card first.");
        reaction(selected);
        selected.read = true;
        state.records = state.records.filter(function (entry) { return entry.sample !== selected.sample || entry.test !== selected.test; });
        state.records.push({ sample: selected.sample, test: selected.test, valid: selected.interpretable, observation: selected.observation });
        state.phase = "observed";
        state.result = state.records.map(function (entry) { return entry.sample + " · " + names[entry.test] + ": " + entry.observation + (entry.valid ? "" : " [Protocol conditions unsuitable; inference withheld]"); }).join("\n");
        return { message: selected.observation + (selected.interpretable ? " Protocol quantities / timing met in this model." : " Quantity, temperature or timing differs from the reference. Do not infer identity from this result."), tone: selected.interpretable ? "info" : "warn" };
      }
      if (tool === "identify" && target === "card") {
        var unknown = state.records.filter(function (entry) { return entry.sample === "unknown" && entry.valid; });
        if (unknown.length < 4) return fail("Read the synthetic unknown in all four tests with interpretable conditions before checking an inference.");
        return { message: setting.guess === "fructose" ? "The pattern supports a reducing monosaccharide with a rapid ketose reaction; fructose fits this synthetic unknown. This is not proof of real sample identity." : "That inference conflicts with the early reducing-sugar and ketose reactions. Compare all four notebook results.", tone: setting.guess === "fructose" ? "info" : "warn" };
      }
      return fail("Choose the apparatus appropriate to this destination.");
    },
    render: function (state, view) {
      var stage = view.art.querySelector("svg");
      if (!stage) { stage = view.svg("svg", { viewBox: "0 0 500 250" }); view.art.appendChild(stage); }
      stage.setAttribute("viewBox", "0 0 500 250");
      stage.setAttribute("role", "img");
      stage.removeAttribute("aria-labelledby");
      stage.removeAttribute("aria-describedby");
      stage.setAttribute("aria-label", "Four carbohydrate test tubes, observable colours and precipitates");
      stage.replaceChildren();
      Object.keys(state.tubes).forEach(function (id, index) {
        var tube = state.tubes[id];
        var horizontal = 55 + index * 120;
        var group = view.svg("g", { "data-art-target": id, tabindex: 0, role: "button", "aria-label": "Use pipette on " + id });
        group.appendChild(view.svg("path", { d: "M" + (horizontal - 20) + " 25H" + (horizontal + 20) + "V180Q" + horizontal + " 215 " + (horizontal - 20) + " 180Z", fill: "#f8fcff", stroke: "#7692a0", "stroke-width": 2 }));
        if (tube.sample || tube.test) group.appendChild(view.svg("rect", { x: horizontal - 16, y: 100, width: 32, height: 90, rx: 12, fill: tube.colour }));
        if (tube.test === "molisch" && tube.layered) group.appendChild(view.svg("rect", { x: horizontal - 16, y: 129, width: 32, height: 6, fill: "#77207f" }));
        if (["#c66c3d", "#bb634e"].includes(tube.colour)) for (var dot = 0; dot < 7; dot += 1) group.appendChild(view.svg("circle", { cx: horizontal - 12 + dot * 9 % 24, cy: 176 + dot * 3 % 14, r: 2, fill: "#8c3f26" }));
        var label = view.svg("text", { x: horizontal, y: 235, "text-anchor": "middle", fill: "#28434e" }); label.textContent = id; group.appendChild(label);
        stage.appendChild(group);
        view.targets[id].querySelector("span").textContent = (tube.sample || "empty") + (tube.test ? " · " + names[tube.test] : "") + " · " + tube.location;
      });
      view.targets.bath.querySelector("span").textContent = state.power ? "Power on; use bath clock" : "Power off";
      view.observation.textContent = state.result;
    }
  });
})();
