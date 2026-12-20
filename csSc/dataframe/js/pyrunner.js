(function () {
  "use strict";
  var root = document.querySelector("[data-pyrunner]");
  if (!root) return;
  var find = function (id) { return root.querySelector("#" + id); };
  var editor = find("py-code"); var output = find("py-out"); var status = find("py-status");
  var lastPreset = null; var result = null; var source = null; var position = -1; var escapeTab = false;
  function button(text, action) {
    var element = document.createElement("button");
    element.type = "button"; element.className = "button button--quiet button--small"; element.textContent = text;
    element.addEventListener("click", action); return element;
  }
  function setStatus(text, error) {
    status.textContent = text;
    if (error) status.setAttribute("data-tone", "error");
    else status.removeAttribute("data-tone");
  }
  var controls = document.createElement("div");
  controls.className = "sim__actions py-steps"; controls.setAttribute("role", "group"); controls.setAttribute("aria-label", "Code execution steps");
  var previous = button("Previous statement", function () { show(position - 1); });
  var next = button("Step statement", function () {
    if (!result || source !== editor.value) prepare();
    if (result.trace.length) show(position + 1);
  });
  controls.append(previous, next);
  var state = document.createElement("pre");
  state.className = "xp-output py-state"; state.tabIndex = 0; state.setAttribute("aria-label", "Intermediate variable values");
  root.insertBefore(controls, output); root.insertBefore(state, output);
  function clear() {
    result = null; source = null; position = -1; previous.disabled = true; next.disabled = false;
    state.textContent = "No statements executed yet."; output.classList.remove("is-error"); output.textContent = "Nothing run yet.";
  }
  function prepare() {
    clear();
    result = editor.value.trim() ? window.VLabPython.execute(editor.value) : { trace: [], error: "The code area is empty. Choose a sample or enter a program." };
    source = editor.value;
    if (result.error && !result.trace.length) {
      output.textContent = result.error; output.classList.add("is-error"); setStatus(result.error, true); next.disabled = true;
    }
  }
  function show(step) {
    if (!result || !result.trace.length) return;
    position = Math.max(0, Math.min(step, result.trace.length - 1));
    var snapshot = result.trace[position];
    state.textContent = "Line " + snapshot.line + ": " + snapshot.source + "\n\n" + (snapshot.locals || "No variables yet.");
    output.classList.remove("is-error"); output.textContent = snapshot.output || "No output at this statement.";
    previous.disabled = position <= 0; next.disabled = position >= result.trace.length - 1;
    setStatus("Statement " + (position + 1) + " of " + result.trace.length + (result.truncated ? " (first 600 recorded; Run shows final output)" : "") + ". Variables and output reflect this step." + (next.disabled && result.error ? " Next statement stops: " + result.error : ""), next.disabled && Boolean(result.error));
  }
  function run() {
    prepare();
    if (result.trace.length) show(result.trace.length - 1);
    output.textContent = (result.output || (result.error ? "" : "The program printed nothing.")) + (result.error ? (result.output ? "\n\n" : "") + result.error : "");
    output.classList.toggle("is-error", Boolean(result.error));
    setStatus(result.error || "Finished offline using the limited Python-style teaching interpreter." + (result.truncated ? " Only the first 600 steps are recorded; output is final." : " Use Previous statement to inspect intermediate values."), Boolean(result.error));
  }
  function loadPreset(element) {
    var preset = document.getElementById(element.getAttribute("data-preset"));
    if (!preset) return;
    lastPreset = element; editor.value = preset.textContent.replace(/^\n+/, "").trimEnd() + "\n"; clear();
    setStatus("Loaded " + element.textContent.trim() + ". Edit values, then Run or Step statement.");
  }
  find("py-load").addEventListener("click", function () {
    setStatus("Offline subset: literals, lists, dicts, arithmetic, print, len, range, zip, for/while/if/else, break/continue, selected DataFrame/Series/array operations. No full Python, def, comprehensions, MultiIndex, input, files, network or extra packages. Limits: 12,000 code characters, 20,000 operations / 800 ms, 40 rows × 12 columns, 1,000 list items, 20,000 output characters; first 600 steps recorded.");
  });
  find("py-run").addEventListener("click", run);
  find("py-reset").addEventListener("click", function () {
    var preset = lastPreset || root.querySelector("[data-preset]");
    if (preset) loadPreset(preset); else { editor.value = ""; clear(); }
    setStatus("Code and execution reset. No data is saved or sent to a server.");
  });
  root.querySelectorAll("[data-preset]").forEach(function (element) { element.addEventListener("click", function () { loadPreset(element); }); });
  document.querySelectorAll("[data-py-from]").forEach(function (element) {
    element.addEventListener("click", function () {
      var listing = document.getElementById(element.getAttribute("data-py-from"));
      if (!listing) return;
      editor.value = /^(OL|UL)$/.test(listing.tagName) ? Array.from(listing.children).map(function (line) { return line.textContent; }).join("\n") : listing.textContent;
      clear(); setStatus("Loaded the bench program. Run it or step through its statements."); editor.focus();
    });
  });
  editor.addEventListener("input", function () { clear(); setStatus("Code changed. Run or Step statement to execute the new program."); });
  editor.addEventListener("keydown", function (event) {
    if (event.key === "Escape") { escapeTab = true; return; }
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); run(); return; }
    if (event.key === "Tab" && !escapeTab && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault(); editor.setRangeText("    ", editor.selectionStart, editor.selectionEnd, "end"); clear();
    }
    if (event.key !== "Tab") escapeTab = false;
  });
  editor.addEventListener("blur", function () { escapeTab = false; });
  var first = root.querySelector("[data-preset]");
  if (first) loadPreset(first); else clear();
  setStatus("Ready offline. This is a limited teaching interpreter, not Python or pandas. Choose Supported subset for limits.");
})();
