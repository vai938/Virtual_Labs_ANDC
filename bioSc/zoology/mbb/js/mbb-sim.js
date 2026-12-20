/*
 * Mercuric bromophenol blue (MBB) simulation: protocol and colour model for
 * the shared staining bench (../js/cytochem-bench.js).
 *
 * The model is qualitative, built on the standard behaviour of the stain:
 *   - the acidic dye binds the basic groups of all proteins, so the whole
 *     cell turns blue; the nucleus, packed with chromatin protein, looks a
 *     little denser. The colour is fully developed after about 25 min;
 *   - rinsing removes the dye that is not bound; without it the whole slide
 *     stays blue and the cells cannot be told from the background;
 *   - water left on the slide turns xylene milky.
 */
(function () {
  "use strict";

  var CB = window.CytoBench;
  var C = CB.common;

  var BODY = [233, 228, 217];
  var NUC = [221, 213, 199];
  var BLUE = [78, 112, 190];
  var DEEP = [30, 54, 132];
  var FIELD = [251, 250, 246];
  var WASH = [168, 188, 228];

  function proteinLevel(m, k) {
    return CB.clamp(m.stain * CB.reach(m, k));
  }

  var wash = C.downgrade();
  wash.short = "Wash in distilled water";
  wash.title = "Wash the fixed slide in distilled water";
  wash.button = "Wash";
  wash.reagent = "Distilled water";
  wash.qty = "Two or three changes of distilled water";
  wash.text = "Bring the Carnoy-fixed material into distilled water so that the aqueous stain reaches every cell evenly.";

  var dry = C.dehydrate();
  dry.short = "Air-dry";
  dry.title = "Air-dry the slide";
  dry.button = "Air-dry";
  dry.reagent = "Air-drying";
  dry.qty = "Room temperature, protected from dust, until completely dry";
  dry.text = "Let the slide dry completely in air. Xylene does not mix with water, so no water may remain.";

  var steps = [
    wash,
    {
      id: "stain", short: "Mercuric bromophenol blue", title: "Stain in mercuric bromophenol blue",
      button: "Apply the stain", reagent: "Mercuric bromophenol blue",
      qty: "Enough to cover the slide, in a closed staining jar",
      text: "The acidic dye binds the basic groups of the proteins in the cells. Handle the reagent with gloves: it contains mercuric chloride.",
      time: { min: 0, max: 60, step: 5, value: 30, unit: "min", hint: "Recommended: 30 min. Try 10 min to see under-staining." },
      color: "#5a7cc4",
      apply: function (m, t) {
        m.sT = t;
        m.stain = Math.min(1, t / 25);
        m.unrinsed = true;
        if (t === 0) return "No time in the stain: the cells are unstained.";
        if (m.stain < 0.6) return "Staining too short: the cells are only pale blue.";
        return "Cells stained blue; excess dye still on the slide.";
      },
      skip: function (m) { m.stain = 0; return "No stain: nothing colours the proteins, so the cells stay unstained."; }
    },
    {
      id: "rinse", short: "Rinse in tap water", title: "Rinse in tap water",
      button: "Rinse", reagent: "Tap water",
      qty: "Gentle rinse under tap water until no more colour runs off",
      text: "Rinsing removes the dye that is not bound to protein, leaving only the cells coloured.",
      apply: function (m) { m.unrinsed = false; m.bg = 0; return "Unbound dye rinsed away; only the cells stay blue."; },
      skip: function (m) {
        if (m.stain > 0) { m.bg = 0.6; return "Unbound dye left on the slide: a blue background that hides the cells."; }
        return "Nothing to rinse off.";
      }
    },
    {
      id: "dw", short: "Wash in distilled water", title: "Wash in distilled water",
      button: "Wash", reagent: "Distilled water",
      qty: "One or two changes of distilled water",
      text: "A final wash in distilled water removes the salts of the tap water.",
      apply: function (m) { m.salts = false; return "Tap-water salts removed."; },
      skip: function (m) { m.salts = true; return "Tap-water salts left on the slide dry as a faint deposit."; }
    },
    dry,
    C.clearMount(),
    C.observe("the colour of the cytoplasm and the nucleus")
  ];

  CB.init({
    steps: steps,
    start: "Start by washing the fixed slide in distilled water.",
    fresh: function () {
      return { pen: 1, water: true, haze: 0, mounted: false, stain: 0, bg: 0, unrinsed: false, salts: false, sT: 0 };
    },
    paint: function (m, k) {
      var p = proteinLevel(m, k);
      var body = CB.mix(CB.mix(BODY, WASH, m.bg), BLUE, p);
      return {
        body: body,
        granule: CB.mix(body, DEEP, 0.35 * p + 0.1),
        nucleus: CB.mix(CB.mix(NUC, WASH, m.bg), DEEP, p),
        micro: CB.mix(CB.mix(NUC, WASH, m.bg), DEEP, p),
        field: CB.mix(FIELD, WASH, m.bg),
        haze: Math.max(m.haze, m.salts ? 0.15 : 0)
      };
    },
    observe: function (m, skipped) {
      var p = proteinLevel(m, 0.5);
      var cytoSeen = CB.grade(p, "Blue", "Pale blue", "Unstained");
      var nucSeen = CB.grade(p, "Deep blue", "Pale blue", "Unstained");
      var bgSeen = m.bg > 0.2 ? "Blue" : "Clear";
      var rows = [
        { structure: "Cytoplasm", seen: cytoSeen, colour: CB.mix(BODY, BLUE, p), expected: "Blue", ok: p >= 0.6 },
        { structure: "Macronucleus", seen: nucSeen, colour: CB.mix(NUC, DEEP, p), expected: "Blue, often a little deeper", ok: p >= 0.6 },
        { structure: "Background", seen: bgSeen, colour: CB.mix(FIELD, WASH, m.bg), expected: "Clear", ok: m.bg <= 0.2 }
      ];
      var problems = [];
      if (p < 0.6) {
        if (skipped.stain || m.stain === 0) problems.push("The stain was not applied, so the proteins have nothing to colour them.");
        else problems.push("The staining time was too short (" + m.sT + " min); stain for 30 min.");
      }
      if (m.bg > 0.2) problems.push("The slide was not rinsed, so unbound dye coloured the whole field and the cells cannot be told from the background.");
      if (m.salts) problems.push("Tap-water salts were left to dry on the slide; finish with a distilled water wash.");
      problems = problems.concat(C.problems(m, skipped));
      var ok = rows.every(function (r) { return r.ok; }) && !problems.length;
      return {
        ok: ok,
        rows: rows,
        title: ok ? "Positive: total protein shown in blue" : "The stain did not give a clean result",
        text: ok ? "The cytoplasm and nucleus are blue on a clear background: protein is present throughout the cell." : problems.join(" "),
        summary: "Cytoplasm: " + cytoSeen.toLowerCase() + "; background: " + bgSeen.toLowerCase() + "."
      };
    }
  });
})();
