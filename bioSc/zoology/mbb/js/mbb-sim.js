(function () {
  "use strict";
  var bench = window.StainingBench;
  var step = bench.step;
  bench.init({
    id: "mbb",
    links: { mbb: "mbb-sim.html", feulgen: "../dna/dna-sim.html", pas: "../pas/pas-sim.html" },
    safety: "Simulation only. Mercuric bromophenol blue contains highly toxic mercuric chloride. Real work requires supervision, gloves, a lab coat and eye protection. Avoid skin contact; collect ALL mercury stain and rinses separately, never down a sink. Use xylene in a fume hood away from flames and collect solvent waste. Wash hands after the practical. Do not prepare or handle these chemicals from this simulation alone.",
    result: "Expected MBB-positive field: the whole cell stains blue, demonstrating total protein. A clear background and transparent DPX mount allow the cells to be distinguished.",
    steps: [
      step("water", "Wash the Carnoy-fixed slide in distilled water", "hydrate"),
      step("mbb", "Stain with mercuric bromophenol blue for 30 minutes", "stain", { time: [30, 30, 30], temperature: 25, hint: "Theory protocol: 30 min. No incubation temperature is specified; the model assumes ambient 25 °C. Other exposures illustrate under-/over-treatment, not validated kinetics." }),
      step("tap", "Rinse in tap water to remove unbound dye", "wash"),
      step("water", "Wash the slides in distilled water", "rinse"),
      step("dry", "Air-dry the slide completely", "dry")
    ].concat(bench.finish())
  });
})();
