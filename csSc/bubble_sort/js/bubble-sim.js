/*
 * Bubble sort visualiser.
 *
 * The algorithm is the program on the experiment page:
 *
 *     for i in range(n):
 *         for j in range(n - i - 1):
 *             if array[j] > array[j + 1]:      (< for descending order)
 *                 swap array[j] and array[j + 1]
 *
 * The last outer iteration makes no comparisons, so the passes counted are
 * the n − 1 that compare something. With "stop early" ticked, the sort ends
 * after the first pass that makes no swaps.
 *
 * The whole sort is recorded first as a list of comparison events; the
 * stepper then replays it. Each element keeps an id so that equal values
 * can be followed and swaps can be animated.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };
  var MIN_N = 2;
  var MAX_N = 20;
  var NUMBER = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
  var PRESETS = {
    example: [-2, 45, 0, 11, -9],
    sorted: [3, 8, 12, 19, 25, 31, 40],
    reverse: [40, 31, 25, 19, 12, 8, 3],
    duplicates: [5, 3, 8, 3, 5, 1, 8]
  };

  var run = null;      // the recorded sort
  var at = 0;          // step shown: 0 = start, k = after event k
  var timer = null;

  /* ---------- Model ---------- */
  function parseArray(text) {
    var raw = String(text).trim();
    if (raw === "") return { error: "Enter 2 to 20 numbers separated by commas, for example 5, 1, 4, 2." };
    var parts = raw.split(",");
    if (parts.length < MIN_N) return { error: "Enter at least 2 numbers separated by commas: one number is already sorted." };
    if (parts.length > MAX_N) return { error: "Enter at most 20 numbers; you entered " + parts.length + "." };
    var values = [];
    for (var i = 0; i < parts.length; i++) {
      var item = parts[i].trim().replace(/[−–]/g, "-");
      if (item === "") return { error: "Item " + (i + 1) + " is empty. Remove the extra comma or add a number." };
      if (!NUMBER.test(item)) return { error: "Item " + (i + 1) + ", “" + item.slice(0, 12) + "”, is not a number. Use digits, a decimal point and a minus sign only." };
      var v = Number(item);
      if (!Number.isFinite(v) || Math.abs(v) > 1e9) return { error: "Item " + (i + 1) + " is too large. Use numbers between −1 000 000 000 and 1 000 000 000." };
      values.push(v);
    }
    return { values: values };
  }

  function outOfOrder(x, y, desc) {
    return desc ? x < y : x > y;
  }

  function countInversions(values, desc) {
    var c = 0;
    for (var i = 0; i < values.length; i++) {
      for (var j = i + 1; j < values.length; j++) if (outOfOrder(values[i], values[j], desc)) c++;
    }
    return c;
  }

  function bubbleTrace(values, desc, early) {
    var arr = values.map(function (v, i) { return { id: i, v: v }; });
    var n = arr.length;
    var events = [];
    var passes = [];
    var comps = 0;
    var swaps = 0;
    var stoppedEarly = false;
    for (var i = 0; i < n; i++) {
      var inner = n - i - 1;
      if (inner <= 0) break;                     // the empty last pass
      var passComps = 0;
      var passSwaps = 0;
      for (var j = 0; j < inner; j++) {
        var a = arr[j].v;
        var b = arr[j + 1].v;
        var swapped = outOfOrder(a, b, desc);
        if (swapped) {
          var t = arr[j];
          arr[j] = arr[j + 1];
          arr[j + 1] = t;
          swaps++;
          passSwaps++;
        }
        comps++;
        passComps++;
        events.push({
          pass: i + 1, j: j, a: a, b: b, swapped: swapped,
          arr: arr.slice(), comps: comps, swaps: swaps,
          endOfPass: j === inner - 1, sortedFrom: n - i
        });
      }
      var last = events[events.length - 1];
      last.sortedFrom = inner === 1 ? 0 : n - i - 1;
      passes.push({ pass: i + 1, arr: arr.map(function (e) { return e.v; }), comps: passComps, swaps: passSwaps });
      if (early && passSwaps === 0) {
        stoppedEarly = true;
        last.sortedFrom = 0;
        last.stop = true;
        break;
      }
    }
    return {
      input: values.slice(), desc: desc, early: early, n: n,
      events: events, passes: passes, comps: comps, swaps: swaps,
      stoppedEarly: stoppedEarly, inversions: countInversions(values, desc),
      sorted: arr.map(function (e) { return e.v; })
    };
  }

  /* ---------- Formatting ---------- */
  function num(v) { return V.fmt(v, 6); }
  function list(values) { return "[" + values.map(num).join(", ") + "]"; }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function td(value, cls) {
    var el = document.createElement("td");
    el.textContent = value;
    if (cls) el.className = cls;
    return el;
  }

  /* ---------- Bars ---------- */
  function buildBars() {
    var host = $("bars-host");
    host.innerHTML = "";
    var row = document.createElement("ol");
    row.className = "bars__row" + (run.n > 12 ? " bars__row--many" : "");
    row.id = "bars";
    row.setAttribute("aria-label", "Bars for the array values, in array order");
    var maxPos = Math.max(0, Math.max.apply(null, run.input));
    var maxNeg = Math.max(0, -Math.min.apply(null, run.input));
    var span = maxPos + maxNeg || 1;
    var zeroTop = (maxPos / span) * 100;
    run.input.forEach(function (v, id) {
      var li = document.createElement("li");
      li.className = "bar";
      li.setAttribute("data-id", String(id));
      var track = document.createElement("span");
      track.className = "bar__track";
      var fill = document.createElement("span");
      fill.className = "bar__fill";
      var h = (Math.abs(v) / span) * 100;
      fill.style.top = (v >= 0 ? zeroTop - h : zeroTop) + "%";
      fill.style.height = h + "%";
      var label = document.createElement("span");
      label.className = "bar__value" + (v < 0 ? " bar__value--below" : "");
      label.textContent = num(v);
      label.style.top = (v >= 0 ? zeroTop - h : zeroTop + h) + "%";
      if (maxNeg > 0) {
        var zeroLine = document.createElement("span");
        zeroLine.className = "bar__zero";
        zeroLine.style.top = zeroTop + "%";
        track.appendChild(zeroLine);
      }
      track.appendChild(fill);
      track.appendChild(label);
      var index = document.createElement("span");
      index.className = "bar__index";
      li.appendChild(track);
      li.appendChild(index);
      row.appendChild(li);
    });
    host.appendChild(row);
    host.classList.toggle("has-negative", maxNeg > 0);
  }

  // Order of element ids after step k.
  function orderAt(k) {
    if (k === 0) return run.input.map(function (v, i) { return i; });
    return run.events[k - 1].arr.map(function (e) { return e.id; });
  }

  function placeBars(k, animate) {
    var row = $("bars");
    var nodes = {};
    Array.prototype.forEach.call(row.children, function (li) { nodes[li.getAttribute("data-id")] = li; });
    var before = {};
    if (animate) Object.keys(nodes).forEach(function (id) { before[id] = nodes[id].getBoundingClientRect().left; });
    var order = orderAt(k);
    order.forEach(function (id, pos) {
      var li = nodes[id];
      row.appendChild(li);
      li.querySelector(".bar__index").textContent = String(pos);
      var value = run.input[id];
      li.setAttribute("aria-label", "Position " + pos + ": " + num(value));
    });
    if (!animate) return;
    order.forEach(function (id) {
      var li = nodes[id];
      var dx = before[id] - li.getBoundingClientRect().left;
      if (Math.abs(dx) < 0.5) return;
      li.style.transition = "none";
      li.style.transform = "translateX(" + dx + "px)";
      li.getBoundingClientRect();                   // commit the start position
      li.style.transition = "";
      li.style.transform = "";
    });
  }

  function showStep(k, animate) {
    if (!run) return;
    k = Math.max(0, Math.min(run.events.length, k));
    var moved = k !== at;
    at = k;
    placeBars(k, animate && moved && !V.prefersReducedMotion());
    var ev = k > 0 ? run.events[k - 1] : null;
    var sortedFrom = ev ? ev.sortedFrom : run.n;
    if (k === run.events.length) sortedFrom = 0;
    var bars = $("bars").children;
    for (var pos = 0; pos < bars.length; pos++) {
      var cls = "bar";
      if (ev && (pos === ev.j || pos === ev.j + 1)) {
        cls += ev.swapped ? " is-swap" : " is-compare";
      }
      if (pos >= sortedFrom) cls += " is-sorted";
      bars[pos].className = cls;
    }

    var range = $("step-range");
    range.value = String(k);
    V.syncRange(range);
    $("step-prev").disabled = k === 0;
    $("step-next").disabled = k === run.events.length;
    $("play").disabled = k === run.events.length && !timer;
    $("step-label").textContent = k === 0 ? "Start" : "Comparison " + k + " of " + run.events.length;

    var word = run.desc ? "descending" : "ascending";
    var text;
    if (!ev) {
      text = "Start: " + list(run.input) + ". Sorting in " + word + " order. Select the next button or Play.";
      $("ro-pass").textContent = "–";
      $("ro-comp").textContent = "0";
      $("ro-swap").textContent = "0";
      $("ro-pair").textContent = "–";
      $("stage-state").textContent = run.n + " elements, " + word;
    } else {
      var pair = "a[" + ev.j + "] = " + num(ev.a) + " and a[" + (ev.j + 1) + "] = " + num(ev.b);
      text = "Pass " + ev.pass + ": " + pair + (ev.swapped ? " are out of order, so they are swapped." : " are in order, so nothing moves.");
      if (ev.stop) text += " Pass " + ev.pass + " made no swaps, so the array is sorted and the algorithm stops early.";
      else if (k === run.events.length) text += " The array is sorted.";
      else if (ev.endOfPass) text += " End of pass " + ev.pass + ": " + num(ev.arr[ev.sortedFrom].v) + " is now in its final place.";
      $("ro-pass").textContent = ev.pass + " of " + (run.early ? "≤ " : "") + (run.n - 1);
      $("ro-comp").textContent = String(ev.comps);
      $("ro-swap").textContent = String(ev.swaps);
      $("ro-pair").textContent = num(ev.a) + " and " + num(ev.b) + (ev.swapped ? ", swapped" : ", no swap");
      $("stage-state").textContent = k === run.events.length ? "Sorted" : "Pass " + ev.pass;
    }
    $("step-text").textContent = text;
  }

  /* ---------- Results ---------- */
  function renderResults() {
    var body = $("table-body");
    body.innerHTML = "";
    if (!run) {
      var tr = document.createElement("tr");
      var cell = td("", "t-left");
      cell.colSpan = 4;
      var hint = document.createElement("span");
      hint.className = "field__hint";
      hint.textContent = "Sort an array to fill the table.";
      cell.appendChild(hint);
      tr.appendChild(cell);
      body.appendChild(tr);
      ["sum-pass", "sum-comp", "sum-swap", "sum-check"].forEach(function (id) { $(id).textContent = "–"; });
      $("sum-sorted").hidden = true;
      $("download").disabled = true;
      return;
    }
    run.passes.forEach(function (p, i) {
      var row = document.createElement("tr");
      if (i === run.passes.length - 1) row.className = "is-final";
      row.appendChild(td(String(p.pass)));
      row.appendChild(td(list(p.arr), "t-left t-mono"));
      row.appendChild(td(String(p.comps)));
      row.appendChild(td(String(p.swaps)));
      body.appendChild(row);
    });
    $("sum-pass").textContent = String(run.passes.length);
    $("sum-comp").textContent = String(run.comps);
    $("sum-swap").textContent = String(run.swaps);
    var check;
    if (run.early) {
      check = run.stoppedEarly
        ? "Stopped after pass " + run.passes.length + " of at most " + (run.n - 1) + " because that pass made no swaps. Swaps = inversions = " + run.inversions + "."
        : "Every pass swapped something, so all " + (run.n - 1) + " passes ran. Swaps = inversions = " + run.inversions + ".";
    } else {
      check = run.comps + " comparisons = n(n − 1)/2 with n = " + run.n + "; " + run.swaps + " swaps = " + run.inversions + " inversions in the input.";
    }
    $("sum-check").textContent = check;
    var line = $("sum-sorted");
    line.textContent = "Sorted (" + (run.desc ? "descending" : "ascending") + "): " + list(run.sorted);
    line.hidden = false;
    $("download").disabled = false;
  }

  /* ---------- Playback ---------- */
  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    var play = $("play");
    play.classList.remove("is-playing");
    play.setAttribute("aria-label", "Play");
    if (run) play.disabled = at === run.events.length;
  }

  function play() {
    if (!run) return;
    if (timer) { stop(); return; }
    if (at === run.events.length) showStep(0, false);
    var btn = $("play");
    btn.classList.add("is-playing");
    btn.setAttribute("aria-label", "Pause");
    btn.disabled = false;
    var delay = Number($("speed").value) || 600;
    (function next() {
      if (at >= run.events.length) { stop(); return; }
      showStep(at + 1, true);
      timer = setTimeout(next, delay);
    })();
  }

  /* ---------- Actions ---------- */
  function sort(event) {
    if (event) event.preventDefault();
    stop();
    var parsed = parseArray($("array").value);
    if (parsed.error) {
      setStatus(parsed.error, "error");
      $("array").setAttribute("aria-invalid", "true");
      return;
    }
    $("array").removeAttribute("aria-invalid");
    var desc = document.querySelector('input[name="order"]:checked').value === "desc";
    run = bubbleTrace(parsed.values, desc, $("early").checked);
    at = 0;
    buildBars();
    var range = $("step-range");
    range.max = String(run.events.length);
    range.disabled = false;
    $("play").disabled = false;
    showStep(0, false);
    renderResults();
    setStatus("Sorted " + run.n + " numbers in " + run.passes.length + (run.passes.length === 1 ? " pass, " : " passes, ") +
      run.comps + " comparisons and " + run.swaps + " swaps. Step through or play the sort.", "ok");
  }

  function clearStage() {
    var host = $("bars-host");
    host.innerHTML = "";
    host.classList.remove("has-negative");
    var p = document.createElement("p");
    p.className = "sim-empty";
    p.textContent = "Enter an array and select “Sort” to see the bars.";
    host.appendChild(p);
    $("step-text").textContent = "";
    var range = $("step-range");
    range.max = "0";
    range.value = "0";
    range.disabled = true;
    V.syncRange(range);
    ["step-prev", "step-next", "play"].forEach(function (id) { $(id).disabled = true; });
    $("step-label").textContent = "Start";
    ["ro-pass", "ro-comp", "ro-swap", "ro-pair"].forEach(function (id) { $(id).textContent = "–"; });
    $("stage-state").textContent = "Not sorted yet";
  }

  function reset() {
    stop();
    run = null;
    at = 0;
    $("array").value = "-2, 45, 0, 11, -9";
    $("array").removeAttribute("aria-invalid");
    document.querySelector('input[name="order"][value="asc"]').checked = true;
    $("early").checked = false;
    $("speed").value = "600";
    clearStage();
    renderResults();
    setStatus("");
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", sort);
  $("reset").addEventListener("click", reset);
  $("step-prev").addEventListener("click", function () { stop(); showStep(at - 1, true); });
  $("step-next").addEventListener("click", function () { stop(); showStep(at + 1, true); });
  $("step-range").addEventListener("input", function (e) { stop(); showStep(Number(e.target.value), false); });
  $("play").addEventListener("click", play);
  Array.prototype.forEach.call($("setup").querySelectorAll("[data-preset]"), function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-preset");
      var values = PRESETS[key];
      if (key === "random") {
        values = [];
        for (var i = 0; i < 8; i++) values.push(1 + Math.floor(Math.random() * 99));
      }
      $("array").value = values.join(", ");
      sort();
    });
  });
  $("download").addEventListener("click", function () {
    if (!run) return;
    var rows = [
      ["Bubble sort", "input", run.input.join(" "), "order", run.desc ? "descending" : "ascending", "stop early", run.early ? "yes" : "no"],
      ["Pass", "Array after the pass", "Comparisons", "Swaps"]
    ];
    run.passes.forEach(function (p) { rows.push([p.pass, p.arr.join(" "), p.comps, p.swaps]); });
    rows.push(["Total", run.sorted.join(" "), run.comps, run.swaps]);
    V.downloadCSV("bubble-sort.csv", rows);
  });

  reset();
})();
