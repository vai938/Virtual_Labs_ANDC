/*
 * Periodic acid–Schiff (PAS) reaction simulation: protocol and colour model
 * for the shared staining bench (../js/cytochem-bench.js).
 *
 * The model is qualitative, built on the standard behaviour of the stain:
 *   - 1% periodic acid oxidises the 1,2-glycol groups of polysaccharides to
 *     aldehydes; the yield is full after about 5 min at room temperature.
 *     Much longer oxidation starts to over-oxidise the aldehydes, so the
 *     colour weakens a little;
 *   - Schiff's reagent binds the aldehydes and the magenta colour is fully
 *     developed after about 12 min;
 *   - polysaccharide lies in granules throughout the cytoplasm, so the
 *     cytoplasm stains unevenly and the nucleus stays unstained;
 *   - periodic acid carried into Schiff's reagent weakens it, and unbound
 *     reagent left on the slide re-oxidises and tints the field pink.
 */
(function () {
  "use strict";

  var CB = window.CytoBench;
  var C = CB.common;

  var BODY = [233, 228, 217];
  var NUC = [226, 220, 208];
  var ROSE = [218, 132, 184];
  var MAGENTA = [160, 26, 112];
  var FIELD = [251, 250, 246];
  var PINK = [236, 192, 215];

  function carbLevel(m, k) {
    return CB.clamp(m.ox * m.schiff * (m.acid ? 0.85 : 1) * CB.reach(m, k));
  }

  var dehydrate = C.dehydrate();
  dehydrate.text = "Rinse in distilled water, then take the slide up the alcohol series to absolute alcohol and acetone to remove all the water before clearing.";
  dehydrate.qty = "Distilled water, then 30%, 50%, 70%, 90%, absolute alcohol and acetone; about 1 to 2 min in each";

  var steps = [
    C.downgrade(),
    {
      id: "periodic", short: "Oxidise in periodic acid", title: "Oxidise in 1% periodic acid",
      button: "Oxidise", reagent: "1% periodic acid",
      qty: "Enough to cover the slide, at room temperature",
      text: "Periodic acid breaks the C–C bond of the 1,2-glycol groups in polysaccharides and turns them into aldehyde groups.",
      time: { min: 0, max: 20, step: 1, value: 5, unit: "min", hint: "Recommended: 5 min. Skip this step to see the negative control." },
      color: "#eef0e4",
      apply: function (m, t) {
        m.pT = t;
        m.ox = Math.min(1, t / 5) * (t > 10 ? Math.exp(-(t - 10) / 25) : 1);
        if (t === 0) return "No time in periodic acid: no aldehyde groups formed.";
        if (t < 3) return "Oxidation too short: few aldehyde groups formed, so the staining will be weak.";
        if (t <= 10) return "1,2-glycol groups oxidised to aldehydes.";
        return "Prolonged oxidation: some aldehydes are over-oxidised, so the staining will be a little weaker.";
      },
      skip: function (m) { m.ox = 0; return "No oxidation: no aldehyde groups formed, so Schiff’s reagent will find nothing to react with."; }
    },
    {
      id: "rinse", short: "Rinse in distilled water", title: "Rinse in distilled water",
      button: "Rinse", reagent: "Distilled water",
      qty: "Two or three changes of distilled water",
      text: "Wash the slide in distilled water to remove all traces of periodic acid before the stain.",
      apply: function (m) { m.acid = false; return "Periodic acid removed."; },
      skip: function (m) { m.acid = true; return "Periodic acid carried over into Schiff’s reagent: staining slightly weaker."; }
    },
    {
      id: "schiff", short: "Schiff’s reagent", title: "Stain in Schiff’s reagent, in the dark",
      button: "Apply Schiff’s reagent", reagent: "Schiff’s reagent",
      qty: "Enough to cover the slide, in a closed jar kept in the dark",
      text: "The colourless reagent binds the new aldehyde groups and forms a magenta compound wherever there is polysaccharide.",
      time: { min: 0, max: 40, step: 1, value: 15, unit: "min", hint: "Recommended: 15 min." },
      color: "#f4eef2", dark: true, tag: "In the dark",
      apply: function (m, t) {
        m.sT = t;
        m.schiff = Math.min(1, t / 12);
        if (m.ox < 0.1) return "Little or no colour: there are no aldehyde groups for the reagent to bind.";
        if (m.schiff < 0.6) return "Colour still developing: cytoplasm only pale pink. Stain for longer.";
        return "Cytoplasm turning magenta in patches; the nucleus stays unstained.";
      },
      skip: function (m) { m.schiff = 0; return "No Schiff’s reagent: nothing colours the aldehydes, so the cells stay unstained."; }
    },
    {
      id: "wash", short: "Wash in running tap water", title: "Wash in running tap water",
      button: "Wash", reagent: "Running tap water",
      qty: "5 to 10 min under gently running tap water",
      text: "Washing removes the unbound reagent and lets the full magenta colour develop.",
      apply: function (m) { m.bg = 0; return "Unbound reagent washed away; the background is clear."; },
      skip: function (m) {
        if (m.schiff > 0) { m.bg = 0.45; return "Unbound Schiff’s reagent left on the slide re-oxidises and gives a diffuse pink background."; }
        return "Nothing to wash off.";
      }
    },
    dehydrate,
    C.clearMount(),
    C.observe("the colour of the cytoplasm and of the nucleus")
  ];

  CB.init({
    steps: steps,
    start: "Start by bringing the slide down to water.",
    fresh: function () {
      return { pen: 1, water: false, haze: 0, mounted: false, ox: 0, acid: false, schiff: 0, bg: 0, pT: 0, sT: 0 };
    },
    paint: function (m, k) {
      var c = carbLevel(m, k);
      var base = CB.mix(BODY, PINK, m.bg);
      var body = CB.mix(base, ROSE, c * (0.55 + 0.35 * k));
      return {
        body: body,
        granule: CB.mix(base, MAGENTA, c),
        nucleus: CB.mix(NUC, PINK, m.bg),
        micro: CB.mix(NUC, PINK, m.bg),
        field: CB.mix(FIELD, PINK, m.bg * 0.8),
        haze: m.haze
      };
    },
    observe: function (m, skipped) {
      var c = carbLevel(m, 0.5);
      var cytoSeen = CB.grade(c, "Magenta, uneven and granular", "Pale pink", "Unstained");
      var nucSeen = m.bg > 0.2 ? "Pink tinge" : "Unstained";
      var rows = [
        { structure: "Cytoplasm", seen: cytoSeen, colour: CB.mix(BODY, MAGENTA, c * 0.8), expected: "Magenta, uneven", ok: c >= 0.6 },
        { structure: "Macronucleus", seen: nucSeen, colour: CB.mix(NUC, PINK, m.bg), expected: "Unstained", ok: m.bg <= 0.2 }
      ];
      var problems = [];
      if (c < 0.6) {
        if (skipped.periodic || m.ox === 0) problems.push("Without periodic acid no aldehyde groups are formed, so Schiff’s reagent cannot colour the polysaccharides. A slide treated this way is the negative control for the PAS reaction.");
        else {
          if (skipped.schiff) problems.push("Schiff’s reagent was skipped, so nothing coloured the aldehyde groups.");
          if (m.pT < 5 && m.ox < 0.9) problems.push("Oxidation was too short (" + m.pT + " min); oxidise for 5 min.");
          else if (m.ox < 0.9) problems.push("Oxidation was too long (" + m.pT + " min) and over-oxidised the aldehydes; keep to 5 min.");
          if (!skipped.schiff && m.schiff < 0.6) problems.push("Schiff’s reagent was left on for too short a time (" + m.sT + " min); stain for 15 min.");
          if (m.acid) problems.push("Periodic acid carried into the stain weakened it; rinse well after oxidation.");
        }
      }
      if (m.bg > 0.2) problems.push("The slide was not washed after Schiff’s reagent, so leftover reagent tinted the whole field, nucleus included, pink.");
      problems = problems.concat(C.problems(m, skipped));
      var ok = rows.every(function (r) { return r.ok; }) && !problems.length;
      return {
        ok: ok,
        rows: rows,
        title: ok ? "PAS positive: polysaccharides shown in the cytoplasm" : (skipped.periodic ? "Negative control: no PAS reaction" : "The reaction did not give a clean result"),
        text: ok ? "The cytoplasm is unevenly magenta and the nucleus is unstained: polysaccharides are spread through the cytoplasm." : problems.join(" "),
        summary: "Cytoplasm: " + cytoSeen.toLowerCase() + "; nucleus: " + nucSeen.toLowerCase() + "."
      };
    }
  });
})();
