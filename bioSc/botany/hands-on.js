(function () {
  "use strict";
  var namespace = "http://www.w3.org/2000/svg";

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function svg(tag, attributes) {
    var node = document.createElementNS(namespace, tag);
    Object.keys(attributes || {}).forEach(function (key) { node.setAttribute(key, attributes[key]); });
    return node;
  }

  function icon(tool) {
    var drawing = svg("svg", { viewBox: "0 0 80 90", "aria-hidden": "true" });
    var color = tool.color || "#496579";
    if (tool.art) {
      drawing.appendChild(svg("image", { href: tool.art, x: 8, y: 2, width: 64, height: 84 }));
    } else if (tool.kind === "dropper") {
      drawing.appendChild(svg("path", { d: "M27 9Q40 0 53 9V30H27Z", fill: color }));
      drawing.appendChild(svg("path", { d: "M32 30H48V61L40 73L32 61Z", fill: "#f4fafc", stroke: "#597282", "stroke-width": 2 }));
      drawing.appendChild(svg("path", { d: "M35 42H45V59L40 66L35 59Z", fill: color, opacity: .65 }));
      drawing.appendChild(svg("path", { d: "M40 77Q31 90 40 90Q49 90 40 77", fill: color }));
    } else if (tool.kind === "clock") {
      drawing.appendChild(svg("circle", { cx: 40, cy: 44, r: 29, fill: "#fff", stroke: color, "stroke-width": 3 }));
      drawing.appendChild(svg("path", { d: "M40 23V44L55 54M33 9H47", fill: "none", stroke: color, "stroke-width": 4 }));
    } else if (tool.kind === "slide") {
      drawing.appendChild(svg("rect", { x: 8, y: 28, width: 64, height: 34, rx: 3, fill: "#eaf5fa", stroke: color, "stroke-width": 2 }));
      drawing.appendChild(svg("rect", { x: 8, y: 28, width: 15, height: 34, fill: "#d1e3e9" }));
      drawing.appendChild(svg("ellipse", { cx: 49, cy: 45, rx: 13, ry: 7, fill: color, opacity: .55 }));
    } else if (tool.kind === "tube") {
      drawing.appendChild(svg("path", { d: "M27 12H53V65Q53 82 40 82Q27 82 27 65Z", fill: "#ecf4fa", stroke: color, "stroke-width": 2 }));
      drawing.appendChild(svg("path", { d: "M30 45H50V64Q50 77 40 77Q30 77 30 64Z", fill: color, opacity: .55 }));
    } else {
      drawing.appendChild(svg("path", { d: "M31 9H49V25L61 34V78Q40 84 19 78V34L31 25Z", fill: "#f4f8fa", stroke: color, "stroke-width": 2 }));
      drawing.appendChild(svg("path", { d: "M22 52H58V76H22Z", fill: color, opacity: .5 }));
      drawing.appendChild(svg("rect", { x: 29, y: 5, width: 22, height: 10, rx: 2, fill: color }));
    }
    return drawing;
  }

  function mount(config) {
    var root = document.querySelector(".wrap.sim");
    if (!root) return;
    var art = Array.from(root.querySelectorAll("svg")).filter(function (node) { return !node.parentElement.closest("svg"); });
    root.replaceChildren();
    root.className = "wrap sim hands-on";
    var state = config.fresh();
    var selected = null;
    var busy = false;
    var generation = 0;
    var timer = null;
    var history = [];
    var toolButtons = {};
    var targets = {};
    var inputs = {};
    var drag = null;
    var ghost = null;
    var suppressClick = false;

    var instructions = element("section", "bench-intro");
    instructions.appendChild(element("h2", "", "Hands-on apparatus bench"));
    var help = element("p", "", "Drag an apparatus onto its destination, or select it with Enter / Space and then activate a destination. On touch screens, tap a tool, then a destination. Escape puts a tool down. There is no Next button.");
    help.id = "bench-help";
    instructions.appendChild(help);
    var model = element("p", "bench-model", config.model + " Incubations use a compressed teaching clock, not real laboratory time. No measurements here establish clinical identity, purity or forensic accuracy.");
    model.id = "bench-model";
    instructions.appendChild(model);
    root.appendChild(instructions);

    var workspace = element("div", "bench-workspace");
    var stage = element("section", "bench-stage");
    stage.setAttribute("aria-label", "Apparatus and destinations");
    var artwork = element("div", "bench-art");
    art.forEach(function (drawing) { artwork.appendChild(drawing); });
    var artDestinations = { slide: "svg.slide", microscope: "svg.scope", tray: "svg.tray" };
    config.targets.forEach(function (target) {
      var drawing = artDestinations[target.id] && artwork.querySelector(artDestinations[target.id]);
      if (!drawing) return;
      drawing.dataset.artTarget = target.id;
      drawing.setAttribute("role", "button");
      drawing.removeAttribute("aria-labelledby");
      drawing.setAttribute("tabindex", "0");
      drawing.setAttribute("aria-label", "Use selected apparatus on " + target.label);
      drawing.setAttribute("aria-describedby", "bench-help");
    });
    function artworkDestination(event) {
      var destination = event.target.closest("[data-art-target]");
      return destination && artwork.contains(destination) ? destination.dataset.artTarget : null;
    }
    artwork.addEventListener("click", function (event) {
      var destination = artworkDestination(event);
      if (destination) perform(destination);
    });
    artwork.addEventListener("keydown", function (event) {
      var destination = artworkDestination(event);
      if (destination && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); perform(destination); }
    });
    artwork.addEventListener("dragover", function (event) { if (artworkDestination(event)) event.preventDefault(); });
    artwork.addEventListener("drop", function (event) {
      var destination = artworkDestination(event);
      if (!destination) return;
      event.preventDefault();
      var toolId = event.dataTransfer.getData("text/plain");
      if (toolButtons[toolId]) { select(toolId); perform(destination); }
    });
    stage.appendChild(artwork);
    var destinations = element("div", "bench-destinations");
    config.targets.forEach(function (target) {
      var button = element("button", "bench-target");
      button.type = "button";
      button.dataset.target = target.id;
      button.setAttribute("aria-describedby", "bench-help");
      if (target.art) {
        var image = element("img", "bench-target-art");
        image.src = target.art;
        image.alt = "";
        button.appendChild(image);
      }
      button.appendChild(element("strong", "", target.label));
      button.appendChild(element("span", "bench-target-detail", "Select apparatus, then use it here"));
      button.addEventListener("click", function () { perform(target.id); });
      button.addEventListener("dragover", function (event) { event.preventDefault(); });
      button.addEventListener("drop", function (event) {
        event.preventDefault();
        var toolId = event.dataTransfer.getData("text/plain");
        if (toolButtons[toolId]) { select(toolId); perform(target.id); }
      });
      targets[target.id] = button;
      destinations.appendChild(button);
    });
    stage.appendChild(destinations);
    var observation = element("p", "bench-observation");
    observation.id = "bench-observation";
    stage.appendChild(observation);
    var progress = element("progress", "bench-progress");
    progress.max = 1;
    progress.hidden = true;
    progress.setAttribute("aria-label", "Compressed incubation clock");
    stage.appendChild(progress);
    var status = element("p", "bench-status", "Choose an apparatus to begin.");
    status.id = "bench-status";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    stage.appendChild(status);
    workspace.appendChild(stage);

    var controls = element("aside", "bench-controls");
    controls.setAttribute("aria-label", "Reagents and settings");
    controls.appendChild(element("h3", "", "Apparatus shelf"));
    var shelf = element("div", "bench-shelf");
    config.tools.forEach(function (tool) {
      var button = element("button", "bench-tool");
      button.type = "button";
      button.dataset.tool = tool.id;
      button.draggable = true;
      button.setAttribute("aria-pressed", "false");
      button.setAttribute("aria-describedby", "bench-help");
      button.appendChild(icon(tool));
      button.appendChild(element("span", "", tool.label));
      button.addEventListener("click", function () {
        if (suppressClick) { suppressClick = false; return; }
        select(tool.id);
      });
      button.addEventListener("dragstart", function (event) {
        if (busy) { event.preventDefault(); return; }
        select(tool.id);
        event.dataTransfer.setData("text/plain", tool.id);
      });
      button.addEventListener("pointerdown", function (event) {
        if (busy || (event.button !== undefined && event.button !== 0)) return;
        drag = { id: tool.id, pointer: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      });
      toolButtons[tool.id] = button;
      shelf.appendChild(button);
    });
    controls.appendChild(shelf);
    controls.appendChild(element("h3", "", "Set quantities and conditions"));
    var settings = element("div", "bench-settings");
    config.fields.forEach(function (field) {
      var label = element("label", "bench-setting");
      label.appendChild(element("span", "", field.label));
      var input;
      if (field.options) {
        input = element("select");
        field.options.forEach(function (option) {
          var node = element("option", "", option.label);
          node.value = option.value;
          input.appendChild(node);
        });
      } else {
        input = element("input");
        input.type = "number";
        input.min = field.min;
        input.max = field.max;
        input.step = field.step || 1;
        input.inputMode = "decimal";
      }
      input.id = "bench-" + field.id;
      input.value = field.value;
      inputs[field.id] = input;
      label.appendChild(input);
      settings.appendChild(label);
    });
    controls.appendChild(settings);
    var reset = element("button", "button button--quiet bench-reset", "Reset bench");
    reset.type = "button";
    reset.id = "bench-reset";
    reset.addEventListener("click", restart);
    controls.appendChild(reset);
    workspace.appendChild(controls);
    root.appendChild(workspace);

    var notebook = element("section", "bench-notebook");
    notebook.id = "bench-notebook";
    notebook.appendChild(element("h3", "", "Laboratory notebook"));
    notebook.appendChild(element("p", "", config.guide));
    var record = element("ol", "bench-record");
    record.id = "bench-record";
    notebook.appendChild(record);
    var exportButton = element("button", "button button--quiet", "Download observations (CSV)");
    exportButton.type = "button";
    exportButton.id = "bench-download";
    exportButton.disabled = true;
    exportButton.addEventListener("click", function () {
      var rows = [["Apparatus", "Destination", "Conditions", "Observation"]].concat(history.map(function (entry) { return [entry.tool, entry.target, entry.settings, entry.message]; }));
      var content = rows.map(function (row) {
        return row.map(function (value) {
          var safe = String(value);
          if (/^[=+\-@\t\r]/.test(safe)) safe = "'" + safe;
          return '"' + safe.replace(/"/g, '""') + '"';
        }).join(",");
      }).join("\r\n");
      var url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
      var link = element("a");
      link.href = url;
      link.download = config.id + "-observations.csv";
      link.click();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
    notebook.appendChild(exportButton);
    root.appendChild(notebook);

    function say(message, tone) {
      status.textContent = message;
      status.dataset.tone = tone || "info";
    }

    function select(toolId) {
      if (busy) { say("Incubation in progress. Reset to stop it.", "warn"); return; }
      selected = toolId;
      Object.keys(toolButtons).forEach(function (key) { toolButtons[key].setAttribute("aria-pressed", String(key === selected)); });
      var tool = config.tools.find(function (item) { return item.id === toolId; });
      if (tool.defaults) Object.keys(tool.defaults).forEach(function (key) { if (inputs[key]) inputs[key].value = tool.defaults[key]; });
      say(tool.label + " selected. Set conditions, then choose its destination.");
    }

    function values() {
      var output = {};
      for (var index = 0; index < config.fields.length; index += 1) {
        var field = config.fields[index];
        var input = inputs[field.id];
        if (field.options) {
          if (!field.options.some(function (option) { return option.value === input.value; })) return null;
          output[field.id] = input.value;
        } else {
          if (!input.checkValidity() || input.value.trim() === "") return null;
          output[field.id] = Number(input.value);
          if (!Number.isFinite(output[field.id])) return null;
        }
      }
      return output;
    }

    function render() {
      config.render(state, { root: root, art: artwork, targets: targets, observation: observation, svg: svg, element: element });
      root.dataset.phase = state.phase || "ready";
      Object.keys(toolButtons).forEach(function (key) { toolButtons[key].disabled = busy; });
      Object.keys(targets).forEach(function (key) { targets[key].disabled = busy; });
      Object.keys(inputs).forEach(function (key) { inputs[key].disabled = busy; });
      exportButton.disabled = history.length === 0;
    }

    function log(result, toolId, targetId, conditions) {
      var tool = config.tools.find(function (item) { return item.id === toolId; });
      var target = config.targets.find(function (item) { return item.id === targetId; });
      var entry = { tool: tool.label, target: target.label, settings: Object.keys(conditions).map(function (key) { return key + ": " + conditions[key]; }).join("; "), message: result.message };
      history.push(entry);
      if (history.length > 60) history.shift();
      record.replaceChildren();
      history.forEach(function (item) { record.appendChild(element("li", "", item.tool + " → " + item.target + ". " + item.message)); });
      say(result.message, result.tone);
      render();
    }

    function perform(targetId) {
      if (busy) return;
      if (!selected) { say("First select an apparatus from the shelf.", "warn"); return; }
      var conditions = values();
      if (!conditions) { say("Enter valid quantities and conditions within the labelled limits.", "error"); return; }
      var toolId = selected;
      var result = config.act(state, toolId, targetId, conditions);
      if (result.wait) {
        busy = true;
        progress.hidden = false;
        progress.value = 0;
        var epoch = generation;
        var started = Date.now();
        var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        var duration = reduced ? 30 : 750;
        say("Compressed clock running: " + conditions.time + " " + (config.timeUnit || "min") + ". Reset cancels incubation.");
        render();
        timer = window.setInterval(function () {
          progress.value = Math.min(1, (Date.now() - started) / duration);
          if (progress.value >= 1) {
            window.clearInterval(timer);
            timer = null;
            if (epoch !== generation) return;
            busy = false;
            progress.hidden = true;
            var completed = result.commit();
            log(completed, toolId, targetId, conditions);
          }
        }, reduced ? 15 : 50);
      } else log(result, toolId, targetId, conditions);
    }

    function clearDrag() {
      drag = null;
      if (ghost) ghost.remove();
      ghost = null;
      Object.keys(targets).forEach(function (key) { targets[key].classList.remove("is-over"); });
    }

    document.addEventListener("pointermove", function (event) {
      if (!drag || drag.pointer !== event.pointerId) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9 && !drag.moved) return;
      if (!drag.moved) {
        drag.moved = true;
        select(drag.id);
        ghost = toolButtons[drag.id].cloneNode(true);
        ghost.removeAttribute("data-tool");
        ghost.classList.add("bench-ghost");
        ghost.setAttribute("aria-hidden", "true");
        ghost.tabIndex = -1;
        document.body.appendChild(ghost);
      }
      event.preventDefault();
      ghost.style.left = event.clientX + "px";
      ghost.style.top = event.clientY + "px";
      var over = document.elementFromPoint ? document.elementFromPoint(event.clientX, event.clientY) : null;
      var target = over && over.closest("[data-target], [data-art-target]");
      Object.keys(targets).forEach(function (key) { targets[key].classList.toggle("is-over", !!target && (target.dataset.target || target.dataset.artTarget) === key); });
    }, { passive: false });
    document.addEventListener("pointerup", function (event) {
      if (!drag || drag.pointer !== event.pointerId) return;
      var moved = drag.moved;
      var over = document.elementFromPoint ? document.elementFromPoint(event.clientX, event.clientY) : null;
      var target = over && over.closest("[data-target], [data-art-target]");
      clearDrag();
      if (moved) {
        suppressClick = true;
        window.setTimeout(function () { suppressClick = false; }, 0);
        if (target && root.contains(target)) perform(target.dataset.target || target.dataset.artTarget);
        else say("Apparatus put down outside a destination. No sample changed.", "warn");
      }
    });
    document.addEventListener("pointercancel", clearDrag);
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      clearDrag();
      selected = null;
      Object.keys(toolButtons).forEach(function (key) { toolButtons[key].setAttribute("aria-pressed", "false"); });
      say("Apparatus put down. Sample unchanged.");
    });

    function restart() {
      generation += 1;
      if (timer !== null) window.clearInterval(timer);
      timer = null;
      busy = false;
      selected = null;
      history = [];
      state = config.fresh();
      clearDrag();
      record.replaceChildren();
      progress.hidden = true;
      progress.value = 0;
      config.fields.forEach(function (field) { inputs[field.id].value = field.value; });
      Object.keys(toolButtons).forEach(function (key) { toolButtons[key].setAttribute("aria-pressed", "false"); });
      render();
      say("Fresh bench. All samples, readings and incubation clocks reset.");
    }

    render();
  }

  window.BioHandsOn = { mount: mount, svg: svg };
})();
