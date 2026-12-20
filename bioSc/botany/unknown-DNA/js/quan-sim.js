(function () {
  "use strict";
  var ids = ["B", "S1", "S2", "S3", "S4", "S5", "U"];
  function fail(message) { return { message: message, tone: "warn" }; }
  function absorbance(tube, wavelength) {
    var development = Math.min(1, tube.time / 15) * (tube.temperature >= 98 ? 1 : .3);
    return .0011 * tube.mass * development * Math.exp(-Math.pow((wavelength - 595) / 60, 2) / 2);
  }
  var tools = [
    { id: "standard", label: "DNA standard 500 µg/mL", kind: "dropper", art: "images/pippt1.svg", defaults: { amount: .2 } },
    { id: "unknown", label: "Unknown DNA", kind: "dropper", art: "images/pippt1.svg", defaults: { amount: .5 } },
    { id: "water", label: "Distilled water", kind: "dropper", art: "images/pippt1.svg", color: "#75a9c1", defaults: { amount: .8 } },
    { id: "dpa", label: "DPA reagent", kind: "dropper", art: "images/pippt1.svg", defaults: { amount: 5 } },
    { id: "rack", label: "Tube-rack carrier" },
    { id: "clock", label: "Bath incubation clock", kind: "clock", defaults: { time: 15, temperature: 100 } },
    { id: "cool", label: "Cooling rack" },
    { id: "zero", label: "Blank / zero control" },
    { id: "read", label: "Read absorbance" }
  ];
  ids.forEach(function (id) { tools.push({ id: "tube-" + id, label: "Cuvette from " + id, kind: "tube", color: "#628bbd" }); });
  window.BioHandsOn.mount({
    id: "dpa-quantification",
    model: "Illustrative DPA colorimetry model with a simulated unknown (not a real sample). Absorbance uses a declared teaching slope of 0.0011 per µg at 595 nm. Readings and curve estimates are synthetic; displayed decimals represent calculation output, not instrument precision.",
    guide: "Prepare individual tubes: B = 1 mL water; S1–S5 = 0.2, 0.4, 0.6, 0.8, 1.0 mL standard, each made to 1 mL with water; U = 0.5 mL unknown + 0.5 mL water. Add 5 mL DPA to every tube. Carry the rack to the boiling bath, incubate 15 min at 100 °C, then cool. Load blank B into the spectrophotometer, set 595 nm and zero; load and read each standard and U separately. Acidic DPA and a boiling bath require supervised PPE in a real lab.",
    tools: tools,
    fields: [
      { id: "amount", label: "Pipette volume (mL)", min: .1, max: 5, step: .1, value: .2 },
      { id: "time", label: "Bath incubation (min)", min: 0, max: 30, value: 15 },
      { id: "temperature", label: "Water bath (°C)", min: 20, max: 100, value: 100 },
      { id: "wavelength", label: "Spectrophotometer (nm)", min: 400, max: 700, value: 595 }
    ],
    targets: ids.map(function (id) { return { id: id, label: id === "B" ? "B · reagent blank" : id === "U" ? "U · unknown" : id + " · DNA standard" }; }).concat([{ id: "bath", label: "Boiling water bath", art: "images/waterBath.svg" }, { id: "instrument", label: "Spectrophotometer", art: "images/specPmeter.svg" }]),
    fresh: function () {
      var tubes = {};
      ids.forEach(function (id) { tubes[id] = { volume: 0, sample: 0, mass: 0, dpa: 0, time: 0, temperature: 20 }; });
      return { phase: "empty-rack", tubes: tubes, inBath: false, heated: false, cooled: false, loaded: null, zero: null, readings: {}, result: "No calibration readings yet." };
    },
    act: function (state, tool, target, setting) {
      if (state.tubes[target]) {
        if (state.inBath || state.heated) return fail("Do not pipette into hot or already reacted tubes. Reset to prepare a new assay.");
        var tube = state.tubes[target];
        if (tool === "standard" || tool === "unknown") {
          if (target === "B") return fail("The reagent blank must contain no DNA. Use only distilled water and DPA.");
          if (tool === "standard" && target === "U" || tool === "unknown" && target !== "U") return fail("Standards belong in S1–S5; unknown belongs only in U.");
          if (tube.sample) return fail("DNA sample already pipetted into this tube. Do not double-dose.");
          if (tube.dpa || tube.volume + setting.amount > 1.001) return fail("Prepare a total of 1 mL sample + water before adding DPA.");
          tube.sample = setting.amount;
          tube.mass = setting.amount * (tool === "standard" ? 500 : 600);
          tube.volume += setting.amount;
          state.phase = "pipetting";
          return { message: setting.amount + " mL " + tool + " pipetted into " + target + ". Make sample + water up to 1 mL." };
        }
        if (tool === "water") {
          if (tube.dpa || tube.volume + setting.amount > 1.001) return fail("That water volume would exceed the 1 mL pre-reagent total, or reagent was already added.");
          tube.volume += setting.amount;
          return { message: setting.amount + " mL water added to " + target + "; sample + water = " + tube.volume.toFixed(1) + " mL." };
        }
        if (tool === "dpa") {
          if (Math.abs(tube.volume - 1) > .001) return fail("Make this tube to 1 mL with sample and water before adding DPA.");
          if (target !== "B" && !tube.sample) return fail("DNA sample missing from this tube. Reset rather than treating a water-only standard.");
          if (tube.dpa) return fail("DPA reagent already present in this tube.");
          if (Math.abs(setting.amount - 5) > .001) return fail("This protocol uses 5 mL DPA reagent per tube, including the blank.");
          tube.dpa = setting.amount;
          return { message: "5 mL DPA added and gently mixed in " + target + ". Colour requires a timed boiling bath." };
        }
        return fail("Pipette a sample, water or DPA onto this tube. Carry cuvettes to the instrument, not into other tubes.");
      }
      if (target === "bath") {
        if (tool === "rack") {
          if (state.inBath || state.heated) return fail("Rack is already in the bath or the assay is already reacted.");
          var incomplete = ids.filter(function (id) { return !state.tubes[id].dpa; });
          if (incomplete.length) return fail("Prepare every tube before heating. DPA missing in: " + incomplete.join(", ") + ".");
          state.inBath = true;
          state.phase = "rack-in-bath";
          return { message: "Prepared rack placed in the water bath. Set temperature and incubation, then apply the clock." };
        }
        if (tool === "clock") {
          if (!state.inBath || state.heated) return fail("Put the prepared rack in the bath before one timed incubation.");
          return { wait: true, commit: function () {
            ids.forEach(function (id) { state.tubes[id].time = setting.time; state.tubes[id].temperature = setting.temperature; });
            state.heated = true;
            state.phase = "heated";
            return { message: "Bath: " + setting.time + " min at " + setting.temperature + " °C. " + (setting.time < 15 || setting.temperature < 98 ? "Under-development: standards and unknown appear pale blue." : "Blue colour developed across the DNA series; blank stays colourless.") + " Move to the cooling rack before reading.", tone: setting.time < 15 || setting.temperature < 98 ? "warn" : "info" };
          } };
        }
        if (tool === "cool") {
          if (!state.heated || state.cooled) return fail("Heat the rack before transferring it once to the cooling rack.");
          state.inBath = false;
          state.cooled = true;
          state.phase = "cooled";
          return { message: "Rack removed to cool to room temperature (grouped qualitative operation). Transfer B to a cuvette and load the instrument." };
        }
        return fail("Use the rack carrier, incubation clock or cooling rack at the water bath.");
      }
      if (tool.indexOf("tube-") === 0) {
        if (!state.cooled) return fail("Complete incubation and cool the tubes before loading a cuvette.");
        state.loaded = tool.slice(5);
        return { message: "Cuvette from " + state.loaded + " loaded. " + (state.loaded === "B" ? "Set 595 nm, then use the blank / zero control." : "Use Read absorbance at the calibrated wavelength.") };
      }
      if (tool === "zero") {
        if (state.loaded !== "B") return fail("Load the reacted and cooled reagent blank B before zeroing.");
        if (setting.wavelength !== 595) return fail("Set 595 nm for this DPA assay before zeroing.");
        state.zero = setting.wavelength;
        state.readings = {};
        state.result = "Blank zeroed. Read S1–S5 and U individually.";
        return { message: "Instrument zeroed against reagent blank at 595 nm. Previous calibration readings cleared." };
      }
      if (tool === "read") {
        if (!state.loaded) return fail("Load a cooled tube’s cuvette in the spectrophotometer first.");
        if (state.zero !== setting.wavelength) return fail("No valid blank at this wavelength. Load B and zero at 595 nm.");
        var value = absorbance(state.tubes[state.loaded], setting.wavelength);
        state.readings[state.loaded] = value;
        state.phase = "reading-" + state.loaded;
        if (ids.slice(1).every(function (id) { return state.readings[id] !== undefined; })) {
          var points = ids.slice(1, 6).map(function (id) { return [state.tubes[id].mass, state.readings[id]]; });
          var meanX = points.reduce(function (sum, point) { return sum + point[0]; }, 0) / 5;
          var meanY = points.reduce(function (sum, point) { return sum + point[1]; }, 0) / 5;
          var spread = points.reduce(function (sum, point) { return sum + Math.pow(point[0] - meanX, 2); }, 0);
          var slope = spread ? points.reduce(function (sum, point) { return sum + (point[0] - meanX) * (point[1] - meanY); }, 0) / spread : 0;
          var intercept = meanY - slope * meanX;
          var masses = points.map(function (point) { return point[0]; });
          var mass = slope > 0 ? (state.readings.U - intercept) / slope : NaN;
          if (!Number.isFinite(mass)) state.result = "No usable calibration: no colour or distinct standards. Reset and prepare a graded DNA series.";
          else if (mass < Math.min.apply(null, masses) || mass > Math.max.apply(null, masses)) state.result = "Unknown is outside your calibration range. Reset and repeat with a different unknown volume; do not extrapolate.";
          else state.result = "Synthetic standard curve: A = " + slope.toFixed(5) + " × DNA µg + " + intercept.toFixed(3) + ". Unknown ≈ " + Math.round(mass) + " µg in " + state.tubes.U.sample.toFixed(1) + " mL; concentration ≈ " + Math.round(mass / state.tubes.U.sample) + " µg/mL. This estimates a simulated sample, not real analytical accuracy.";
        }
        return { message: state.loaded + ": synthetic A595 = " + value.toFixed(3) + ". " + state.result };
      }
      return fail("Only a sample cuvette, zero control or reading control belongs at the spectrophotometer.");
    },
    render: function (state, view) {
      var tubes = view.art.querySelector("#tubes");
      if (tubes) {
        tubes.replaceChildren();
        ids.forEach(function (id, index) {
          var tube = state.tubes[id];
          var horizontal = 55 + index * 75;
          var height = Math.max(0, (tube.volume + tube.dpa) / 6 * 125);
          var blue = Math.min(1, absorbance(tube, 595) / .55);
          var group = view.svg("g", { "data-art-target": id, role: "button", tabindex: 0, "aria-label": "Use selected pipette on tube " + id });
          group.appendChild(view.svg("path", { d: "M" + (horizontal - 19) + " 35H" + (horizontal + 19) + "V194Q" + horizontal + " 228 " + (horizontal - 19) + " 194Z", fill: "#fff", stroke: "#819ba7", "stroke-width": 2 }));
          if (height) group.appendChild(view.svg("rect", { x: horizontal - 15, y: 207 - height, width: 30, height: height, rx: 10, fill: "rgb(" + Math.round(218 - 173 * blue) + "," + Math.round(234 - 125 * blue) + "," + Math.round(243 - 68 * blue) + ")" }));
          var label = view.svg("text", { x: horizontal, y: 24, "text-anchor": "middle", fill: "#29404c" });
          label.textContent = id;
          group.appendChild(label);
          tubes.appendChild(group);
          view.targets[id].querySelector("span").textContent = (tube.volume + tube.dpa).toFixed(1) + " mL total" + (tube.dpa ? "; DPA added" : "; no DPA");
        });
      }
      var bath = view.art.querySelector("#bath");
      if (bath) { bath.style.opacity = state.inBath ? "1" : "0"; bath.style.fill = "#cde5ef"; }
      view.targets.bath.querySelector("span").textContent = state.inBath ? (state.heated ? "Heated; remove and cool" : "Rack ready to incubate") : state.cooled ? "Rack removed and cooled" : "No prepared rack";
      view.targets.instrument.querySelector("span").textContent = state.loaded ? "Cuvette " + state.loaded + "; " + (state.zero ? "blank zeroed at 595 nm" : "not zeroed") : "No cuvette loaded";
      var readings = Object.keys(state.readings).map(function (id) { return id + " " + state.readings[id].toFixed(3); }).join(" · ");
      view.observation.textContent = "Synthetic A595 readings: " + (readings || "none") + ".\n" + state.result;
      var curve = view.art.querySelector("#bench-calibration");
      if (!curve) {
        curve = view.svg("svg", { id: "bench-calibration", viewBox: "0 0 340 250", role: "img", "aria-label": "Synthetic DPA calibration: DNA mass in micrograms versus absorbance at 595 nm" });
        view.art.appendChild(curve);
      }
      curve.replaceChildren();
      var points = ids.slice(1, 6).filter(function (id) { return state.readings[id] !== undefined; }).map(function (id) { return { id: id, mass: state.tubes[id].mass, value: state.readings[id] }; });
      curve.style.display = points.length ? "block" : "none";
      if (points.length) {
        var maximumMass = Math.max(500, Math.max.apply(null, points.map(function (point) { return point.mass; })));
        var maximumValue = Math.max(.6, Math.max.apply(null, points.map(function (point) { return point.value; })));
        curve.appendChild(view.svg("path", { d: "M45 20V205H320", fill: "none", stroke: "#567280", "stroke-width": 2 }));
        [["DNA µg", 220, 238], ["A595", 8, 18], ["0", 29, 223], [String(maximumMass), 285, 223], [maximumValue.toFixed(2), 2, 38]].forEach(function (item) { var label = view.svg("text", { x: item[1], y: item[2], fill: "#29404d" }); label.textContent = item[0]; curve.appendChild(label); });
        points.sort(function (first, second) { return first.mass - second.mass; });
        var coordinates = points.map(function (point) { return (45 + point.mass / maximumMass * 270) + "," + (205 - point.value / maximumValue * 180); });
        curve.appendChild(view.svg("polyline", { points: coordinates.join(" "), fill: "none", stroke: "#568d76", "stroke-width": 2 }));
        points.forEach(function (point) { curve.appendChild(view.svg("circle", { cx: 45 + point.mass / maximumMass * 270, cy: 205 - point.value / maximumValue * 180, r: 4, fill: "#345f92", "data-standard": point.id })); });
      }
    }
  });
})();
