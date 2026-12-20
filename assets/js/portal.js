/*
 * V-Lab @ ANDC portal behaviour: mobile navigation and experiment filtering.
 * Plain JavaScript, no dependencies. Every page stays fully usable without it.
 */
(function () {
  "use strict";

  var root = document.documentElement;
  root.classList.add("js");

  /* ---------- Mobile navigation ---------- */
  function initNav() {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!toggle || !nav) return;

    function setOpen(open) {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    }

    toggle.addEventListener("click", function () {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    nav.addEventListener("click", function (event) {
      if (event.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        toggle.focus();
      }
    });

    window.matchMedia("(min-width: 52.0625rem)").addEventListener("change", function (mq) {
      if (mq.matches) setOpen(false);
    });
  }

  /* ---------- Experiment filter ---------- */
  function normalise(text) {
    return (text || "")
      .toLowerCase()
      .replace(/π/g, " pi ")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function initFilter(scope) {
    var input = scope.querySelector("[data-filter-input]");
    var chips = Array.prototype.slice.call(scope.querySelectorAll("[data-filter-chip]"));
    var items = Array.prototype.slice.call(scope.querySelectorAll("[data-filter-item]"));
    var containers = Array.prototype.slice.call(scope.querySelectorAll("[data-filter-container]"));
    var count = scope.querySelector("[data-filter-count]");
    var empty = scope.querySelector("[data-filter-empty]");
    var emptyQuery = scope.querySelector("[data-filter-empty-query]");
    var reset = scope.querySelector("[data-filter-reset]");
    var noun = scope.getAttribute("data-filter-noun") || "experiments";
    var activeGroup = "all";
    var announceTimer;

    var index = items.map(function (item) {
      return {
        el: item,
        group: item.closest("[data-group]") ? item.closest("[data-group]").getAttribute("data-group") : "",
        text: normalise(item.textContent + " " + (item.getAttribute("data-keywords") || ""))
      };
    });

    function apply() {
      var terms = normalise(input ? input.value : "").split(" ").filter(Boolean);
      var shown = 0;

      index.forEach(function (entry) {
        var groupMatch = activeGroup === "all" || entry.group === activeGroup;
        var textMatch = terms.every(function (term) {
          return entry.text.indexOf(term) !== -1;
        });
        var visible = groupMatch && textMatch;
        entry.el.hidden = !visible;
        if (visible) shown += 1;
      });

      // Hide any section whose experiments are all filtered out (innermost first).
      containers.slice().reverse().forEach(function (container) {
        container.hidden = !container.querySelector("[data-filter-item]:not([hidden])");
      });

      if (empty) {
        empty.hidden = shown !== 0;
        if (emptyQuery) emptyQuery.textContent = input && input.value.trim() ? "“" + input.value.trim() + "”" : "this filter";
      }

      if (count) {
        var total = index.length;
        var message = shown === total
          ? "All " + total + " " + noun
          : shown + " of " + total + " " + noun;
        // Debounce the live-region update so screen readers are not flooded while typing.
        clearTimeout(announceTimer);
        announceTimer = setTimeout(function () {
          count.textContent = message;
        }, 250);
      }
    }

    if (input) input.addEventListener("input", apply);

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeGroup = chip.getAttribute("data-filter-chip");
        chips.forEach(function (other) {
          other.setAttribute("aria-pressed", String(other === chip));
        });
        apply();
      });
    });

    if (reset) {
      reset.addEventListener("click", function () {
        if (input) input.value = "";
        activeGroup = "all";
        chips.forEach(function (chip) {
          chip.setAttribute("aria-pressed", String(chip.getAttribute("data-filter-chip") === "all"));
        });
        apply();
        if (input) input.focus();
      });
    }

    // Support links such as index.html?q=diode#labs_section
    var params = new URLSearchParams(window.location.search);
    if (input && params.get("q")) {
      input.value = params.get("q");
    }
    apply();

    return {
      search: function (value) {
        if (!input) return;
        input.value = value;
        apply();
      },
      input: input
    };
  }

  function initSearchHandoff(filters) {
    var form = document.querySelector("[data-search-handoff]");
    if (!form) return;
    var target = document.getElementById(form.getAttribute("data-search-handoff"));
    var source = form.querySelector("input[type='search']");
    var filter = filters.filter(function (f) {
      return target && target.contains(f.input);
    })[0];
    if (!filter || !source) return;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      filter.search(source.value);
      var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      filter.input.focus({ preventScroll: true });
    });
  }

  function init() {
    initNav();
    var filters = Array.prototype.slice
      .call(document.querySelectorAll("[data-filter-scope]"))
      .map(initFilter);
    initSearchHandoff(filters);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
