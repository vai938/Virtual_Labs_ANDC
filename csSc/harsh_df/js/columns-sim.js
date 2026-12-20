/*
 * DataFrame, set II: adding columns to an empty DataFrame, line by line.
 *
 * The program is generated from the controls and executed up front with
 * MiniDF (../dataframe/js/minidf.js), keeping a snapshot of the DataFrame
 * and of the printed output after every line. The stepper then moves through
 * the snapshots. Errors stop the program at the line that raised them, with
 * the message pandas or NumPy gives:
 *
 *   ValueError: Length of values (3) does not match length of index (5)
 *   ValueError: Integers to negative integer powers are not allowed.
 *
 * Computed columns follow NumPy's rules: integer + − * and ** with a
 * non-negative integer power stay int64; / or a decimal number gives float64.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var M = window.MiniDF;
  var $ = function (id) { return document.getElementById(id); };
  var NAME_RE = /^[A-Za-z_][A-Za-z0-9_]{0,19}$/;

  var state = {
    lines: [],
    snaps: [],
    errorAt: -1,
    step: 0,
    loaded: false
  };

  /* ---------- Model ---------- */
  function firstPrimes(n) {
    var primes = [];
    var num = 2;
    while (primes.length < n) {
      var isPrime = true;
      for (var i = 0; i < primes.length; i++) {
        if (num % primes[i] === 0) { isPrime = false; break; }
      }
      if (isPrime) primes.push(num);
      num += 1;
    }
    return primes;
  }

  // Tokenise an expression in x, insert the implicit multiplications and
  // return its Python form (x -> df['Prime'], ^ -> **) and its kind.
  function translate(expr) {
    var src = String(expr).replace(/[−–]/g, "-").replace(/×/g, "*").trim();
    if (!src) throw new Error("Enter an expression in x, for example x^3.");
    if (!/^[0-9x+\-*/^().\s]+$/.test(src)) throw new Error("Use only numbers, x, + − * / ^ and brackets.");
    var tokens = src.match(/\d+\.?\d*|\.\d+|x|[+\-*/^()]/g) || [];
    var out = [];
    var prev = null;
    var isOperand = function (t) { return t === "x" || t === ")" || /^[\d.]/.test(t); };
    tokens.forEach(function (t) {
      if (prev && isOperand(prev) && (t === "x" || t === "(" || /^[\d.]/.test(t))) out.push("*");
      out.push(t);
      prev = t;
    });
    var python = out.map(function (t, i) {
      var before = i ? out[i - 1] : null;
      var unary = (t === "-" || t === "+") && (before === null || before === "(" || before === "^" || /^[+\-*/]$/.test(before));
      if (t === "x") return "df['Prime']";
      if (unary) return t;
      if (t === "^") return " ** ";
      if (t === "+" || t === "-" || t === "*" || t === "/") return " " + t + " ";
      return t;
    }).join("").replace(/\s+/g, " ").trim();
    var compiled = V.compile(out.join(""), ["x"]);
    return {
      python: python,
      fn: compiled,
      division: out.indexOf("/") !== -1,
      decimal: out.some(function (t) { return /\./.test(t); })
    };
  }

  function computedColumn(primes, tr) {
    var vals = primes.map(function (p) { return tr.fn(p); });
    if (vals.some(function (v) { return !Number.isFinite(v); })) {
      throw new M.PyError("Simulator", "the expression gives a result that is not a finite number (for example a division by zero)");
    }
    if (tr.division || tr.decimal) return vals.map(M.F);
    if (vals.some(function (v) { return !Number.isInteger(v); })) {
      throw new M.PyError("ValueError", "Integers to negative integer powers are not allowed.");
    }
    if (vals.some(function (v) { return Math.abs(v) > Number.MAX_SAFE_INTEGER; })) {
      throw new M.PyError("Simulator", "the values are too large for this simulator (int64 would overflow)");
    }
    return vals.map(M.I);
  }

  function buildProgram(cfg) {
    var lines = [];
    var primes = firstPrimes(cfg.n);
    lines.push({ code: "import pandas as pd", run: function (f) { return { frame: f, what: "Imports the pandas library under the short name pd." }; } });
    lines.push({ code: "df = pd.DataFrame()", run: function () { return { frame: M.emptyFrame(), what: "Creates an empty DataFrame: no rows and no columns." }; } });
    lines.push({ code: "print(df)", print: true, run: function (f) { return { frame: f, out: M.toString(f), what: "Prints the empty DataFrame." }; } });
    lines.push({
      code: "df['Prime'] = " + M.repr({ t: "list", items: primes.map(M.I) }),
      run: function (f) {
        return { frame: M.setColumn(f, M.S("Prime"), primes.map(M.I)), what: "Adds the column Prime. It is the first column, so it also creates " + primes.length + " row" + (primes.length === 1 ? "" : "s") + ", labelled 0 to " + (primes.length - 1) + "." };
      }
    });
    lines.push({
      code: "df['Square'] = df['Prime'] ** 2",
      run: function (f) {
        var sq = f.column(M.S("Prime")).values.map(function (x) { return M.I(x.v * x.v); });
        return { frame: M.setColumn(f, M.S("Square"), sq), what: "Squares every value of Prime at once and stores the result as the column Square." };
      }
    });
    if (cfg.expr) {
      lines.push({
        code: "df[" + M.repr(M.S(cfg.expr.name)) + "] = " + cfg.expr.tr.python,
        run: function (f) {
          var primesNow = f.column(M.S("Prime")).values.map(function (x) { return x.v; });
          var values = computedColumn(primesNow, cfg.expr.tr);
          var replaced = f.colPos(M.S(cfg.expr.name)) !== -1;
          return {
            frame: M.setColumn(f, M.S(cfg.expr.name), values),
            what: (replaced ? "Replaces the column " : "Adds the column ") + cfg.expr.name + ", computed from Prime" + (values[0] && values[0].t === "float" ? "; the result is float64." : "; the result stays int64.")
          };
        }
      });
    }
    if (cfg.list) {
      lines.push({
        code: "df[" + M.repr(M.S(cfg.list.name)) + "] = " + M.repr(cfg.list.value),
        run: function (f) {
          var replaced = f.colPos(M.S(cfg.list.name)) !== -1;
          return { frame: M.setColumn(f, M.S(cfg.list.name), cfg.list.value.items), what: (replaced ? "Replaces the column " : "Adds the column ") + cfg.list.name + " from a list with one value per row." };
        }
      });
    }
    lines.push({ code: "print(df)", print: true, run: function (f) { return { frame: f, out: M.toString(f), what: "Prints the DataFrame with its new columns." }; } });
    return lines;
  }

  // Execute every line once and keep a snapshot after each.
  function execute(lines) {
    var snaps = [{ frame: null, out: [], what: "Nothing has run yet." }];
    var frame = null;
    var out = [];
    var errorAt = -1;
    for (var i = 0; i < lines.length; i++) {
      try {
        var r = lines[i].run(frame);
        frame = r.frame;
        if (r.out !== undefined) out = out.concat([r.out]);
        snaps.push({ frame: frame, out: out, what: r.what });
      } catch (e) {
        if (!(e instanceof M.PyError)) throw e;
        var tb = e.type === "Simulator"
          ? "The simulator stopped here: " + e.message + "."
          : "Traceback (most recent call last):\n  File \"program.py\", line " + (i + 1) + ", in <module>\n    " + lines[i].code + "\n" + e.toString();
        snaps.push({ frame: frame, out: out.concat([tb]), what: "This line raised " + e.type + ", so the program stopped.", error: e });
        errorAt = i;
        break;
      }
    }
    return { snaps: snaps, errorAt: errorAt };
  }

  /* ---------- Rendering ---------- */
  function renderListing() {
    var ol = $("listing");
    ol.textContent = "";
    state.lines.forEach(function (line) {
      var li = document.createElement("li");
      li.textContent = line.code;
      ol.appendChild(li);
    });
  }

  function renderTable(frame, changed) {
    var wrap = $("frame-wrap");
    wrap.textContent = "";
    if (!frame) {
      var p0 = document.createElement("p");
      p0.className = "sim-empty";
      p0.textContent = state.loaded ? "df does not exist yet." : "No DataFrame yet. Run the program.";
      wrap.appendChild(p0);
      return;
    }
    if (!frame.ncols() || !frame.nrows()) {
      var p = document.createElement("p");
      p.className = "sim-empty";
      p.textContent = "Empty DataFrame: " + frame.nrows() + " rows, " + frame.ncols() + " columns.";
      wrap.appendChild(p);
      return;
    }
    var table = document.createElement("table");
    table.className = "xp-table";
    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    var corner = document.createElement("th");
    corner.scope = "col";
    var hidden = document.createElement("span");
    hidden.className = "visually-hidden";
    hidden.textContent = "Row label";
    corner.appendChild(hidden);
    hr.appendChild(corner);
    frame.columns.forEach(function (col) {
      var th = document.createElement("th");
      th.scope = "col";
      th.textContent = M.pyStr(col.label);
      if (changed && M.sameLabel(changed, col.label)) th.className = "col-head is-current";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    frame.index.forEach(function (label, r) {
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      th.textContent = M.pyStr(label);
      tr.appendChild(th);
      frame.columns.forEach(function (col, c) {
        var td = document.createElement("td");
        td.className = "cell" + (col.dtype === "str" || col.dtype === "object" ? " t-left" : "") +
          (changed && M.sameLabel(changed, col.label) ? " is-changed" : "");
        td.textContent = M.cellText(frame, r, c);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function shapeText(frame) {
    if (!frame) return "–";
    return frame.nrows() + " × " + frame.ncols();
  }

  function changedColumn(k) {
    // The column assigned by line k (1-based), if any.
    var line = state.lines[k - 1];
    if (!line) return null;
    var m = /^df\[(['"])(.*)\1\] =/.exec(line.code);
    return m ? M.S(m[2]) : null;
  }

  function render() {
    var k = state.step;
    var total = state.snaps.length - 1;
    var snap = state.snaps[k] || state.snaps[0];
    var items = $("listing").children;
    for (var i = 0; i < items.length; i++) {
      items[i].className = i < k - 1 ? "is-done" : i === k - 1 ? (snap.error ? "is-error" : "is-current") : "";
    }
    var frame = snap.frame;
    renderTable(frame, snap.error ? null : changedColumn(k));
    var con = $("console");
    con.textContent = snap.out.length ? snap.out.join("\n") : "Nothing printed yet.";
    con.classList.toggle("is-error", !!snap.error);
    $("ro-line").textContent = k === 0 ? "–" : k + " of " + state.lines.length;
    $("ro-shape").textContent = frame ? (frame.nrows() + " rows × " + frame.ncols() + " columns") : "–";
    $("ro-what").textContent = snap.what;
    var range = $("step-range");
    range.max = String(total);
    range.value = String(k);
    range.disabled = !state.loaded;
    V.syncRange(range);
    $("step-label").textContent = !state.loaded ? "Not started" : k === 0 ? "Before line 1" : snap.error ? "Stopped at line " + k : k === state.lines.length ? "Finished" : "After line " + k;
    $("step-prev").disabled = !state.loaded || k <= 0;
    $("step-next").disabled = !state.loaded || k >= total;
    $("next-line").disabled = !state.loaded || k >= total;
    $("run-all").disabled = !state.loaded || k >= total;
    $("download").disabled = !(frame && frame.ncols());
    $("stage-state").textContent = !state.loaded ? "Ready to run" : snap.error ? "Stopped with " + snap.error.type : k === state.lines.length ? "Program finished" : "Running, line " + Math.max(k, 1);
    if (snap.error) setStatus("Line " + k + " raised " + snap.error.type + ": " + snap.error.message.replace(/\.$/, "") + ". Change the setup and load the program again.", "error");
    else if (state.loaded && k === state.lines.length) setStatus("The program finished. df has " + (frame ? frame.nrows() + " rows and " + frame.ncols() + " columns" : "no data") + ".", "ok");
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  /* ---------- Setup ---------- */
  function readConfig() {
    var n = Number($("nprimes").value);
    if (!Number.isInteger(n) || n < 1 || n > 25) throw new Error("Enter a whole number of primes from 1 to 25.");
    var cfg = { n: n, expr: null, list: null };
    if ($("use-expr").checked) {
      var en = $("expr-name").value.trim();
      if (!NAME_RE.test(en)) throw new Error("The computed column needs a name of letters, digits and underscores that does not start with a digit, for example Cube.");
      cfg.expr = { name: en, tr: translate($("expr").value) };
    }
    if ($("use-list").checked) {
      var ln = $("list-name").value.trim();
      if (!NAME_RE.test(ln)) throw new Error("The list column needs a name of letters, digits and underscores that does not start with a digit, for example Rollno.");
      var v;
      try {
        v = M.parse($("list-values").value);
      } catch (e) {
        if (e instanceof M.PyError) throw new Error("The list is not valid Python: " + e.message);
        throw e;
      }
      if (v.t !== "list") throw new Error("Write the values as a Python list in square brackets, for example [1, 2, 3].");
      if (!v.items.every(M.isScalar)) throw new Error("Each value in the list must be a number, a quoted string, True, False or None.");
      cfg.list = { name: ln, value: v };
    }
    return cfg;
  }

  function load(silent) {
    var cfg;
    try {
      cfg = readConfig();
    } catch (e) {
      if (e instanceof M.PyError || e instanceof Error) {
        setStatus(e.message, "error");
        return false;
      }
      throw e;
    }
    state.lines = buildProgram(cfg);
    var ex = execute(state.lines);
    state.snaps = ex.snaps;
    state.errorAt = ex.errorAt;
    state.step = 0;
    state.loaded = true;
    renderListing();
    render();
    if (!silent) setStatus("Program loaded: " + state.lines.length + " lines. Press Next line to run line 1.", "ok");
    return true;
  }

  function go(k) {
    if (!state.loaded) return;
    state.step = Math.max(0, Math.min(state.snaps.length - 1, k));
    if (!state.snaps[state.step].error && state.step < state.lines.length) setStatus("Line " + state.step + " of " + state.lines.length + " run.");
    render();
  }

  function reset() {
    $("nprimes").value = "10";
    $("use-expr").checked = false;
    $("use-list").checked = false;
    $("expr-name").value = "Cube";
    $("expr").value = "x^3";
    $("list-name").value = "Rollno";
    $("list-values").value = "[1, 2, 3]";
    toggleFields();
    load(true);
    setStatus("Program loaded with the first 10 primes. Press Next line to run it one line at a time.");
  }

  function toggleFields() {
    var e = $("use-expr").checked;
    var l = $("use-list").checked;
    $("expr-fields").hidden = !e;
    $("expr-hint").hidden = !e;
    $("list-fields").hidden = !l;
    $("list-hint").hidden = !l;
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", function (e) {
    e.preventDefault();
    load(false);
  });
  $("use-expr").addEventListener("change", toggleFields);
  $("use-list").addEventListener("change", toggleFields);
  $("next-line").addEventListener("click", function () { go(state.step + 1); });
  $("run-all").addEventListener("click", function () { go(state.snaps.length - 1); });
  $("step-prev").addEventListener("click", function () { go(state.step - 1); });
  $("step-next").addEventListener("click", function () { go(state.step + 1); });
  $("step-range").addEventListener("input", function (e) { go(Number(e.target.value)); });
  $("reset").addEventListener("click", reset);
  $("download").addEventListener("click", function () {
    var snap = state.snaps[state.step];
    if (snap && snap.frame) V.downloadCSV("dataframe.csv", M.toCSVRows(snap.frame));
  });

  reset();
})();
