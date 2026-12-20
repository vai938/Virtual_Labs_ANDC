(function () {
  "use strict";
  var svg = window.BioHandsOn.svg;
  function render(state, view, feulgen) {
    var smear = view.art.querySelector("#smear, #spot");
    if (smear) {
      smear.style.opacity = state.placed ? ".7" : "0";
      smear.style.fill = state.pool || "#b8b1a6";
    }
    var pool = view.art.querySelector("#pool");
    if (pool) {
      pool.classList.toggle("is-on", !!state.wet);
      pool.style.fill = state.pool || "#d8ecf1";
    }
    var cells = view.art.querySelector("#cells");
    if (!cells) return;
    cells.replaceChildren();
    view.art.classList.toggle("is-observing", !!state.scopeLoaded);
    cells.style.filter = state.viewed ? "none" : "blur(6px)";
    for (var index = 0; index < 12; index += 1) {
      var horizontal = -85 + (index % 4) * 55;
      var vertical = -78 + Math.floor(index / 4) * 72;
      if (feulgen) {
        var body = svg("g", { transform: "translate(" + horizontal + " " + vertical + ") rotate(" + (index % 3) * 24 + ")" });
        body.appendChild(svg("ellipse", { cx: 0, cy: 0, rx: state.sample === "euplotes" ? 21 : 16, ry: 29, fill: "#e8e6de", stroke: "#babbb5" }));
        var level = Math.max(0, Math.min(1, state.nuclear || 0));
        var nucleusColor = "rgb(" + Math.round(221 - 55 * level) + "," + Math.round(213 - 186 * level) + "," + Math.round(199 - 83 * level) + ")";
        body.appendChild(svg("ellipse", { cx: -2, cy: -3, rx: 9, ry: 5, fill: nucleusColor }));
        body.appendChild(svg("circle", { cx: 9, cy: -10, r: 2.5, fill: nucleusColor }));
        cells.appendChild(body);
      } else if (!state.lost) {
        var positive = state.sample === "mixed" ? index % 2 === 0 : state.sample !== "ecoli";
        var color = positive ? state.positive : state.negative;
        if (positive && state.sample !== "bsubtilis") {
          for (var cluster = 0; cluster < 5; cluster += 1) cells.appendChild(svg("circle", { cx: horizontal + (cluster % 3) * 6, cy: vertical + Math.floor(cluster / 3) * 6, r: 3.5, fill: color, stroke: "#808287", "stroke-width": .3 }));
        } else {
          cells.appendChild(svg("rect", { x: horizontal, y: vertical, width: state.sample === "bsubtilis" ? 28 : 15, height: 5, rx: 2.5, fill: color, stroke: "#808287", "stroke-width": .3, transform: "rotate(" + (index % 3) * 30 + " " + horizontal + " " + vertical + ")" }));
        }
      }
    }
    var haze = view.art.querySelector("#haze");
    if (haze) { haze.style.opacity = state.background ? ".45" : "0"; haze.style.fill = "#e6abc9"; }
  }
  window.BioStainScene = { render: render };
})();
