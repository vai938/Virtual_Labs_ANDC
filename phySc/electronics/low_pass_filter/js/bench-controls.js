(function () {
  "use strict";
  var host = document.getElementById("operating-bench");
  var power = false;
  var connected = false;
  var knobs = [];
  var powerButton = document.getElementById("bench-power");
  var switchButton = document.getElementById("bench-switch");
  function notify() {
    powerButton.setAttribute("aria-pressed", String(power));
    switchButton.setAttribute("aria-pressed", String(connected));
    powerButton.textContent = power ? "Power ON" : "Power OFF";
    switchButton.textContent = connected ? "Circuit CLOSED" : "Circuit OPEN";
    host.classList.toggle("bench--live", power && connected);
    window.dispatchEvent(new Event("benchchange"));
  }
  powerButton.addEventListener("click", function () { power = !power; notify(); });
  switchButton.addEventListener("click", function () { connected = !connected; notify(); });
  function mount(id) {
    var input = document.getElementById(id);
    var field = input.closest(".field");
    if (!field) return;
    var label = field.querySelector("label");
    var name = label.firstElementChild && label.firstElementChild.tagName !== "OUTPUT" ? label.firstElementChild.textContent : label.textContent.replace(/\s+/g, " ").trim();
    if (input.type === "number") input.type = "range";
    var dial = document.createElement("div");
    dial.className = "instrument-knob";
    dial.setAttribute("role", "slider");
    dial.tabIndex = 0;
    dial.setAttribute("aria-label", name + " rotary control");
    dial.setAttribute("aria-describedby", "bench-help");
    for (var tick = 0; tick <= 10; tick++) {
      var mark = document.createElement("span");
      mark.className = "instrument-knob__tick";
      mark.style.transform = "rotate(" + (-135 + tick * 27) + "deg)";
      dial.appendChild(mark);
    }
    var face = document.createElement("span");
    face.className = "instrument-knob__face";
    dial.appendChild(face);
    field.classList.add("instrument");
    field.insertBefore(dial, input.closest(".input-unit") || input);
    host.querySelector(".instrument-rack").appendChild(field);
    function sync() {
      var minimum = Number(input.min), maximum = Number(input.max), value = Number(input.value);
      dial.setAttribute("aria-valuemin", String(minimum));
      dial.setAttribute("aria-valuemax", String(maximum));
      dial.setAttribute("aria-valuenow", String(value));
      var output = field.querySelector("output");
      dial.setAttribute("aria-valuetext", id === "logf" ? (Math.pow(10, value).toFixed(1) + " Hz") : (output ? output.textContent : value + " kΩ"));
      dial.setAttribute("aria-disabled", String(input.disabled));
      dial.tabIndex = input.disabled ? -1 : 0;
      face.style.transform = "rotate(" + (-135 + 270 * (value - minimum) / (maximum - minimum)) + "deg)";
    }
    function set(value) {
      if (input.disabled) return;
      var step = Number(input.step) || 1;
      var minimum = Number(input.min), maximum = Number(input.max);
      input.value = String(Math.max(minimum, Math.min(maximum, minimum + Math.round((value - minimum) / step) * step)));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      sync();
    }
    dial.addEventListener("keydown", function (event) {
      var amount = Number(input.step) || 1;
      var value = Number(input.value);
      if (["ArrowUp", "ArrowRight"].indexOf(event.key) !== -1) value += amount;
      else if (["ArrowDown", "ArrowLeft"].indexOf(event.key) !== -1) value -= amount;
      else if (event.key === "PageUp") value += amount * 10;
      else if (event.key === "PageDown") value -= amount * 10;
      else if (event.key === "Home") value = Number(input.min);
      else if (event.key === "End") value = Number(input.max);
      else return;
      event.preventDefault();
      set(value);
    });
    var drag = null;
    dial.addEventListener("pointerdown", function (event) {
      if (input.disabled || (event.button !== undefined && event.button !== 0)) return;
      event.preventDefault();
      dial.focus();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, value: Number(input.value) };
      if (dial.setPointerCapture) dial.setPointerCapture(event.pointerId);
    });
    dial.addEventListener("pointermove", function (event) {
      if (!drag || drag.id !== event.pointerId) return;
      set(drag.value + ((event.clientX - drag.x) - (event.clientY - drag.y)) * (Number(input.max) - Number(input.min)) / 260);
    });
    function release() { drag = null; }
    dial.addEventListener("pointerup", release);
    dial.addEventListener("pointercancel", release);
    dial.addEventListener("lostpointercapture", release);
    input.addEventListener("input", sync);
    knobs.push(sync);
    sync();
  }
  host.getAttribute("data-knobs").split(",").forEach(mount);
  host.getAttribute("data-records").split(",").forEach(function (id) {
    var button = document.getElementById(id);
    if (button) {
      host.querySelector(".bench-records").appendChild(button);
      button.addEventListener("click", function (event) {
        if (power && connected) return;
        event.stopImmediatePropagation();
        var status = document.getElementById("status");
        status.textContent = "No reading: turn on the supply and close the circuit switch first.";
        status.setAttribute("data-tone", "warn");
      }, true);
    }
  });
  window.VLab.operatingBench = {
    isPowered: function () { return power; },
    isLive: function () { return power && connected; },
    sync: function () { knobs.forEach(function (sync) { sync(); }); },
    reset: function () { power = false; connected = false; notify(); }
  };
})();
