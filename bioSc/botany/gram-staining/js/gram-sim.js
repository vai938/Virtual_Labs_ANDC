(function () {
  "use strict";
  var violet = "#65318e";
  var pink = "#d85a83";
  var pale = "#dad9d2";
  function fail(message) { return { message: message, tone: "warn" }; }
  window.BioHandsOn.mount({
    id: "gram-staining",
    model: "Qualitative Gram-stain model: stain retention and cell shapes are schematic, not measured diagnostic results.",
    guide: "Place a thin smear, air-dry, heat-fix (2–3 passes), flood with crystal violet (60 s), wash, iodine (60 s), wash, decolorizer (10–20 s), wash, safranin (45 s), wash and dry. Place immersion oil on the slide, carry it to the microscope and focus at 100×. Apply the clock to the slide while a reagent is on it; washes are separate apparatus actions.",
    timeUnit: "s",
    tools: [
      { id: "sample", label: "Bacterial specimen", kind: "slide" },
      { id: "dry", label: "Air-dry / blot", defaults: { time: 30 } },
      { id: "flame", label: "Heat-fix flame", color: "#bd7635", defaults: { amount: 2 } },
      { id: "violet", label: "Crystal violet", kind: "dropper", color: violet, defaults: { time: 60, amount: 4 } },
      { id: "iodine", label: "Gram’s iodine", kind: "dropper", color: "#9c703d", defaults: { time: 60, amount: 4 } },
      { id: "alcohol", label: "Decolorizer", kind: "dropper", defaults: { time: 15, amount: 4 } },
      { id: "safranin", label: "Safranin", kind: "dropper", color: pink, defaults: { time: 45, amount: 4 } },
      { id: "water", label: "Gentle water wash", kind: "dropper", color: "#77aebf" },
      { id: "clock", label: "Incubation clock", kind: "clock" },
      { id: "oil", label: "Immersion oil", kind: "dropper", color: "#c5ae5f", defaults: { amount: 1 } },
      { id: "carrier", label: "Slide carrier", kind: "slide" },
      { id: "focus", label: "Focus knob" }
    ],
    fields: [
      { id: "sample", label: "Specimen (place to apply)", value: "mixed", options: [{ value: "mixed", label: "Mixed cocci and rods" }, { value: "saureus", label: "S. aureus" }, { value: "bsubtilis", label: "B. subtilis" }, { value: "ecoli", label: "E. coli" }] },
      { id: "amount", label: "Drops / flame passes (1–10)", min: 1, max: 10, value: 4 },
      { id: "time", label: "Exposure / drying (s)", min: 0, max: 180, value: 60 },
      { id: "objective", label: "Microscope objective", value: "100", options: [{ value: "40", label: "40×, dry" }, { value: "100", label: "100×, oil immersion" }] },
      { id: "focus", label: "Focus dial (0–100; near 50)", min: 0, max: 100, value: 50 }
    ],
    targets: [{ id: "slide", label: "Glass slide / staining rack" }, { id: "microscope", label: "Microscope stage" }],
    fresh: function () { return { phase: "empty", sample: "mixed", placed: false, fixed: false, dry: false, wet: null, exposure: null, washed: null, positive: pale, negative: pale, lost: false, iodine: false, oil: false, scopeLoaded: false, viewed: false, decTime: null, cvTime: 0 }; },
    act: function (state, tool, target, setting) {
      if (target === "microscope") {
        if (tool === "carrier") {
          if (!state.placed || !state.dry || state.wet) return fail("The microscope needs a dry slide. Remove reagent with water and blot first.");
          if (setting.objective === "100" && !state.oil) return fail("Add immersion oil to the slide before using the 100× oil objective.");
          state.scopeLoaded = true;
          state.viewed = false;
          return { message: "Slide placed on microscope. Use the focus knob; the field is out of focus." };
        }
        if (tool === "focus") {
          if (!state.scopeLoaded) return fail("Carry the slide to the microscope first.");
          if (setting.objective === "100" && !state.oil) return fail("The 100× objective needs immersion oil.");
          state.viewed = Math.abs(setting.focus - 50) <= 5;
          state.phase = state.viewed ? "observed" : "out-of-focus";
          return { message: state.viewed ? (state.lost ? "No retained cells: washing removed the unfixed smear. Reset and heat-fix a dry smear." : "Field focused. Compare cocci and rods with the stain colours; these schematic colours are not a clinical identification.") : "Field blurred. Adjust the focus dial nearer 50.", tone: state.viewed ? "info" : "warn" };
        }
        return fail("That apparatus belongs on the staining rack, not on the microscope optics.");
      }
      if (state.scopeLoaded) return fail("Reset to prepare a fresh slide; keep wet reagents away from the microscope.");
      if (tool === "sample") {
        if (state.placed) return fail("A specimen is already on this slide. Reset to change it.");
        state.placed = true;
        state.sample = setting.sample;
        state.phase = "wet-smear";
        return { message: "Thin wet smear placed on glass. Air-dry before heat-fixing." };
      }
      if (!state.placed) return fail("Place the bacterial specimen on the glass slide first.");
      if (tool === "dry") {
        if (state.wet) return fail("Wash away the reagent before blotting; do not dry a flooded stain.");
        if (setting.time < 20) return fail("Too little drying time. A wet smear must not be passed through a flame.");
        state.dry = true;
        state.phase = "dry-slide";
        return { message: "Slide air-dried / blotted. The smear is dry." };
      }
      if (tool === "flame") {
        if (!state.dry || state.wet) return fail("Do not heat a wet slide. Air-dry it first.");
        if (state.washed || state.cvTime) return fail("Heat-fix before staining, not after applying reagents.");
        if (setting.amount < 2 || setting.amount > 3) return fail("Use 2–3 brief flame passes; excessive heating damages morphology.");
        state.fixed = true;
        return { message: "Dry smear heat-fixed with " + setting.amount + " brief passes." };
      }
      if (tool === "clock") {
        if (!state.wet) return fail("Flood the slide with a stain before starting its exposure clock.");
        if (state.exposure !== null) return fail("This exposure is complete. Wash before adding another reagent.");
        return { wait: true, commit: function () {
          state.exposure = setting.time;
          if (state.wet === "violet") {
            state.cvTime = setting.time;
            state.positive = state.negative = setting.time < 30 ? "#aa89c2" : violet;
          } else if (state.wet === "iodine") state.iodine = setting.time >= 45;
          else if (state.wet === "alcohol") {
            state.decTime = setting.time;
            state.negative = setting.time < 10 ? violet : pale;
            state.positive = !state.iodine || setting.time > 30 ? pale : (state.cvTime < 30 ? "#aa89c2" : violet);
          } else if (state.wet === "safranin") {
            if (state.negative === pale) state.negative = setting.time >= 30 ? pink : "#e8b2c3";
            if (state.positive === pale) state.positive = setting.time >= 30 ? pink : "#e8b2c3";
          }
          return { message: "Exposure: " + setting.time + " s. " + (state.wet === "alcohol" && (setting.time < 10 || setting.time > 30) ? "Decolorization outside the teaching range: too short leaves rods purple; too long strips positive cells too." : "Stain retention updated. Wash gently with water now."), tone: setting.time === 0 ? "warn" : "info" };
        } };
      }
      if (tool === "water") {
        if (!state.fixed) {
          state.lost = true;
          state.phase = "cells-washed-off";
          return fail("Unfixed cells washed off the slide. The lost smear cannot be recovered; reset.");
        }
        if (!state.wet) return fail("No reagent to wash off.");
        if (state.exposure === null) return fail("The stain has not been incubated. Apply the clock before washing.");
        state.washed = state.wet;
        state.wet = null;
        state.exposure = null;
        state.pool = null;
        state.dry = false;
        state.phase = "washed-" + state.washed;
        return { message: "Gentle wash removed excess reagent without scrubbing the smear." };
      }
      if (tool === "oil") {
        if (!state.dry || state.wet || state.washed !== "safranin") return fail("Finish the stain, wash and dry the slide before adding immersion oil.");
        state.oil = true;
        return { message: "Immersion oil placed on the dry stained smear. Carry the slide to the microscope." };
      }
      var previous = { violet: null, iodine: "violet", alcohol: "iodine", safranin: "alcohol" };
      if (!(tool in previous)) return fail("Choose a reagent, drying tool or clock for this slide.");
      if (state.lost) return fail("The cells have washed off. Reset to prepare another smear.");
      if (!state.fixed) return fail("Air-dry and heat-fix the specimen before staining.");
      if (state.wet) return fail("One reagent is already on the slide. Incubate it, then wash before changing reagents.");
      if (state.washed !== previous[tool]) return fail("Wrong reagent for the current slide: use crystal violet → wash → iodine → wash → decolorizer → wash → safranin.");
      if (setting.amount < 3) return fail("Too few drops to flood this smear. Use at least 3 drops in this schematic bench.");
      state.wet = tool;
      state.dry = false;
      state.exposure = null;
      state.pool = tool === "violet" ? violet : tool === "iodine" ? "#a47d48" : tool === "safranin" ? pink : "#d6e4eb";
      state.phase = "flooded-" + tool;
      return { message: "Smear flooded with " + tool + ". Start the incubation clock, then wash separately." };
    },
    render: function (state, view) {
      window.BioStainScene.render(state, view, false);
      view.targets.slide.querySelector("span").textContent = state.placed ? (state.wet ? state.wet + " on slide" : state.phase.replace(/-/g, " ")) : "Empty glass slide";
      view.targets.microscope.querySelector("span").textContent = state.scopeLoaded ? (state.viewed ? "Focused field" : "Slide loaded; focus needed") : "No slide loaded";
      view.observation.textContent = state.viewed ? "Observed colours: Gram-positive cells " + (state.positive === violet ? "purple" : state.positive === pale ? "unstained" : "pale / pink") + "; Gram-negative rods " + (state.negative === violet ? "purple (under-decolorized)" : state.negative === pale ? "unstained" : "pink") + ". " + (state.lost ? "The field contains no retained cells." : "Cell positions and morphology are illustrative.") : "Slide state: " + state.phase.replace(/-/g, " ") + ". Observe colours only after carrying and focusing the slide.";
    }
  });
})();
