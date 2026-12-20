(function () {
  "use strict";
  var frame = document.getElementById("legacy-bench");
  var holder = document.getElementById("legacy-holder");
  var status = document.getElementById("status");
  var equipment = document.getElementById("equipment");
  var destination = document.getElementById("destination");
  var mirror = document.getElementById("equipment-settings");
  var actions = document.getElementById("equipment-actions");
  var moveButton = document.getElementById("move-equipment");
  var labels = { "range-centri": "Centrifuge speed (rpm)", "input-timer": "Centrifuge time (min)", "GTE-input": "GTE buffer (µL)", "SDS-input": "Mix II · SDS + NaOH (µL)", "Nacl-input": "3 M potassium acetate (µL)", "iso-input": "Isopropanol (µL)", "dis-input": "Distilled water (µL)" };
  var observer;
  var connectedDocument;
  var sequence = 0;

  function resize() {
    var scale = Math.min(1, holder.clientWidth / 1280);
    frame.style.transform = "scale(" + scale + ")";
    holder.style.height = 720 * scale + "px";
  }

  function option(select, value, text) {
    var entry = document.createElement("option");
    entry.value = value;
    entry.textContent = text;
    select.appendChild(entry);
  }

  function visible(node) {
    if (!node || node.hidden) return false;
    for (var current = node; current && current.nodeType === 1; current = current.parentElement) {
      var style = frame.contentWindow.getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden") return false;
    }
    return true;
  }

  function sync() {
    var inner = frame.contentDocument;
    var drag = frame.contentWindow.BenchDrag;
    if (!inner || !drag) return;
    var previousDestination = destination.value;
    destination.replaceChildren();
    Object.keys(drag.destinations).forEach(function (selector) { if (inner.querySelector(selector)) option(destination, selector, drag.destinations[selector]); });
    destination.value = previousDestination;
    if (!destination.value && destination.options.length) destination.selectedIndex = 0;
    var selected = equipment.value;
    equipment.replaceChildren();
    Array.from(drag.controllers.values()).filter(function (controller) { return controller.active && visible(controller.target); }).forEach(function (controller) {
      if (!controller.frameIdentifier) controller.frameIdentifier = String(++sequence);
      var name = controller.target.classList.contains("pippete") || controller.target.classList.contains("pippete1") ? "Pipette" : controller.target.classList.contains("test-tube-full") ? "Culture test tube" : "Eppendorf tube";
      option(equipment, controller.frameIdentifier, name);
    });
    equipment.value = selected;
    if (!equipment.value && equipment.options.length) equipment.selectedIndex = 0;
    equipment.disabled = !equipment.options.length;
    moveButton.disabled = equipment.disabled || !destination.options.length;
    var instruction = inner.querySelector(".instruct-info");
    var error = inner.querySelector(".error");
    if (error && visible(error)) {
      var message = inner.querySelector(".haji");
      status.textContent = message && message.textContent.trim() ? message.textContent : error.textContent;
      status.dataset.tone = "error";
    } else {
      status.textContent = instruction && instruction.textContent.trim() ? instruction.textContent : "Drag the culture tube to the Eppendorf tube to begin.";
      status.removeAttribute("data-tone");
    }
    mirror.querySelectorAll("input").forEach(function (input) {
      var source = inner.getElementById(input.dataset.source);
      if (!source) return;
      input.disabled = source.disabled || !visible(source);
      if (document.activeElement !== input) input.value = source.value;
      document.getElementById("value-" + input.id).textContent = input.value;
    });
    actions.querySelectorAll("button").forEach(function (button) {
      var source = inner.querySelector(button.dataset.source);
      button.disabled = !source || source.disabled || !visible(source);
      if (button.dataset.source === ".btnOk") button.hidden = !error || !visible(error);
      if (button.dataset.source === ".switching" && source) button.textContent = "Centrifuge power — switch " + source.textContent.trim();
    });
  }

  function connectBench() {
    if (frame.contentDocument === connectedDocument) return;
    if (observer) observer.disconnect();
    var inner = frame.contentDocument;
    var drag = frame.contentWindow.BenchDrag;
    if (!inner || !drag) { status.textContent = "The bench did not load. Use Reset to try again."; status.dataset.tone = "error"; return; }
    sequence = 0;
    mirror.replaceChildren(); actions.replaceChildren(); destination.replaceChildren();
    Object.keys(drag.destinations).forEach(function (selector) { if (inner.querySelector(selector)) option(destination, selector, drag.destinations[selector]); });
    inner.querySelectorAll("input[id]").forEach(function (source) {
      if (source.type === "hidden") return;
      var field = document.createElement("div"); field.className = "field";
      var label = document.createElement("label"); label.className = "field__label";
      var input = document.createElement("input");
      input.className = source.type === "range" ? "range" : "input"; input.type = source.type; input.id = "mirror-" + source.id; input.dataset.source = source.id;
      ["min", "max", "step"].forEach(function (attribute) { if (source.hasAttribute(attribute)) input.setAttribute(attribute, source.getAttribute(attribute)); });
      input.value = source.value;
      label.htmlFor = input.id; label.textContent = labels[source.id] || source.id.replace(/[-_]/g, " ");
      var output = document.createElement("output"); output.id = "value-" + input.id; output.htmlFor = input.id; output.className = "field__value"; output.textContent = input.value;
      label.appendChild(output);
      input.addEventListener("input", function () {
        output.textContent = input.value;
        if (source.disabled || !visible(source) || input.value === "" || !input.checkValidity()) { sync(); return; }
        source.value = input.value;
        source.dispatchEvent(new frame.contentWindow.Event("input", { bubbles: true }));
        source.dispatchEvent(new frame.contentWindow.Event("change", { bubbles: true }));
        sync();
      });
      field.append(label, input); mirror.appendChild(field);
    });
    [[".start", "Run centrifuge"], [".switching", "Centrifuge power switch"], [".invt", "Invert mix"], [".invt1", "Invert mix"], [".forward", "Continue after incubation"], [".btnOk", "Dismiss bench warning"]].forEach(function (entry) {
      var source = inner.querySelector(entry[0]); if (!source) return;
      var button = document.createElement("button"); button.type = "button"; button.className = "button button--quiet button--small"; button.textContent = entry[1]; button.dataset.source = entry[0];
      button.addEventListener("click", function () { if (source.disabled || !visible(source)) return; source.click(); sync(); });
      actions.appendChild(button);
    });
    observer = new MutationObserver(sync);
    observer.observe(inner.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["style", "class", "disabled", "hidden", "aria-disabled"] });
    var start = inner.querySelector(".full-sc");
    if (start) start.dispatchEvent(new frame.contentWindow.MouseEvent("click", { bubbles: true }));
    sync(); resize();
    connectedDocument = inner;
  }
  frame.addEventListener("load", connectBench);
  if (frame.contentWindow.VLabBenchReady) connectBench();

  moveButton.addEventListener("click", function () {
    var drag = frame.contentWindow.BenchDrag;
    var controller = drag && Array.from(drag.controllers.values()).find(function (candidate) { return candidate.active && candidate.frameIdentifier === equipment.value && visible(candidate.target); });
    if (!controller || !controller.moveTo(destination.value)) { status.textContent = controller && controller.feedback ? controller.feedback : "That equipment or destination is not available at this stage. Read the bench instruction."; status.dataset.tone = "warn"; }
    else sync();
  });
  document.getElementById("reset").addEventListener("click", function () {
    if (observer) observer.disconnect();
    equipment.replaceChildren(); mirror.replaceChildren(); actions.replaceChildren();
    equipment.disabled = true; moveButton.disabled = true;
    status.textContent = "Resetting the original apparatus…"; status.removeAttribute("data-tone");
    frame.src = frame.getAttribute("src");
  });
  if (window.ResizeObserver) new ResizeObserver(resize).observe(holder);
  window.addEventListener("resize", resize);
  resize();
})();
