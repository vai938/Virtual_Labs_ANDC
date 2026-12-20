(function () {
  "use strict";
  var bench = window.StainingBench;
  var step = bench.step;
  bench.init({
    id: "pas",
    links: { mbb: "../mbb/mbb-sim.html", feulgen: "../dna/dna-sim.html", pas: "pas-sim.html" },
    safety: "Simulation only. Real work requires supervision, gloves, a lab coat and eye protection. Periodic acid is a strong oxidiser and irritant. Schiff’s reagent stains skin and can release sulphur dioxide: keep the jar closed, in the dark, and ventilated. Use xylene and acetone in a fume hood away from flames; collect solvent waste. Do not prepare or handle these chemicals from this simulation alone.",
    result: "Expected PAS-positive field: uneven, granular magenta cytoplasm and unstained nuclei. The result demonstrates cytoplasmic polysaccharides qualitatively, not their concentration.",
    steps: bench.toWater().concat([
      step("periodic", "Oxidise in 1% periodic acid for 5 minutes at room temperature", "aldehydes", { time: [5, 5, 5], temperature: 25, roomTemperature: true, hint: "Theory protocol: 1% periodic acid, 5 min, room temperature. The model assumes room temperature is 20–25 °C (25 °C reference); this numeric range is not specified by the theory." }),
      step("water", "Rinse away all periodic acid in distilled water", "rinse"),
      step("schiff", "Schiff’s reagent: about 15 minutes, closed jar in the dark", "stain", { time: [15, 15, 15], temperature: 25, hint: "Theory protocol: about 15 min, closed jar, in the dark. No incubation temperature is specified; the model assumes ambient 25 °C." }),
      step("tap", "Develop the magenta stain in running tap water for 5–10 minutes", "wash", { time: [7, 5, 10], temperature: 25, hint: "Theory protocol: running tap water, 5–10 min, until full magenta colour develops. The model assumes ambient 25 °C." })
    ], bench.dehydrate(), bench.finish())
  });
})();
