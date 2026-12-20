/*
 * V-Lab @ ANDC experiment behaviour, shared by every experiment page.
 * Plain JavaScript, no dependencies. Load it with `defer` after portal.js.
 *
 * On every page it wires up, when present:
 *   - the section nav (.xp-toc): highlights the section being read
 *   - code blocks (.xp-code): adds a working Copy button
 *   - self-check quizzes (form.xp-quiz)
 *   - range sliders (.range): keeps the filled part of the track in sync
 *   - switches (.switch[role="switch"]): toggles aria-checked
 *
 * It also exposes window.VLab for simulator scripts:
 *   VLab.compile(expr, vars)   safe maths expression -> function (no eval)
 *   VLab.plot(el, options)     responsive SVG line/point chart
 *   VLab.fmt(n, digits)        tidy number formatting
 *   VLab.downloadCSV(name, rows)
 *   VLab.prefersReducedMotion()
 *   VLab.syncRange(input)
 */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var VLab = window.VLab || {};

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* ---------- Section nav ---------- */
  function initToc() {
    var toc = document.querySelector(".xp-toc");
    if (!toc) return;
    var links = Array.prototype.slice.call(toc.querySelectorAll('a[href^="#"]'));
    var sections = links
      .map(function (link) {
        return document.getElementById(link.getAttribute("href").slice(1));
      })
      .filter(Boolean);
    if (!sections.length) return;
    var list = toc.querySelector("ol");
    var current = null;

    function setActive(id) {
      if (id === current) return;
      current = id;
      links.forEach(function (link) {
        var on = link.getAttribute("href") === "#" + id;
        if (on) {
          link.setAttribute("aria-current", "true");
          // In the phone bar, keep the active link visible without moving the page.
          if (list && list.scrollWidth > list.clientWidth) {
            var left = link.offsetLeft - (list.clientWidth - link.offsetWidth) / 2;
            list.scrollTo({ left: left, behavior: prefersReducedMotion() ? "auto" : "smooth" });
          }
        } else {
          link.removeAttribute("aria-current");
        }
      });
    }

    function update() {
      // The active section is the last one whose top has passed a line a
      // third of the way down the viewport.
      var line = window.innerHeight * 0.33;
      var active = sections[0].id;
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].getBoundingClientRect().top - line <= 0) active = sections[i].id;
      }
      // At the very bottom, the last section is active even if it is short.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        active = sections[sections.length - 1].id;
      }
      setActive(active);
    }

    var ticking = false;
    window.addEventListener(
      "scroll",
      function () {
        if (ticking) return;
        ticking = true;
        window.requestAnimationFrame(function () {
          ticking = false;
          update();
        });
      },
      { passive: true }
    );
    window.addEventListener("resize", update);
    update();
  }

  /* ---------- Code blocks ---------- */
  function initCode() {
    Array.prototype.forEach.call(document.querySelectorAll(".xp-code"), function (block) {
      var button = block.querySelector(".xp-code__copy");
      var code = block.querySelector("code");
      if (!button || !code) return;
      if (!navigator.clipboard) {
        button.hidden = true;
        return;
      }
      var label = button.textContent;
      var timer;
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(code.textContent.replace(/^\n+|\s+$/g, "") + "\n").then(
          function () {
            button.textContent = "Copied";
            clearTimeout(timer);
            timer = setTimeout(function () {
              button.textContent = label;
            }, 1800);
          },
          function () {
            button.textContent = "Copy failed";
          }
        );
      });
    });
  }

  /* ---------- Self-check ---------- */
  function initQuiz(form) {
    var questions = Array.prototype.slice.call(form.querySelectorAll(".xp-quiz__q"));
    var score = form.querySelector(".xp-quiz__score");

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var right = 0;
      var answered = 0;
      questions.forEach(function (q) {
        var answer = q.getAttribute("data-answer");
        var chosen = q.querySelector("input:checked");
        var why = q.querySelector(".xp-quiz__why");
        Array.prototype.forEach.call(q.querySelectorAll(".xp-quiz__opt"), function (opt) {
          var input = opt.querySelector("input");
          opt.classList.toggle("is-correct", input.value === answer && !!chosen);
          opt.classList.toggle("is-wrong", input.checked && input.value !== answer);
        });
        if (chosen) {
          answered += 1;
          if (chosen.value === answer) right += 1;
          if (why) why.hidden = false;
        }
      });
      if (score) {
        score.textContent =
          answered < questions.length
            ? "Answer every question to see your score (" + answered + " of " + questions.length + " answered)."
            : right + " of " + questions.length + " correct.";
      }
    });

    form.addEventListener("reset", function () {
      Array.prototype.forEach.call(form.querySelectorAll(".xp-quiz__opt"), function (opt) {
        opt.classList.remove("is-correct", "is-wrong");
      });
      Array.prototype.forEach.call(form.querySelectorAll(".xp-quiz__why"), function (why) {
        why.hidden = true;
      });
      if (score) score.textContent = "";
    });
  }

  /* ---------- Sliders and switches ---------- */
  function syncRange(input) {
    var min = Number(input.min || 0);
    var max = Number(input.max || 100);
    var pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
    input.style.setProperty("--fill", pct + "%");
  }

  function initControls() {
    Array.prototype.forEach.call(document.querySelectorAll(".range"), function (input) {
      syncRange(input);
      input.addEventListener("input", function () {
        syncRange(input);
      });
    });
    document.addEventListener("click", function (event) {
      var sw = event.target.closest(".switch[role='switch']");
      if (!sw || sw.disabled) return;
      var next = sw.getAttribute("aria-checked") !== "true";
      sw.setAttribute("aria-checked", String(next));
      sw.dispatchEvent(new CustomEvent("switch-change", { bubbles: true, detail: { checked: next } }));
    });
  }

  /* ---------- Number formatting ---------- */
  function fmt(n, digits) {
    if (n === null || n === undefined || Number.isNaN(n)) return "–";
    if (!Number.isFinite(n)) return n > 0 ? "∞" : "−∞";
    var d = digits === undefined ? 6 : digits;
    var abs = Math.abs(n);
    var out;
    if (abs !== 0 && (abs < 1e-4 || abs >= 1e7)) {
      var parts = n.toExponential(Math.max(1, Math.min(d, 6) - 1)).split("e");
      var sup = { "-": "⁻", "+": "", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
      var exp = parts[1].split("").map(function (ch) { return sup[ch]; }).join("");
      var mant = parts[0].indexOf(".") !== -1 ? parts[0].replace(/0+$/, "").replace(/\.$/, "") : parts[0];
      return mant.replace("-", "−") + " × 10" + exp;
    }
    out = n.toFixed(d);
    if (out.indexOf(".") !== -1) out = out.replace(/0+$/, "").replace(/\.$/, "");
    if (out === "-0") out = "0";
    return out.replace("-", "−");
  }

  /* ---------- CSV export ---------- */
  function downloadCSV(filename, rows) {
    var text = rows
      .map(function (row) {
        return row
          .map(function (cell) {
            var s = String(cell === null || cell === undefined ? "" : cell);
            if (typeof cell === "string" && (/^[\t\r]/.test(s) || (/^\s*[=+\-@]/.test(s) && !/^[+\-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+\-]?\d+)?$/.test(s.trim())))) s = "'" + s;
            return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          })
          .join(",");
      })
      .join("\r\n");
    var blob = new Blob([text + "\r\n"], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  /* ---------- Safe expression compiler ----------
   * Grammar (standard precedence, ^ is right-associative, unary minus binds
   * looser than ^ so -x^2 = -(x^2)):
   *   expr   := term (('+'|'-') term)*
   *   term   := unary (('*'|'/'|implicit) unary)*
   *   unary  := ('+'|'-') unary | power
   *   power  := atom ('^' unary)?
   *   atom   := number | name | name '(' expr ')' | '(' expr ')' | '|' expr '|'
   * Functions: sin cos tan asin acos atan sinh cosh tanh exp ln log (base 10)
   *            log2 sqrt cbrt abs floor ceil sign. Constants: pi, e.
   * Implicit multiplication works for 2x, 3sin(x), 2(x+1), (x+1)(x-1).
   * Returns a function of the named variables (default ["x"]).
   */
  var FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2,
    sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs,
    floor: Math.floor, ceil: Math.ceil, sign: Math.sign
  };
  var CONSTS = { pi: Math.PI, e: Math.E };

  function known(name, vars) {
    return vars.indexOf(name) !== -1 ||
      Object.prototype.hasOwnProperty.call(FUNCS, name) ||
      Object.prototype.hasOwnProperty.call(CONSTS, name);
  }

  function compile(source, vars) {
    vars = vars || ["x"];
    // Split runs of letters such as "xsin" or "pix" into known names.
    function splitName(name) {
      if (known(name, vars)) return [name];
      var out = [];
      var rest = name;
      while (rest) {
        var hit = "";
        for (var len = rest.length; len > 0; len--) {
          if (known(rest.slice(0, len), vars)) { hit = rest.slice(0, len); break; }
        }
        if (!hit) return [name];
        out.push(hit);
        rest = rest.slice(hit.length);
      }
      return out;
    }
    var src = String(source || "")
      .replace(/\*\*/g, "^")
      .replace(/[−–]/g, "-")
      .replace(/[×·]/g, "*")
      .replace(/÷/g, "/")
      .replace(/π/g, "pi")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3");
    var tokens = [];
    var re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z_0-9]*)|(\S))/g;
    var m;
    src = src.trim();
    while (re.lastIndex < src.length && (m = re.exec(src)) !== null) {
      if (m[1] !== undefined) tokens.push({ t: "num", v: parseFloat(m[1]) });
      else if (m[2] !== undefined) splitName(m[2].toLowerCase()).forEach(function (n) { tokens.push({ t: "name", v: n }); });
      else if (m[3] !== undefined) {
        if (!/[+\-*/^()|]/.test(m[3])) throw new SyntaxError("Unexpected character “" + m[3] + "”.");
        tokens.push({ t: "op", v: m[3] });
      }
    }
    if (!tokens.length) throw new SyntaxError("Enter a function of " + vars.join(", ") + ".");

    var pos = 0;
    var absDepth = 0;
    function peek() { return tokens[pos]; }
    function isOp(tok, v) { return tok && tok.t === "op" && tok.v === v; }
    function expect(v) {
      if (!isOp(peek(), v)) throw new SyntaxError("Expected “" + v + "”.");
      pos++;
    }

    function parseExpr() {
      var node = parseTerm();
      while (isOp(peek(), "+") || isOp(peek(), "-")) {
        var op = tokens[pos++].v;
        node = { k: op, a: node, b: parseTerm() };
      }
      return node;
    }
    function startsAtom(tok) {
      if (!tok) return false;
      if (tok.t === "num" || tok.t === "name") return true;
      if (isOp(tok, "(")) return true;
      return isOp(tok, "|") && absDepth === 0;
    }
    function parseTerm() {
      var node = parseUnary();
      for (;;) {
        var tok = peek();
        if (isOp(tok, "*") || isOp(tok, "/")) {
          pos++;
          node = { k: tok.v, a: node, b: parseUnary() };
        } else if (startsAtom(tok)) {
          node = { k: "*", a: node, b: parseUnary() };
        } else break;
      }
      return node;
    }
    function parseUnary() {
      if (isOp(peek(), "-")) { pos++; return { k: "neg", a: parseUnary() }; }
      if (isOp(peek(), "+")) { pos++; return parseUnary(); }
      return parsePower();
    }
    function parsePower() {
      var base = parseAtom();
      if (isOp(peek(), "^")) {
        pos++;
        return { k: "^", a: base, b: parseUnary() };
      }
      return base;
    }
    function parseAtom() {
      var tok = tokens[pos++];
      if (!tok) throw new SyntaxError("The expression ends too early.");
      if (tok.t === "num") return { k: "num", v: tok.v };
      if (isOp(tok, "(")) {
        var inner = parseExpr();
        expect(")");
        return inner;
      }
      if (isOp(tok, "|")) {
        absDepth++;
        var body = parseExpr();
        absDepth--;
        expect("|");
        return { k: "fn", f: Math.abs, a: body };
      }
      if (tok.t === "name") {
        var name = tok.v;
        if (vars.indexOf(name) !== -1) return { k: "var", i: vars.indexOf(name) };
        if (Object.prototype.hasOwnProperty.call(FUNCS, name)) {
          if (!isOp(peek(), "(")) throw new SyntaxError("Write " + name + "(…) with brackets.");
          pos++;
          var arg = parseExpr();
          expect(")");
          return { k: "fn", f: FUNCS[name], a: arg };
        }
        if (Object.prototype.hasOwnProperty.call(CONSTS, name)) return { k: "num", v: CONSTS[name] };
        throw new SyntaxError("Unknown name “" + name + "”. Use " + vars.join(", ") + ", pi, e or a function such as sin( ).");
      }
      throw new SyntaxError("Unexpected “" + tok.v + "”.");
    }

    var tree = parseExpr();
    if (pos < tokens.length) throw new SyntaxError("Unexpected “" + tokens[pos].v + "”.");

    function evaluate(node, args) {
      switch (node.k) {
        case "num": return node.v;
        case "var": return args[node.i];
        case "neg": return -evaluate(node.a, args);
        case "+": return evaluate(node.a, args) + evaluate(node.b, args);
        case "-": return evaluate(node.a, args) - evaluate(node.b, args);
        case "*": return evaluate(node.a, args) * evaluate(node.b, args);
        case "/": return evaluate(node.a, args) / evaluate(node.b, args);
        case "^": return Math.pow(evaluate(node.a, args), evaluate(node.b, args));
        case "fn": return node.f(evaluate(node.a, args));
      }
      return NaN;
    }

    return function () {
      return evaluate(tree, arguments);
    };
  }

  /* ---------- Plot ----------
   * VLab.plot(container, {
   *   label: "Accessible description of the chart",
   *   xLabel: "x", yLabel: "f(x)",
   *   x: { min, max }, y: { min, max }      optional fixed domains
   *   aspect: 0.62                          height / width
   *   zero: true                            draw the x and y zero lines
   *   series: [{
   *     name: "f(x)", points: [[x, y], ...],
   *     style: "line" | "points" | "both" | "step",
   *     color: 1..4 | "muted", dashed: false, radius: 3
   *   }],
   *   marks: [{ x: 1.2, y: 0, label: "root" }]   labelled highlight points
 *   bands: [{ x1: 0, x2: 1, color: 1 }]          shaded x-ranges
   * })
   * Returns { update(options) }. Redraws on resize.
   */
  function niceStep(span, target) {
    var raw = span / Math.max(1, target);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var step = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
    return step * mag;
  }

  function ticks(min, max, target) {
    if (!(max > min)) return [min];
    var step = niceStep(max - min, target);
    var out = [];
    var start = Math.ceil(min / step - 1e-9) * step;
    for (var v = start; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return out;
  }

  function tickLabel(v, step) {
    var decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    var abs = Math.abs(v);
    if (abs !== 0 && (abs >= 1e5 || abs < 1e-3)) return v.toExponential(1).replace("-", "−");
    return v.toFixed(Math.min(decimals, 6)).replace("-", "−");
  }

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVG_NS, name);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) node.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(node);
    return node;
  }

  function seriesColor(c) {
    var styles = getComputedStyle(document.documentElement);
    var key = c === "muted" ? "--series-muted" : "--series-" + (c || 1);
    return styles.getPropertyValue(key).trim() || "#0f4c54";
  }

  function plot(container, options) {
    var opts = options;
    container.classList.add("plot");
    container.innerHTML = "";
    var legend = document.createElement("ul");
    legend.className = "plot__legend";
    var frame = document.createElement("div");
    frame.className = "plot__frame";
    container.appendChild(legend);
    container.appendChild(frame);

    function domain(axis, fixed) {
      var min = Infinity;
      var max = -Infinity;
      opts.series.forEach(function (s) {
        s.points.forEach(function (p) {
          var v = p[axis];
          if (Number.isFinite(v)) {
            if (v < min) min = v;
            if (v > max) max = v;
          }
        });
      });
      (opts.marks || []).forEach(function (mk) {
        var v = axis === 0 ? mk.x : mk.y;
        if (Number.isFinite(v)) {
          if (v < min) min = v;
          if (v > max) max = v;
        }
      });
      if (fixed && Number.isFinite(fixed.min)) min = fixed.min;
      if (fixed && Number.isFinite(fixed.max)) max = fixed.max;
      if (!Number.isFinite(min) || !Number.isFinite(max)) {
        min = 0;
        max = 1;
      }
      if (min === max) {
        var pad0 = Math.abs(min) * 0.1 || 1;
        min -= pad0;
        max += pad0;
      } else if (!(fixed && (Number.isFinite(fixed.min) || Number.isFinite(fixed.max)))) {
        var pad = (max - min) * 0.06;
        min -= pad;
        max += pad;
      }
      return [min, max];
    }

    function draw() {
      var width = Math.max(260, Math.round(frame.clientWidth - 16 || 600));
      var height = Math.round(width * (opts.aspect || 0.62));
      if (width < 420) height = Math.round(width * 0.82);
      var m = { top: 12, right: 16, bottom: 46, left: 58 };
      var w = width - m.left - m.right;
      var h = height - m.top - m.bottom;
      var xd = domain(0, opts.x);
      var yd = domain(1, opts.y);
      var xt = ticks(xd[0], xd[1], width < 420 ? 4 : 7);
      var yt = ticks(yd[0], yd[1], 5);
      var xs = function (v) { return m.left + ((v - xd[0]) / (xd[1] - xd[0])) * w; };
      var ys = function (v) { return m.top + h - ((v - yd[0]) / (yd[1] - yd[0])) * h; };
      var xstep = xt.length > 1 ? xt[1] - xt[0] : 1;
      var ystep = yt.length > 1 ? yt[1] - yt[0] : 1;

      frame.innerHTML = "";
      var svg = el("svg", {
        viewBox: "0 0 " + width + " " + height,
        role: "img",
        "aria-label": opts.label || ""
      }, frame);

      var grid = el("g", { class: "plot__grid" }, svg);
      xt.forEach(function (v) { el("line", { x1: xs(v), x2: xs(v), y1: m.top, y2: m.top + h }, grid); });
      yt.forEach(function (v) { el("line", { x1: m.left, x2: m.left + w, y1: ys(v), y2: ys(v) }, grid); });

      if (opts.zero !== false) {
        if (yd[0] < 0 && yd[1] > 0) el("line", { class: "plot__zero", x1: m.left, x2: m.left + w, y1: ys(0), y2: ys(0) }, svg);
        if (xd[0] < 0 && xd[1] > 0) el("line", { class: "plot__zero", x1: xs(0), x2: xs(0), y1: m.top, y2: m.top + h }, svg);
      }

      var axis = el("g", { class: "plot__axis" }, svg);
      el("path", { d: "M" + m.left + " " + m.top + "V" + (m.top + h) + "H" + (m.left + w), fill: "none" }, axis);
      xt.forEach(function (v) {
        var t = el("text", { x: xs(v), y: m.top + h + 18, "text-anchor": "middle", "font-size": 11 }, axis);
        t.textContent = tickLabel(v, xstep);
      });
      yt.forEach(function (v) {
        var t = el("text", { x: m.left - 8, y: ys(v) + 4, "text-anchor": "end", "font-size": 11 }, axis);
        t.textContent = tickLabel(v, ystep);
      });
      if (opts.xLabel) {
        var xl = el("text", { class: "plot__label", x: m.left + w / 2, y: height - 6, "text-anchor": "middle", "font-size": 12 }, svg);
        xl.textContent = opts.xLabel;
      }
      if (opts.yLabel) {
        var yl = el("text", {
          class: "plot__label",
          transform: "translate(14 " + (m.top + h / 2) + ") rotate(-90)",
          "text-anchor": "middle",
          "font-size": 12
        }, svg);
        yl.textContent = opts.yLabel;
      }

      var clipId = "clip-" + Math.random().toString(36).slice(2, 9);
      var defs = el("defs", {}, svg);
      var clip = el("clipPath", { id: clipId }, defs);
      el("rect", { x: m.left - 6, y: m.top - 6, width: w + 12, height: h + 12 }, clip);
      var body = el("g", { "clip-path": "url(#" + clipId + ")" }, svg);

      // Shaded x-ranges, e.g. the current bracket [a, b] of a root finder.
      (opts.bands || []).forEach(function (band) {
        var x1 = xs(Math.max(band.x1, xd[0]));
        var x2 = xs(Math.min(band.x2, xd[1]));
        if (!(x2 >= x1)) return;
        var color = seriesColor(band.color || 1);
        el("rect", { x: x1, y: m.top, width: Math.max(1, x2 - x1), height: h, fill: color, "fill-opacity": 0.08 }, body);
        el("line", { x1: x1, x2: x1, y1: m.top, y2: m.top + h, stroke: color, "stroke-opacity": 0.55, "stroke-dasharray": "3 3" }, body);
        el("line", { x1: x2, x2: x2, y1: m.top, y2: m.top + h, stroke: color, "stroke-opacity": 0.55, "stroke-dasharray": "3 3" }, body);
      });

      opts.series.forEach(function (s) {
        var color = seriesColor(s.color);
        var style = s.style || "line";
        if (style !== "points") {
          var d = "";
          var pen = false;
          var prev = null;
          s.points.forEach(function (p) {
            var ok = Number.isFinite(p[0]) && Number.isFinite(p[1]);
            // Break the line at gaps and at jumps that leave the frame (poles).
            if (ok && prev && Math.abs(p[1] - prev[1]) > (yd[1] - yd[0]) * 4) ok = false;
            if (!ok) { pen = false; prev = null; return; }
            if (style === "step" && pen) d += "H" + xs(p[0]).toFixed(2) + "V" + ys(p[1]).toFixed(2);
            else d += (pen ? "L" : "M") + xs(p[0]).toFixed(2) + " " + ys(p[1]).toFixed(2);
            pen = true;
            prev = p;
          });
          el("path", {
            d: d,
            fill: "none",
            stroke: color,
            "stroke-width": s.width || 2,
            "stroke-linejoin": "round",
            "stroke-linecap": "round",
            "stroke-dasharray": s.dashed ? "5 4" : null
          }, body);
        }
        if (style === "points" || style === "both") {
          s.points.forEach(function (p) {
            if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
            el("circle", { cx: xs(p[0]), cy: ys(p[1]), r: s.radius || 3.2, fill: s.hollow ? "#fff" : color, stroke: color, "stroke-width": 1.5 }, body);
          });
        }
      });

      (opts.marks || []).forEach(function (mk) {
        if (!Number.isFinite(mk.x) || !Number.isFinite(mk.y)) return;
        var color = seriesColor(mk.color || 2);
        el("circle", { cx: xs(mk.x), cy: ys(mk.y), r: 5.5, fill: "#fff", stroke: color, "stroke-width": 2.5 }, svg);
        if (mk.label) {
          var right = xs(mk.x) < m.left + w * 0.7;
          var t = el("text", {
            x: xs(mk.x) + (right ? 10 : -10),
            y: ys(mk.y) - 10,
            "text-anchor": right ? "start" : "end",
            "font-size": 12,
            fill: color,
            "font-weight": 600
          }, svg);
          t.textContent = mk.label;
        }
      });
    }

    function drawLegend() {
      legend.innerHTML = "";
      var named = opts.series.filter(function (s) { return s.name; });
      legend.hidden = named.length < 2 && !opts.legend;
      named.forEach(function (s) {
        var li = document.createElement("li");
        var key = document.createElement("span");
        key.className = "plot__key" + (s.style === "points" ? " plot__key--dot" : "") + (s.dashed ? " plot__key--dash" : "");
        key.style.color = seriesColor(s.color);
        key.setAttribute("aria-hidden", "true");
        li.appendChild(key);
        li.appendChild(document.createTextNode(s.name));
        legend.appendChild(li);
      });
    }

    drawLegend();
    draw();

    var lastWidth = frame.clientWidth;
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        if (Math.abs(frame.clientWidth - lastWidth) < 4) return;
        lastWidth = frame.clientWidth;
        draw();
      }).observe(frame);
    }

    return {
      update: function (next) {
        opts = next;
        drawLegend();
        draw();
      }
    };
  }

  VLab.compile = compile;
  VLab.plot = plot;
  VLab.fmt = fmt;
  VLab.downloadCSV = downloadCSV;
  VLab.prefersReducedMotion = prefersReducedMotion;
  VLab.syncRange = syncRange;
  window.VLab = VLab;

  function init() {
    initToc();
    initCode();
    initControls();
    Array.prototype.forEach.call(document.querySelectorAll("form.xp-quiz"), initQuiz);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
