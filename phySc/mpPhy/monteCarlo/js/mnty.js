(function () {
  "use strict";
  var vlab = window.VLab;
  var get = function (id) { return document.getElementById(id); };
  var form = get("setup");
  var timer = null;
  var data = [];
  var shown = 0;
  var target = 0;
  var configured = false;
  var state = 1;
  var initialSeed = 1;
  var plot = null;
  function reduced() { return vlab.prefersReducedMotion(); }
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    get("step-play").textContent = "▶";
    get("step-play").setAttribute("aria-label", "Run samples");
    get("step-play").setAttribute("aria-pressed", "false");
  }
  function random() { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; }
  function nextSample() {
    var horizontal = 2 * random() - 1;
    var vertical = 2 * random() - 1;
    var inside = horizontal * horizontal + vertical * vertical <= 1;
    var count = (data.length ? data[data.length - 1].count : 0) + (inside ? 1 : 0);
    return { x: horizontal, y: vertical, inside: inside, count: count, estimate: 4 * count / (data.length + 1) };
  }
  function draw() {
    var current = shown ? data[shown - 1] : null;
    get("inside").textContent = current ? current.count : 0;
    get("outside").textContent = current ? shown - current.count : 0;
    get("total").textContent = shown;
    get("pi").textContent = current ? vlab.fmt(current.estimate, 8) : "–";
    get("step-range").max = String(target);
    get("step-range").value = String(shown);
    vlab.syncRange(get("step-range"));
    get("step-label").textContent = "Sample " + shown + " of " + target;
    get("step-range").disabled = !configured;
    get("step-prev").disabled = !configured || shown === 0;
    get("step-next").disabled = !configured || shown >= target;
    get("step-play").disabled = !configured || target === 0;
    get("download").disabled = shown === 0;
    var circles = get("points").children;
    for (var index = 0; index < circles.length; index++) circles[index].setAttribute("visibility", index < shown ? "visible" : "hidden");
    Array.prototype.forEach.call(get("table-body").rows, function (row, index) { row.hidden = index >= shown; row.classList.toggle("is-current", index === shown - 1); });
    var options = { label: "π estimate after each sample", xLabel: "Sample count", yLabel: "π estimate", series: [{ name: "Estimate", style: "line", color: 1, points: data.slice(0, shown).map(function (sample, index) { return [index + 1, sample.estimate]; }) }, { name: "π", style: "line", color: 2, points: [[0, Math.PI], [Math.max(1, shown), Math.PI]] }] };
    if (plot) plot.update(options); else plot = vlab.plot(get("conv-plot"), options);
  }
  function add() {
    if (!configured || shown >= target) { stop(); return; }
    if (shown === data.length) {
      var sample = nextSample();
      data.push(sample);
      var point = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      point.setAttribute("cx", 200 + 180 * sample.x);
      point.setAttribute("cy", 200 - 180 * sample.y);
      point.setAttribute("r", "2");
      point.setAttribute("fill", sample.inside ? "#0f6b54" : "#a74a16");
      get("points").appendChild(point);
      var row = document.createElement("tr");
      [data.length, vlab.fmt(sample.x, 6), vlab.fmt(sample.y, 6), sample.inside ? "Yes" : "No", sample.count, vlab.fmt(sample.estimate, 8), vlab.fmt(Math.abs(sample.estimate - Math.PI), 6)].forEach(function (value) { var cell = document.createElement("td"); cell.textContent = value; row.appendChild(cell); });
      get("table-body").appendChild(row);
    }
    shown += 1;
    draw();
    if (shown === target) { stop(); get("status").textContent = "Completed " + shown + " samples. Estimate: " + vlab.fmt(data[shown - 1].estimate, 8) + "."; }
  }
  function start() {
    stop();
    if (!configured || !target) return;
    if (shown === target) { shown = 0; draw(); }
    timer = setInterval(add, reduced() ? 850 : 45);
    get("step-play").textContent = "Ⅱ";
    get("step-play").setAttribute("aria-label", "Pause samples");
    get("step-play").setAttribute("aria-pressed", "true");
  }
  function prepare(event) {
    if (event) event.preventDefault();
    stop(); data = []; shown = 0; target = 0; configured = false;
    get("points").replaceChildren(); get("table-body").replaceChildren();
    var count = get("samples").value.trim() === "" ? NaN : Number(get("samples").value);
    var seed = get("seed").value.trim() === "" ? NaN : Number(get("seed").value);
    var validCount = Number.isInteger(count) && count >= 1 && count <= 2000;
    var validSeed = Number.isInteger(seed) && seed >= 1 && seed <= 4294967295;
    get("samples").setAttribute("aria-invalid", String(!validCount));
    get("seed").setAttribute("aria-invalid", String(!validSeed));
    if (!validCount || !validSeed) { get("status").textContent = "Use 1–2000 samples and an integer seed from 1 to 4294967295."; get("status").setAttribute("data-tone", "error"); draw(); return; }
    configured = true;
    state = seed >>> 0; initialSeed = state; target = count;
    get("status").textContent = "Ready. Step adds one point; Run samples continuously.";
    get("status").removeAttribute("data-tone");
    draw();
  }
  form.addEventListener("submit", function (event) { prepare(event); if (!reduced()) start(); });
  form.addEventListener("input", function () { stop(); configured = false; draw(); get("status").textContent = "Parameters changed. Submit the setup to begin a new run."; get("status").removeAttribute("data-tone"); });
  form.addEventListener("reset", function () { stop(); setTimeout(prepare, 0); });
  get("step-play").addEventListener("click", function () { if (timer === null) start(); else stop(); });
  get("step-next").addEventListener("click", function () { stop(); add(); });
  get("step-prev").addEventListener("click", function () { stop(); shown = Math.max(0, shown - 1); draw(); });
  get("step-range").addEventListener("input", function () { stop(); var requested = Number(this.value); while (data.length < requested) { shown = data.length; add(); } shown = requested; draw(); });
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
  get("download").addEventListener("click", function () { vlab.downloadCSV("monte-carlo-pi.csv", [["Monte Carlo π; seed " + initialSeed], ["Sample", "x", "y", "Inside", "Inside count", "Estimate", "Absolute error"]].concat(data.slice(0, shown).map(function (sample, index) { return [index + 1, sample.x, sample.y, sample.inside, sample.count, sample.estimate, Math.abs(sample.estimate - Math.PI)]; }))); });
  prepare();
})();
