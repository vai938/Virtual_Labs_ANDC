(function () {
  "use strict";
  function fail(message) { return { message: message, tone: "warn" }; }
  window.BioHandsOn.mount({
    id: "feulgen-reaction",
    model: "Qualitative Feulgen model: hydrolysis reveals DNA aldehydes; over-hydrolysis removes stainable DNA. Nuclear colour is illustrative, not a quantitative DNA assay.",
    guide: "Place Carnoy-fixed material on a slide. Bring it through graded alcohol to water. Hydrolyse in 1 N HCl at 60 °C for 7–9 min; rinse. Stain with Schiff’s reagent for 25–30 min in the dark, wash in running water for 10 min, dehydrate, clear in xylene and mount with DPX / coverslip. Carry the slide to the microscope and focus at 40×.",
    tools: [
      { id: "sample", label: "Fixed specimen", kind: "slide" },
      { id: "hydrate", label: "Alcohol series → water", kind: "dropper" },
      { id: "acid", label: "1 N HCl", kind: "dropper", defaults: { time: 8, temperature: 60, amount: 4 } },
      { id: "water", label: "Distilled-water rinse", kind: "dropper", color: "#77aebf" },
      { id: "schiff", label: "Schiff’s reagent", kind: "dropper", color: "#ae6d94", defaults: { time: 30, light: "dark", amount: 4 } },
      { id: "tap", label: "Running-water wash", kind: "dropper", color: "#77aebf", defaults: { time: 10 } },
      { id: "clock", label: "Incubation clock", kind: "clock" },
      { id: "dehydrate", label: "Alcohol series → acetone", kind: "dropper" },
      { id: "xylene", label: "Xylene (virtual only)", kind: "dropper" },
      { id: "mount", label: "DPX + coverslip", kind: "slide" },
      { id: "carrier", label: "Slide carrier", kind: "slide" },
      { id: "focus", label: "Focus knob" }
    ],
    fields: [
      { id: "sample", label: "Specimen (place to apply)", value: "paramecium", options: [{ value: "paramecium", label: "Paramecium caudatum" }, { value: "euplotes", label: "Euplotes sp." }] },
      { id: "amount", label: "Flooding quantity (drops)", min: 1, max: 10, value: 4 },
      { id: "time", label: "Incubation / wash (min)", min: 0, max: 60, value: 8 },
      { id: "temperature", label: "Hydrolysis bath (°C)", min: 20, max: 100, value: 60 },
      { id: "light", label: "Staining jar", value: "dark", options: [{ value: "dark", label: "Closed, in the dark" }, { value: "light", label: "Open, in the light" }] },
      { id: "objective", label: "Microscope objective", value: "40", options: [{ value: "10", label: "10×" }, { value: "40", label: "40×" }] },
      { id: "focus", label: "Focus dial (0–100; near 50)", min: 0, max: 100, value: 50 }
    ],
    targets: [{ id: "slide", label: "Slide / staining jar" }, { id: "microscope", label: "Microscope stage" }],
    fresh: function () { return { phase: "empty", placed: false, sample: "paramecium", hydrated: false, wet: null, acidDone: false, rinsed: false, stained: false, washed: false, dehydrated: false, cleared: false, mounted: false, nuclear: 0, potential: 0, background: false, scopeLoaded: false, viewed: false }; },
    act: function (state, tool, target, setting) {
      if (target === "microscope") {
        if (tool === "carrier") {
          if (!state.mounted) return fail("Mount the dry, cleared slide with DPX and a coverslip first.");
          state.scopeLoaded = true;
          state.viewed = false;
          return { message: "Mounted slide placed on microscope. Adjust the focus knob." };
        }
        if (tool === "focus") {
          if (!state.scopeLoaded) return fail("Carry the mounted slide to the microscope first.");
          state.viewed = Math.abs(setting.focus - 50) <= 5 && setting.objective === "40";
          state.phase = state.viewed ? "observed" : "out-of-focus";
          return { message: state.viewed ? "Focused at 40×. " + (state.nuclear > .65 ? "Macronuclei and micronuclei are magenta; cytoplasm remains unstained." : "Nuclei are faint: inspect hydrolysis and stain conditions in your notebook.") : "Use the 40× objective and focus near 50 for the high-power field.", tone: state.viewed ? "info" : "warn" };
        }
        return fail("Do not put wet reagents on the microscope. Use the staining jar.");
      }
      if (state.scopeLoaded) return fail("Reset before treating another slide; the current slide is on the microscope.");
      if (tool === "sample") {
        if (state.placed) return fail("Specimen already placed. Reset to change it.");
        state.placed = true;
        state.sample = setting.sample;
        state.phase = "fixed-specimen";
        return { message: "Carnoy-fixed " + setting.sample + " placed. Bring the specimen to water before acid hydrolysis." };
      }
      if (!state.placed) return fail("Place the fixed specimen on the slide first.");
      if (tool === "hydrate") {
        if (state.hydrated || state.acidDone) return fail("The material is already hydrated. Continue at the staining rack.");
        state.hydrated = true;
        state.phase = "hydrated";
        return { message: "Material brought down through graded alcohols into water." };
      }
      if (tool === "acid") {
        if (!state.hydrated || state.wet || state.acidDone) return fail("Hydrate first; hydrolyse once in a clean jar before staining.");
        if (setting.amount < 3) return fail("Use enough pre-warmed acid to cover the specimen (at least 3 schematic drops).");
        state.wet = "acid";
        state.pool = "#dbe9ee";
        state.phase = "acid-on-slide";
        return { message: "1 N HCl covers the specimen. Set bath temperature and apply the clock." };
      }
      if (tool === "clock") {
        if (!state.wet) return fail("No acid, Schiff’s reagent or running-water wash is active.");
        if (state.wet === "acid" && state.acidDone) return fail("Hydrolysis already completed. Rinse the acid away.");
        if (state.wet === "schiff" && state.stained) return fail("Staining already completed. Wash in running water.");
        return { wait: true, commit: function () {
          if (state.wet === "acid") {
            state.acidDone = true;
            state.potential = Math.min(1, setting.time / 7) * (setting.time > 10 ? Math.exp(-(setting.time - 10) / 5) : 1) * (Math.abs(setting.temperature - 60) <= 2 ? 1 : .25);
            state.phase = "hydrolysed";
            return { message: "Hydrolysis: " + setting.time + " min at " + setting.temperature + " °C. " + (setting.time > 10 ? "Over-hydrolysis removes stainable DNA: nuclei will be faint." : setting.time < 7 || Math.abs(setting.temperature - 60) > 2 ? "Outside the recommended conditions: fewer reactive aldehydes in this qualitative model." : "Aldehydes exposed; rinse off the acid."), tone: state.potential < .65 ? "warn" : "info" };
          }
          if (state.wet === "schiff") {
            state.stained = true;
            state.nuclear = state.potential * Math.min(1, setting.time / 25) * (setting.light === "dark" ? 1 : .55);
            state.background = true;
            state.phase = "stained";
            return { message: "Schiff’s incubation: " + setting.time + " min, " + setting.light + ". " + (state.nuclear > .65 ? "Nuclei develop magenta." : "Faint nuclei: staining or hydrolysis conditions were unsuitable.") + " Wash away unbound reagent.", tone: state.nuclear > .65 ? "info" : "warn" };
          }
          state.washed = true;
          state.background = setting.time < 10;
          state.wet = null;
          state.pool = null;
          state.phase = "washed";
          return { message: setting.time < 10 ? "Wash too short: unbound reagent leaves a pink background." : "Running-water wash removed excess reagent; cytoplasm stays unstained.", tone: setting.time < 10 ? "warn" : "info" };
        } };
      }
      if (tool === "water") {
        if (state.wet !== "acid" || !state.acidDone) return fail("Complete the timed hydrolysis before the distilled-water rinse.");
        state.rinsed = true;
        state.wet = null;
        state.pool = null;
        state.phase = "acid-rinsed";
        return { message: "Acid removed by distilled-water rinsing. The slide is ready for Schiff’s reagent." };
      }
      if (tool === "schiff") {
        if (!state.rinsed || state.wet || state.stained) return fail("Hydrolyse and remove acid first; do not contaminate Schiff’s reagent with HCl.");
        if (setting.amount < 3) return fail("Use enough Schiff’s reagent to cover the specimen.");
        state.wet = "schiff";
        state.pool = "#eec9dc";
        state.phase = "schiff-on-slide";
        return { message: "Schiff’s reagent added. Close the staining jar, keep it dark and apply the clock." };
      }
      if (tool === "tap") {
        if (!state.stained || state.wet !== "schiff") return fail("Complete Schiff’s incubation before washing in running water.");
        state.wet = "tap";
        state.pool = "#deedf0";
        return { message: "Gentle running-water wash started. Apply a 10 min clock to remove unbound stain." };
      }
      if (tool === "dehydrate") {
        if (!state.washed || state.wet || state.dehydrated) return fail("Finish the running-water wash before dehydrating the slide.");
        state.dehydrated = true;
        state.phase = "dehydrated";
        return { message: "Slide taken through ascending alcohols to absolute alcohol, then acetone. This grouped apparatus operation represents the graded series, not a single bath." };
      }
      if (tool === "xylene") {
        if (!state.dehydrated || state.cleared) return fail("Remove water through the alcohol / acetone series before clearing.");
        state.cleared = true;
        state.phase = "cleared";
        return { message: "Dry slide cleared in virtual xylene. In a real lab, solvent handling requires supervised ventilation and PPE." };
      }
      if (tool === "mount") {
        if (!state.cleared || state.mounted) return fail("Clear the dehydrated slide before mounting.");
        state.mounted = true;
        state.phase = "mounted";
        return { message: "DPX and coverslip placed. Carry the slide to the microscope." };
      }
      return fail("Use this apparatus at its appropriate destination.");
    },
    render: function (state, view) {
      window.BioStainScene.render(state, view, true);
      view.targets.slide.querySelector("span").textContent = state.phase.replace(/-/g, " ");
      view.targets.microscope.querySelector("span").textContent = state.scopeLoaded ? (state.viewed ? "40× focused field" : "Slide loaded; focus needed") : "No slide loaded";
      view.observation.textContent = state.viewed ? "Macronucleus / micronucleus: " + (state.nuclear > .65 ? "magenta" : state.nuclear > .15 ? "pale magenta" : "very faint / unstained") + ". Cytoplasm: unstained. " + (state.background ? "Pink background from incomplete washing." : "Background clear.") : "Slide: " + state.phase.replace(/-/g, " ") + ". Carry and focus the mounted slide to inspect DNA-specific nuclear staining.";
    }
  });
})();
