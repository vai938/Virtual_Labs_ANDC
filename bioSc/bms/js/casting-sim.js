(function () {
  "use strict";
  function fail(message) { return { message: message, tone: "warn" }; }
  window.BioHandsOn.mount({
    id: "plastic-impression",
    model: "Qualitative casting model: pour direction, fixative drying, paste consistency and curing affect the visible tread and cracks. No percentage accuracy or evidential fitness is predicted.",
    guide: "Place the shoe in sand, document the print, build a boundary and apply a light fixative coat. Let it dry for about 5 min. In the mixing bowl use about 500 g plaster and enough water for a thin-cream paste (65 mL is this teaching model’s starting mixture, not a universal manufacturer’s ratio). Stir 1–2 min. Pour gently from the side, let set 2–3 h, lift, then leave 48 h before cleaning. Set the clock in minutes; 150 min = 2.5 h and 2880 min = 48 h.",
    tools: [
      { id: "shoe", label: "Shoe specimen", kind: "slide" },
      { id: "camera", label: "Camera + scale" },
      { id: "boundary", label: "Boundary strips" },
      { id: "fixative", label: "Fixative spray", kind: "dropper", defaults: { time: 5 } },
      { id: "plaster", label: "Plaster of Paris", defaults: { amount: 500 } },
      { id: "water", label: "Water measure", kind: "dropper", color: "#75a9c1", defaults: { amount: 65 } },
      { id: "stir", label: "Mixing spatula", defaults: { time: 2 } },
      { id: "pour", label: "Pouring bowl", defaults: { direction: "side" } },
      { id: "clock", label: "Dry / set / cure clock", kind: "clock" },
      { id: "lift", label: "Gloved lifting hands" },
      { id: "brush", label: "Soft cleaning brush" },
      { id: "inspect", label: "Magnifying lens" }
    ],
    fields: [
      { id: "amount", label: "Plaster (g) / water (mL)", min: 1, max: 1000, value: 500 },
      { id: "time", label: "Clock / mixing time (min)", min: 0, max: 4320, step: .5, value: 5 },
      { id: "direction", label: "Pour direction", value: "side", options: [{ value: "side", label: "Slowly over spatula at side" }, { value: "direct", label: "Directly onto tread" }] }
    ],
    targets: [{ id: "tray", label: "Sand impression tray" }, { id: "bowl", label: "Mixing bowl" }, { id: "cast", label: "Cast / curing board" }],
    fresh: function () { return { phase: "empty-tray", placed: false, documented: false, frame: false, fixed: false, fixTime: null, plaster: 0, water: 0, mixed: false, poured: false, setTime: 0, lifted: false, cureTime: 0, cleaned: false, inspected: false, notes: [] }; },
    act: function (state, tool, target, setting) {
      if (target === "bowl") {
        if (state.poured) return fail("The mixture is already in the print. Reset to prepare a new batch.");
        if (tool === "plaster") {
          if (state.plaster) return fail("Plaster already measured. Reset rather than double-dosing this batch.");
          state.plaster = setting.amount;
          return { message: setting.amount + " g plaster placed in the mixing bowl." };
        }
        if (tool === "water") {
          if (!state.plaster) return fail("Measure plaster into the bowl first, then add water gradually.");
          if (state.water) return fail("Water already measured. Reset to change the batch ratio.");
          state.water = setting.amount;
          return { message: setting.amount + " mL water added. Stir the paste with the spatula." };
        }
        if (tool === "stir") {
          if (!state.plaster || !state.water || state.mixed) return fail("Measure plaster and water before stirring a fresh batch.");
          state.mixed = true;
          var normalized = state.water * 500 / state.plaster;
          if (normalized < 50) state.notes.push("Paste too thick: unfilled tread recesses.");
          if (normalized > 85) state.notes.push("Paste too watery: weak, softened edges.");
          if (setting.time < 1) state.notes.push("Insufficient mixing leaves lumps and bubbles.");
          return { message: "Mixed for " + setting.time + " min. " + (normalized < 50 ? "Stiff paste barely flows." : normalized > 85 ? "Watery slurry; edges and strength will suffer." : "Thin-cream paste ready for a gentle pour."), tone: normalized < 50 || normalized > 85 || setting.time < 1 ? "warn" : "info" };
        }
        return fail("Use the plaster measure, water measure or spatula on the mixing bowl.");
      }
      if (tool === "clock") {
        if (target === "tray" && state.fixed && !state.poured && state.fixTime === null) return { wait: true, commit: function () {
          state.fixTime = setting.time;
          state.phase = "fixative-dried";
          return { message: "Fixative drying: " + setting.time + " min. " + (setting.time < 5 ? "Still tacky: loose sand may wash into plaster." : "Dry light coat binds the sand grains."), tone: setting.time < 5 ? "warn" : "info" };
        } };
        if (target === "tray" && state.poured && !state.lifted) return { wait: true, commit: function () {
          state.setTime += setting.time;
          state.phase = "setting";
          return { message: "Cast left undisturbed for " + state.setTime + " min total. " + (state.setTime < 120 ? "Still soft; premature lifting will crack it." : "Set sufficiently for a careful lift in this teaching model.") };
        } };
        if (target === "cast" && state.lifted && !state.cleaned) return { wait: true, commit: function () {
          state.cureTime += setting.time;
          state.phase = "curing";
          return { message: "Curing: " + state.cureTime + " min total. " + (state.cureTime < 2880 ? "Not yet 48 h; keep soil attached until fully hardened." : "48 h cure reached. Clean gently with the brush.") };
        } };
        return fail("Apply the clock to sprayed sand, poured plaster in the tray, or a lifted cast on the curing board.");
      }
      if (target === "tray") {
        if (tool === "shoe") {
          if (state.placed) return fail("A footprint is already present. Reset for a new impression.");
          state.placed = true;
          state.phase = "shoe-print";
          return { message: "Shoe pressed into sand and lifted. Tread impression visible; document it before casting." };
        }
        if (!state.placed) return fail("Place the shoe specimen in the sand first.");
        if (tool === "camera") {
          if (state.poured) return fail("The print is covered. Photograph before pouring plaster.");
          state.documented = true;
          return { message: "Print photographed with a scale and location recorded." };
        }
        if (tool === "boundary") {
          if (state.poured || state.frame) return fail("Boundary already present, or print already poured.");
          state.frame = true;
          return { message: "Boundary strips placed around the footprint without touching the tread." };
        }
        if (tool === "fixative") {
          if (!state.frame || state.fixed || state.poured) return fail("Build the boundary first; apply one light coat before pouring.");
          state.fixed = true;
          return { message: "Light fixative mist applied. Use the clock on the tray to let it dry." };
        }
        if (tool === "pour") {
          if (!state.mixed) return fail("Measure plaster and water, then stir a paste in the mixing bowl.");
          if (!state.frame) return fail("Build a boundary so the paste stays around the impression.");
          if (state.poured) return fail("The tray is already poured. Do not disturb it.");
          state.poured = true;
          state.phase = "poured";
          if (!state.documented) state.notes.push("Original print was not documented before covering it.");
          if (!state.fixed || state.fixTime === null || state.fixTime < 5) state.notes.push("Undried / missing fixative: grains washed into the tread.");
          if (setting.direction === "direct") state.notes.push("Direct pour erodes fine tread detail.");
          return { message: "Paste poured " + (setting.direction === "side" ? "gently from the side over a spatula" : "directly onto the tread") + ". " + (state.notes.length ? state.notes.join(" ") : "Print filled without disturbing its detail.") + " Let the cast set before lifting.", tone: state.notes.length ? "warn" : "info" };
        }
        if (tool === "lift") {
          if (!state.poured || state.lifted) return fail("Pour and leave the cast to set before lifting it once.");
          state.lifted = true;
          state.phase = "lifted";
          if (state.setTime < 120) state.notes.push("Premature lifting cracks the soft cast.");
          return { message: state.setTime < 120 ? "Cast lifted too early and cracked. Cure it to inspect the damage, or reset." : "Set cast lifted with adhering soil and placed on the curing board.", tone: state.setTime < 120 ? "warn" : "info" };
        }
        return fail("This apparatus is for the bowl or curing board, not the footprint.");
      }
      if (!state.lifted) return fail("No cast on the curing board yet. Pour, let set and lift the cast from the tray.");
      if (tool === "brush") {
        if (state.cleaned) return fail("The cast is already cleaned.");
        state.cleaned = true;
        state.phase = "cleaned";
        if (state.cureTime < 2880) state.notes.push("Early cleaning abrades the soft tread edges.");
        return { message: state.cureTime < 2880 ? "Cleaning before 48 h abrades the cast. Damage remains visible." : "Dry hardened cast gently brushed free of loose soil.", tone: state.cureTime < 2880 ? "warn" : "info" };
      }
      if (tool === "inspect") {
        if (!state.cleaned) return fail("Gently clean the cured cast before inspecting its tread.");
        state.inspected = true;
        state.phase = "inspected";
        return { message: state.notes.length ? "Magnified cast: " + state.notes.join(" ") : "Magnified cast shows continuous tread grooves and intact edges. This is a qualitative observation, not an evidential certification." };
      }
      return fail("Only the cure clock, cleaning brush and magnifier belong on the curing board.");
    },
    render: function (state, view) {
      var tray = view.art.querySelector("svg.tray");
      Array.from(view.art.querySelectorAll("svg")).forEach(function (drawing) { if (drawing !== tray) drawing.style.display = "none"; });
      var print = view.art.querySelector("#print");
      if (print) print.style.opacity = state.placed && !state.poured ? "1" : "0";
      var frame = view.art.querySelector("#frame");
      if (frame) frame.classList.toggle("is-on", state.frame);
      var mist = view.art.querySelector("#mist");
      if (mist) mist.classList.toggle("is-on", state.fixed && !state.poured);
      var cast = view.art.querySelector("#cast");
      if (cast) { cast.classList.toggle("is-poured", state.poured && !state.lifted); cast.classList.toggle("is-lifted", state.lifted); }
      var tread = view.art.querySelector("#tread");
      var castTread = view.art.querySelector("#cast-tread");
      [tread, castTread].forEach(function (group) {
        if (!group) return;
        group.replaceChildren();
        for (var index = 0; index < 17; index += 1) group.appendChild(view.svg("path", { d: "M65 " + (42 + index * 13) + "L120 " + (52 + index * 13) + "L174 " + (42 + index * 13), stroke: "#897657", "stroke-width": 4, fill: "none", opacity: group === castTread && state.notes.length ? .4 : 1 }));
      });
      var crack = view.art.querySelector("#cast-crack");
      if (crack) crack.setAttribute("d", state.lifted && state.setTime < 120 ? "M90 90l38 40-21 28 36 43" : "");
      var grain = view.art.querySelector("#grains");
      if (grain && !grain.children.length) for (var position = 0; position < 60; position += 1) grain.appendChild(view.svg("circle", { cx: 12 + position * 37 % 216, cy: 12 + position * 53 % 276, r: 1.4, fill: "#b39b75" }));
      view.targets.tray.querySelector("span").textContent = state.placed ? state.phase.replace(/-/g, " ") : "Empty sand; place shoe specimen";
      view.targets.bowl.querySelector("span").textContent = state.plaster + " g plaster + " + state.water + " mL water" + (state.mixed ? "; mixed" : "");
      view.targets.cast.querySelector("span").textContent = state.lifted ? "Lifted cast; cured " + state.cureTime + " min" : "No lifted cast";
      view.observation.textContent = state.inspected ? "Cast observation: " + (state.notes.length ? state.notes.join(" ") : "Distinct tread and intact edges; no modeled cracks.") : "Tray: " + state.phase.replace(/-/g, " ") + ". " + (state.poured ? "Plaster covers the impression; the exposed tread appears after lifting and cleaning." : "Work around the print without disturbing it.");
    }
  });
})();
