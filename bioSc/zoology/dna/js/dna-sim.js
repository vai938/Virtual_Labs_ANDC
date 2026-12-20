/*
 * Feulgen reaction simulation: protocol and colour model for the shared
 * staining bench (../js/cytochem-bench.js).
 *
 * The model is qualitative, built on the standard behaviour of the stain:
 *   - mild hydrolysis in 1 N HCl at 60 °C removes purines from DNA and frees
 *     the aldehyde groups of deoxyribose; the yield is full after about
 *     7 min. Beyond about 10 min the depurinated DNA itself is broken down
 *     and washed out of the nucleus, so the colour falls away;
 *   - Schiff's reagent binds those aldehydes and the magenta colour is fully
 *     developed after about 25 min;
 *   - RNA gives no reactive aldehydes under these conditions, so the
 *     cytoplasm stays colourless;
 *   - unbound reagent left on the slide re-oxidises in air and tints the whole
 *     field pink.
 */
(function () {
  "use strict";

  var CB = window.CytoBench;
  var C = CB.common;

  var BODY = [233, 228, 217];
  var NUC = [221, 213, 199];
  var MAGENTA = [166, 27, 116];
  var FIELD = [251, 250, 246];
  var PINK = [236, 192, 215];

  function nucleusLevel(m, k) {
    return CB.clamp(m.ald * m.dna * m.schiff * (m.acid ? 0.85 : 1) * CB.reach(m, k));
  }

  var dehydrate = C.dehydrate();
  dehydrate.text = "Rinse in distilled water, then take the slide up the alcohol series to absolute alcohol and acetone to remove all the water before clearing.";
  dehydrate.qty = "Distilled water, then 30%, 50%, 70%, 90%, absolute alcohol and acetone; about 1 to 2 min in each";

  var steps = [
    C.downgrade(),
    {
      id: "hydrolysis", short: "Hydrolyse in 1 N HCl", title: "Acid hydrolysis: 1 N HCl at 60 °C",
      button: "Hydrolyse", reagent: "1 N HCl",
      qty: "Enough pre-warmed 1 N HCl to cover the slide, at 60 °C",
      text: "Mild hydrolysis removes the purine bases from DNA and unmasks the aldehyde groups of deoxyribose. Timing is critical.",
      time: { min: 0, max: 30, step: 1, value: 8, unit: "min", hint: "Recommended: 7 to 9 min. Try 3 min or 20 min to see what goes wrong." },
      color: "#e7eef0", tag: "60 °C",
      apply: function (m, t) {
        m.hT = t;
        m.ald = Math.min(1, t / 7);
        m.dna = t <= 10 ? 1 : Math.exp(-(t - 10) / 5);
        if (t === 0) return "No time in acid: no aldehyde groups freed.";
        if (t < 4) return "Hydrolysis too short: few aldehyde groups freed, so the staining will be weak.";
        if (t < 7) return "Hydrolysis a little short: the staining will be lighter than it should be.";
        if (t <= 10) return "Purines removed and the aldehyde groups of deoxyribose unmasked.";
        if (t <= 16) return "Over-hydrolysis: some DNA has been extracted from the nuclei, so the staining will be weaker.";
        return "Far too long: most of the DNA has been hydrolysed out of the nuclei; little or no colour will develop.";
      },
      skip: function (m) { m.ald = 0; return "No hydrolysis: the deoxyribose aldehydes stay masked, so Schiff’s reagent will have nothing to react with."; }
    },
    {
      id: "rinse", short: "Rinse in distilled water", title: "Rinse in distilled water",
      button: "Rinse", reagent: "Distilled water",
      qty: "Two or three changes of distilled water",
      text: "Wash the slide in distilled water to remove all traces of acid before the stain.",
      apply: function (m) { m.acid = false; return "Acid removed."; },
      skip: function (m) { m.acid = true; return "Acid carried over into Schiff’s reagent: staining slightly weaker."; }
    },
    {
      id: "schiff", short: "Schiff’s reagent", title: "Stain in Schiff’s reagent, in the dark",
      button: "Apply Schiff’s reagent", reagent: "Schiff’s reagent",
      qty: "Enough to cover the slide, in a closed jar kept in the dark",
      text: "The colourless reagent binds the free aldehyde groups and forms a magenta compound wherever there is DNA.",
      time: { min: 0, max: 60, step: 5, value: 30, unit: "min", hint: "Recommended: 25 to 30 min." },
      color: "#f4eef2", dark: true, tag: "In the dark",
      apply: function (m, t) {
        m.sT = t;
        m.schiff = Math.min(1, t / 25);
        m.unwashed = true;
        if (m.ald * m.dna < 0.1) return "Little or no colour: there are no free aldehydes for the reagent to bind.";
        if (m.schiff < 0.6) return "Colour still developing: nuclei only pale magenta. Stain for longer.";
        return "Nuclei turning magenta; the cytoplasm stays colourless.";
      },
      skip: function (m) { m.schiff = 0; return "No Schiff’s reagent: nothing colours the aldehydes, so the nuclei stay unstained."; }
    },
    {
      id: "wash", short: "Wash in running tap water", title: "Wash in running tap water",
      button: "Wash", reagent: "Running tap water",
      qty: "About 10 min under gently running tap water",
      text: "Washing removes the unbound reagent so that it cannot re-oxidise on the slide and colour everything pink.",
      apply: function (m) { m.unwashed = false; m.bg = 0; return "Unbound reagent washed away; the background is clear."; },
      skip: function (m) {
        if (m.schiff > 0) { m.bg = 0.45; return "Unbound Schiff’s reagent left on the slide re-oxidises and gives a diffuse pink background."; }
        return "Nothing to wash off.";
      }
    },
    dehydrate,
    C.clearMount(),
    C.observe("the colour of the macronucleus, the micronucleus and the cytoplasm")
  ];

  // Every reason the nucleus is under-stained, most fundamental first.
  function explainNucleus(m, skipped) {
    if (skipped.hydrolysis || m.ald === 0) return ["Without acid hydrolysis no aldehyde groups are freed, so Schiff’s reagent cannot colour the DNA. A slide treated this way is the usual negative control for the Feulgen reaction."];
    var out = [];
    if (skipped.schiff) out.push("Schiff’s reagent was skipped, so nothing coloured the aldehyde groups.");
    if (m.dna < 0.9) out.push("Hydrolysis was too long (" + m.hT + " min): the DNA was broken down and extracted from the nuclei. Keep to 7 to 9 min at 60 °C.");
    else if (m.ald < 0.9) out.push("Hydrolysis was too short (" + m.hT + " min): too few aldehyde groups were freed. Hydrolyse for 7 to 9 min at 60 °C.");
    if (!skipped.schiff && m.schiff < 0.6) out.push("Schiff’s reagent was left on for too short a time (" + m.sT + " min); stain for 25 to 30 min.");
    if (m.acid) out.push("Acid carried into the stain weakened it; rinse well after hydrolysis.");
    return out;
  }

  CB.init({
    steps: steps,
    start: "Start by bringing the slide down to water.",
    fresh: function () {
      return { pen: 1, water: false, haze: 0, mounted: false, ald: 0, dna: 1, acid: false, schiff: 0, bg: 0, unwashed: false, hT: 0, sT: 0 };
    },
    paint: function (m, k) {
      var n = nucleusLevel(m, k);
      var body = CB.mix(BODY, PINK, m.bg);
      return {
        body: body,
        granule: CB.mix(body, [205, 196, 182], 0.35),
        nucleus: CB.mix(CB.mix(NUC, PINK, m.bg), MAGENTA, n),
        micro: CB.mix(CB.mix(NUC, PINK, m.bg), MAGENTA, n),
        field: CB.mix(FIELD, PINK, m.bg * 0.8),
        haze: m.haze
      };
    },
    observe: function (m, skipped) {
      var n = nucleusLevel(m, 0.5);
      var nucColour = CB.mix(NUC, MAGENTA, n);
      var nucSeen = CB.grade(n, "Magenta", "Pale magenta", "Unstained");
      var cytoSeen = m.bg > 0.2 ? "Diffuse pink" : "Colourless";
      var rows = [
        { structure: "Macronucleus", seen: nucSeen, colour: nucColour, expected: "Magenta", ok: n >= 0.6 },
        { structure: "Micronucleus", seen: nucSeen, colour: nucColour, expected: "Magenta (small dot beside the macronucleus)", ok: n >= 0.6 },
        { structure: "Cytoplasm", seen: cytoSeen, colour: CB.mix(BODY, PINK, m.bg), expected: "Colourless", ok: m.bg <= 0.2 }
      ];
      var problems = [];
      if (n < 0.6) problems = problems.concat(explainNucleus(m, skipped));
      if (m.bg > 0.2) problems.push("The slide was not washed after Schiff’s reagent, so leftover reagent tinted the whole field pink and the cytoplasm looks falsely positive.");
      problems = problems.concat(C.problems(m, skipped));
      var ok = rows.every(function (r) { return r.ok; }) && !problems.length;
      return {
        ok: ok,
        rows: rows,
        title: ok ? "Feulgen positive: DNA shown in the nucleus" : (skipped.hydrolysis ? "Negative control: no Feulgen reaction" : "The reaction did not give a clean result"),
        text: ok ? "The macronucleus and micronucleus are magenta and the cytoplasm is colourless: DNA is confined to the nucleus." : problems.join(" "),
        summary: "Macronucleus: " + nucSeen.toLowerCase() + "; cytoplasm: " + cytoSeen.toLowerCase() + "."
      };
    }
  });
})();
