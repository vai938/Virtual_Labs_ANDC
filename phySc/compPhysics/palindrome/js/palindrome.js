(function () {
  "use strict";
  var MODE = "palindrome";
  var get = function (id) { return document.getElementById(id); };
  var form = get("setup");
  var rows = [];
  var shown = 0;
  var timer = null;
  var result = "";
  var prepared = false;
  function stop() {
    if (timer !== null) clearInterval(timer);
    timer = null;
    get("algorithm-run").setAttribute("aria-pressed", "false");
    get("algorithm-pause").disabled = true;
  }
  function integer(id, maxDigits) {
    var input = get(id);
    var raw = input.value.trim();
    var valid = /^[+-]?\d+$/.test(raw) && raw.replace(/^[+-]/, "").length <= maxDigits;
    input.setAttribute("aria-invalid", String(!valid));
    if (!valid) throw new Error("Enter an integer with at most " + maxDigits + " digits.");
    return BigInt(raw);
  }
  function count() {
    var value = integer("count", 3);
    if (value < 0n || value > 200n) { get("count").setAttribute("aria-invalid", "true"); throw new Error("Use a whole number from 0 to 200."); }
    return Number(value);
  }
  function compute() {
    var observations = [];
    if (MODE === "factorial") {
      var factors = count();
      var accumulator = 1n;
      for (var factor = 1; factor <= factors; factor++) { var before = accumulator; accumulator *= BigInt(factor); observations.push([factor, String(before), factor, String(accumulator)]); }
      return { rows: observations, answer: factors + "! = " + accumulator };
    }
    if (MODE === "fibonacci") {
      var terms = count();
      var first = 0n, second = 1n;
      var emitted = [];
      for (var index = 0; index < terms; index++) { var next = first + second; observations.push([index, String(first), String(second), String(next)]); emitted.push(String(first)); first = second; second = next; }
      return { rows: observations, answer: terms ? emitted.join(", ") : "Empty sequence (0 terms)." };
    }
    if (MODE === "lcm") {
      var originalFirst = integer("first", 30), originalSecond = integer("second", 30);
      var dividend = originalFirst < 0n ? -originalFirst : originalFirst;
      var divisor = originalSecond < 0n ? -originalSecond : originalSecond;
      var absoluteFirst = dividend, absoluteSecond = divisor;
      while (divisor !== 0n) { var remainder = dividend % divisor; observations.push([observations.length + 1, String(dividend), String(divisor), String(remainder)]); dividend = divisor; divisor = remainder; }
      var multiple = absoluteFirst === 0n || absoluteSecond === 0n ? 0n : (absoluteFirst / dividend) * absoluteSecond;
      return { rows: observations, answer: "gcd = " + dividend + "; lcm(" + originalFirst + ", " + originalSecond + ") = " + multiple };
    }
    var characters = Array.from(get("word").value.normalize("NFC"));
    var valid = characters.length >= 1 && characters.length <= 200;
    get("word").setAttribute("aria-invalid", String(!valid));
    if (!valid) throw new Error("Enter 1–200 Unicode code points.");
    var matches = true;
    for (var left = 0, right = characters.length - 1; left <= right; left++, right--) { var equal = characters[left] === characters[right]; observations.push([observations.length + 1, left, right, characters[left], characters[right], equal ? "Yes" : "No"]); if (!equal) { matches = false; break; } }
    return { rows: observations, answer: matches ? "The input is a palindrome." : "The input is not a palindrome." };
  }
  function draw() {
    get("algorithm-step").disabled = !prepared || shown >= rows.length;
    get("algorithm-run").disabled = !prepared || rows.length === 0;
    get("algorithm-state").textContent = !prepared ? "Prepare a valid input to begin." : "Step " + shown + " of " + rows.length + (shown ? ": " + rows[shown - 1].join(" → ") : " · ready");
    Array.prototype.forEach.call(get("algorithm-table").rows, function (row, index) { row.hidden = index >= shown; row.classList.toggle("is-current", index === shown - 1); });
    get("answer").textContent = prepared && shown === rows.length ? result : "Step through the algorithm to reveal the result.";
  }
  function step() { if (!prepared || shown >= rows.length) { stop(); return; } shown += 1; draw(); if (shown === rows.length) stop(); }
  function start() {
    stop();
    if (!prepared || !rows.length) return;
    if (shown === rows.length) { shown = 0; draw(); }
    timer = setInterval(step, window.VLab.prefersReducedMotion() ? 850 : 300);
    get("algorithm-run").setAttribute("aria-pressed", "true");
    get("algorithm-pause").disabled = false;
  }
  function prepare(event) {
    if (event) event.preventDefault();
    stop(); rows = []; shown = 0; prepared = false; result = ""; get("algorithm-table").replaceChildren();
    try { var computed = compute(); rows = computed.rows; result = computed.answer; prepared = true; get("status").textContent = "Ready. Step runs one operation; Run advances until completion."; get("status").removeAttribute("data-tone"); }
    catch (error) { get("status").textContent = error.message; get("status").setAttribute("data-tone", "error"); }
    rows.forEach(function (values) { var row = document.createElement("tr"); values.forEach(function (value) { var cell = document.createElement("td"); cell.textContent = value; row.appendChild(cell); }); get("algorithm-table").appendChild(row); });
    draw();
  }
  form.addEventListener("submit", function (event) { prepare(event); if (!window.VLab.prefersReducedMotion()) start(); });
  form.addEventListener("input", function () { stop(); prepared = false; draw(); get("status").textContent = "Input changed. Prepare & run to start a new trace."; });
  form.addEventListener("reset", function () { stop(); setTimeout(prepare, 0); });
  get("algorithm-step").addEventListener("click", function () { stop(); step(); });
  get("algorithm-run").addEventListener("click", start);
  get("algorithm-pause").addEventListener("click", stop);
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
  prepare();
})();
