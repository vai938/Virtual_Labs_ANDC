/*
 * Step-by-step playback for the numerical-method simulators.
 *
 * Drives an existing stepper (previous / range / next) with a Play-Pause
 * button, and makes the observation table fill as the student steps:
 * rows after the current step are hidden, the current row is highlighted
 * and a note row says what the next step will add.
 *
 * Table rows map to steps by their data-step attribute, or else row i
 * (counting from 0, ignoring message rows) belongs to step i + 1.
 *
 * Usage:
 *   var player = SimPlayer({ play, prev, next, range, tbody, columns, noun });
 *   player.sync(k)   after the stage is drawn for step k
 *   player.start()   after a run the student asked for
 *   player.stop()
 */
(function () {
  "use strict";

  var ICON_PLAY = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a.6.6 0 0 0 .9.5l10.2-6.5a.6.6 0 0 0 0-1L8.9 5a.6.6 0 0 0-.9.5z"/></svg>';
  var ICON_PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/></svg>';

  function reduced() {
    return window.VLab && typeof window.VLab.prefersReducedMotion === "function"
      ? window.VLab.prefersReducedMotion()
      : window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  window.SimPlayer = function (o) {
    var timer = null;
    var dirty = false;
    var advancing = false;
    var noun = o.noun || "step";

    function total() { return Number(o.range.max) || 0; }
    function current() { return Number(o.range.value) || 0; }

    function paint() {
      var on = timer !== null;
      o.play.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
      o.play.setAttribute("aria-label", on ? "Pause" : (current() >= total() && total() > 0 ? "Replay from the start" : "Play every " + noun));
      o.play.setAttribute("aria-pressed", String(on));
      o.play.disabled = total() === 0 || dirty;
      o.range.disabled = dirty;
      if (dirty) { o.prev.disabled = true; o.next.disabled = true; }
    }

    function stop() {
      if (timer !== null) { clearInterval(timer); timer = null; }
      paint();
    }

    function tick() {
      if (o.next.disabled) { stop(); return; }
      advancing = true;
      try { o.next.click(); } finally { advancing = false; }
      if (o.next.disabled) stop();
    }

    function delay() {
      var n = Math.max(1, total());
      return n <= 12 ? 850 : Math.max(90, Math.round(9000 / n));
    }

    function begin() {
      stop();
      if (total() === 0 || dirty) return;
      if (current() >= total()) {
        o.range.value = "0";
        o.range.dispatchEvent(new Event("input", { bubbles: true }));
      }
      timer = setInterval(tick, reduced() ? Math.max(850, delay()) : delay());
      paint();
    }

    o.play.addEventListener("click", function () {
      if (timer !== null) stop();
      else begin();
    });
    // Any manual move takes over from playback.
    o.prev.addEventListener("click", stop);
    o.next.addEventListener("click", function () { if (!advancing) stop(); });
    var form = document.getElementById("setup");
    if (form) {
      form.addEventListener("input", function () {
        dirty = true;
        stop();
        var status = document.getElementById("status");
        if (status) { status.textContent = "Parameters changed. Submit the setup to begin a new run."; status.removeAttribute("data-tone"); }
      });
      form.addEventListener("submit", function () { dirty = false; o.range.disabled = false; });
      form.addEventListener("reset", function () { dirty = false; o.range.disabled = false; stop(); });
    }
    o.range.addEventListener("pointerdown", stop);
    o.range.addEventListener("keydown", stop);
    document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });

    function sync(k) {
      if (o.tbody) {
        var rows = Array.prototype.filter.call(o.tbody.rows, function (tr) {
          return !tr.classList.contains("sim-pending") && (tr.hasAttribute("data-step") || !tr.querySelector("td[colspan]"));
        });
        var shownRows = 0;
        var currentRow = null;
        rows.forEach(function (tr, i) {
          var step = tr.hasAttribute("data-step") ? Number(tr.getAttribute("data-step")) : i + 1;
          var visible = step <= k;
          tr.hidden = !visible;
          tr.classList.toggle("is-current", visible && step === k);
          if (visible) shownRows += 1;
          if (visible && step === k) currentRow = tr;
        });
        var pending = o.tbody.querySelector("tr.sim-pending");
        var more = rows.length > 0 && k < total();
        if (more && !pending) {
          pending = document.createElement("tr");
          pending.className = "sim-pending";
          var td = document.createElement("td");
          var head = o.tbody.parentNode.tHead;
          td.colSpan = o.columns || (head && head.rows.length ? head.rows[0].cells.length : 1);
          td.className = "t-left";
          pending.appendChild(td);
          o.tbody.appendChild(pending);
        }
        if (pending) {
          pending.hidden = !more;
          if (more) {
            pending.firstChild.textContent = (shownRows ? "" : "The table is empty at the start. ") +
              "Press Play or the next arrow to add " + noun + " " + (k + 1) + " of " + total() + ".";
            o.tbody.appendChild(pending);
          }
        }
        // Keep the newest row in view inside the table's own scroll box.
        var box = o.tbody.closest(".xp-table-wrap");
        if (box && currentRow && timer !== null && box.scrollHeight > box.clientHeight) {
          var top = currentRow.offsetTop - box.clientHeight / 2;
          box.scrollTop = Math.max(0, top);
        }
      }
      paint();
    }

    function start() {
      dirty = false;
      o.range.disabled = false;
      stop();
      if (total() > 0) o.range.dispatchEvent(new Event("input", { bubbles: true }));
      if (reduced()) { sync(current()); return; }
      begin();
    }

    paint();
    return { sync: sync, start: start, stop: stop, playing: function () { return timer !== null; } };
  };
})();
