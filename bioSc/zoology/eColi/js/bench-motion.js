(function () {
  "use strict";
  if (!window.matchMedia) window.matchMedia = function (query) {return {matches: false, media: query, addEventListener: function () {}};};
  if (!navigator.vibrate) navigator.vibrate = function () {return false;};
  var volumeRequirements = {".flask": ["GTE-input", 100], ".SDS-flask": ["SDS-input", 400], ".nacl-flask": ["Nacl-input", 60], ".iso-beaker": ["iso-input", 700], ".dis-water": ["dis-input", 50]};
  var positions = new WeakMap();
  var controllers = new Map();
  var destinations = Object.assign({".discard": "discard", ".flask": "flask", ".iso-beaker": "iso beaker", ".eppen-full": "eppen full", ".centrifuge-full": "centrifuge full", ".dis-water": "dis water", ".SDS-flask": "SDS flask", ".nacl-flask": "Salt solution"}, {
    ".eppen-full": "Eppendorf tube",
    ".centrifuge-full": "Centrifuge",
    ".flask": "GTE buffer",
    ".SDS-flask": "SDS solution",
    ".potAce": "Potassium acetate",
    ".iso-prop": "Isopropanol",
    ".dis-water": "Distilled water",
    ".discard": "Waste container",
    ".Nacl-flask": "Salt solution"
  });

  function elements(selector) {
    if (typeof selector === "string") return Array.from(document.querySelectorAll(selector));
    if (selector && selector.nodeType) return [selector];
    return Array.from(selector || []);
  }

  function position(element) {
    if (!positions.has(element)) positions.set(element, {translateX: "0px", translateY: "0px", rotate: "0deg"});
    return positions.get(element);
  }

  function apply(element, properties) {
    var state = position(element);
    var values = Object.assign({}, properties.css || {}, properties);
    Object.keys(values).forEach(function (property) {
      var value = values[property];
      if (["duration", "delay", "ease", "repeat", "yoyo", "onComplete", "css", "overwrite"].includes(property)) return;
      if (typeof value === "function") { value = value.call(element, 0, element); if (value === undefined) return; }
      if (property === "x" || property === "translateX") state.translateX = typeof value === "number" ? value + "px" : value;
      else if (property === "y" || property === "translateY") state.translateY = typeof value === "number" ? value + "px" : value;
      else if (property === "rotation" || property === "rotate") state.rotate = typeof value === "number" ? value + "deg" : value;
      else if (property === "scale") state.scale = value;
      else if (property === "autoAlpha") {
        element.style.opacity = value;
        element.style.visibility = Number(value) ? "visible" : "hidden";
      } else {
        var needsUnit = ["left", "top", "right", "bottom", "width", "height"].includes(property);
        element.style[property] = typeof value === "number" && needsUnit ? value + "px" : String(value);
      }
    });
    element.style.transform = "translate(" + state.translateX + "," + state.translateY + ") rotate(" + state.rotate + ")" + (state.scale ? " scale(" + state.scale + ")" : "");
  }

  function to(selector, properties) {
    var targets = elements(selector);
    var duration = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Number(properties.duration === undefined ? 0.5 : properties.duration);
    var delay = Math.max(0, Number(properties.delay) || 0);
    function update() {
      targets.forEach(function (target) {
        target.style.transition = duration ? "transform " + duration + "s linear, opacity " + duration + "s linear" : "none";
        apply(target, properties);
      });
      if (typeof properties.onComplete === "function") setTimeout(properties.onComplete, duration * 1000);
    }
    if (delay) setTimeout(update, delay * 1000);
    else update();
  }

  function pixelValue(value, dimension) {
    return String(value).endsWith("%") ? parseFloat(value) / 100 * dimension : parseFloat(value) || 0;
  }

  function create(selector, options) {
    return elements(selector).map(function (target) {
      var previous = controllers.get(target);
      if (previous) previous.kill();
      var controller = {
        target: target,
        options: options,
        active: true,
        hitTest: function (destination) {
          var sourceRect = target.getBoundingClientRect();
          return elements(destination).some(function (candidate) {
            var candidateRect = candidate.getBoundingClientRect();
            return sourceRect.width > 0 && candidateRect.width > 0 && sourceRect.left < candidateRect.right && sourceRect.right > candidateRect.left && sourceRect.top < candidateRect.bottom && sourceRect.bottom > candidateRect.top;
          });
        }
      };
      function correctVolume(destination) {
        if (!target.classList.contains("pippete") && !target.classList.contains("pippete1")) return true;
        var requirement = volumeRequirements[destination];
        var input = requirement && document.getElementById(requirement[0]);
        if (!input || Number(input.value) === requirement[1]) { controller.feedback = ""; return true; }
        controller.feedback = "Set " + destinations[destination] + " volume to " + requirement[1] + " µL before filling the pipette.";
        var instruction = document.querySelector(".instruct-info");
        if (instruction && instruction.textContent !== controller.feedback) instruction.textContent = controller.feedback;
        return false;
      }
      var start = null;
      function notify(name) {
        if (name === "onDrag" && Object.keys(volumeRequirements).some(function (destination) { return controller.hitTest(destination) && !correctVolume(destination); })) return;
        if (controller.active && typeof options[name] === "function") options[name].call(controller);
      }
      function move(horizontal, vertical) {
        if (!controller.active) return;
        var rect = target.getBoundingClientRect();
        var state = position(target);
        var nextHorizontal = pixelValue(state.translateX, rect.width) + horizontal;
        var nextVertical = pixelValue(state.translateY, rect.height) + vertical;
        var bounds = elements(options.bounds)[0];
        if (bounds) {
          var boundary = bounds.getBoundingClientRect();
          if (boundary.width > 0 && boundary.height > 0) {
            nextHorizontal -= Math.max(0, rect.right + horizontal - boundary.right);
            nextHorizontal += Math.max(0, boundary.left - rect.left - horizontal);
            nextVertical -= Math.max(0, rect.bottom + vertical - boundary.bottom);
            nextVertical += Math.max(0, boundary.top - rect.top - vertical);
          }
        }
        target.style.transition = "none";
        apply(target, {translateX: nextHorizontal, translateY: nextVertical});
        notify("onDrag");
      }
      function pointerDown(event) {
        if (!controller.active || event.button > 0) return;
        event.preventDefault();
        start = {horizontal: event.clientX, vertical: event.clientY};
        if (target.setPointerCapture && event.pointerId !== undefined) target.setPointerCapture(event.pointerId);
        notify("onDragStart");
      }
      function pointerMove(event) {
        if (!start || !controller.active) return;
        var horizontal = event.clientX - start.horizontal;
        var vertical = event.clientY - start.vertical;
        start = {horizontal: event.clientX, vertical: event.clientY};
        move(horizontal, vertical);
      }
      function pointerUp() {
        if (!start) return;
        start = null;
        notify("onDragEnd");
      }
      function keyboard(event) {
        if (!controller.active) return;
        var directions = {ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20]};
        if (directions[event.key]) {
          event.preventDefault();
          move(directions[event.key][0], directions[event.key][1]);
          notify("onDragEnd");
        }
      }
      target.style.touchAction = "none";
      target.style.cursor = "grab";
      target.setAttribute("tabindex", "0");
      target.setAttribute("aria-disabled", "false");
      target.setAttribute("role", "button");
      target.setAttribute("aria-label", "Move " + (target.getAttribute("class") || "equipment") + "; use arrow keys or the equipment controls below the bench");
      target.addEventListener("pointerdown", pointerDown);
      window.addEventListener("pointermove", pointerMove);
      window.addEventListener("pointerup", pointerUp);
      window.addEventListener("pointercancel", pointerUp);
      target.addEventListener("keydown", keyboard);
      controller.moveTo = function (destination) {
        if (!controller.active || target.hidden || target.style.display === "none") return false;
        if (!correctVolume(destination)) return false;
        var candidate = elements(destination)[0];
        if (!candidate) return false;
        var sourceRect = target.getBoundingClientRect();
        var candidateRect = candidate.getBoundingClientRect();
        if (!candidateRect.width || !candidateRect.height) return false;
        move(candidateRect.left + candidateRect.width / 2 - sourceRect.left - sourceRect.width / 2, candidateRect.top + candidateRect.height / 2 - sourceRect.top - sourceRect.height / 2);
        notify("onDragEnd");
        return true;
      };
      controller.kill = function () {
        controller.active = false;
        start = null;
        target.setAttribute("aria-disabled", "true");
        target.setAttribute("tabindex", "-1");
        target.removeEventListener("pointerdown", pointerDown);
        window.removeEventListener("pointermove", pointerMove);
        window.removeEventListener("pointerup", pointerUp);
        window.removeEventListener("pointercancel", pointerUp);
        target.removeEventListener("keydown", keyboard);
      };
      controller.disable = function () {controller.active = false; start = null; target.setAttribute("aria-disabled", "true");};
      controller.enable = function () {controller.active = true; target.setAttribute("aria-disabled", "false");};
      controllers.set(target, controller);
      return controller;
    });
  }

  window.addEventListener("load", function () { window.VLabBenchReady = true; });
  window.BenchMotion = {play: function (audio) { try { var playing = audio.play(); if (playing && playing.catch) playing.catch(function () {}); } catch (error) {} }, to: to, legacyTo: function (target, duration, properties) {to(target, Object.assign({duration: duration}, properties));}};
  window.BenchDrag = {create: create, controllers: controllers, destinations: destinations};
})();
