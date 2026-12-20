/*
 * DataFrame, set I: the DataFrame builder.
 *
 * The student picks one of six constructors, edits the input in Python
 * syntax and creates the DataFrame. MiniDF (js/minidf.js) parses the input
 * safely and applies pandas' rules: dtype inference, NaN for missing
 * values, NumPy's single type per array, zip() stopping at the shortest list,
 * Series aligned on their index, and the same ValueError messages for shapes
 * that do not fit.
 *
 * The stepper replays the construction one element at a time: the element is
 * highlighted in the input and its target cell [row, column] in the table.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var M = window.MiniDF;
  var $ = function (id) { return document.getElementById(id); };
  var MAX_ROWS = 30;
  var MAX_COLS = 12;

  var METHODS = {
    list: {
      name: "List or list of lists",
      label: "List, or a list of lists (one per row)",
      hint: "A list such as [10, 20, 30] gives one column; a list of lists gives one row per inner list.",
      index: true,
      example: { data: "[[1, 2, 3], [4, 5, 6], [7, 8, 9]]", index: "[0, 1, 2]", columns: "['One', 'Two', 'Three']" }
    },
    dict: {
      name: "Dictionary of lists",
      label: "Dictionary of lists (one per column)",
      hint: "Each key is a column label and its list is the column. All the lists must have the same length.",
      index: true,
      example: { data: "{'Name': ['Sakshi', 'Palak', 'Vivek', 'Pankaj'],\n 'Marks': [20, 21, 19, 18]}", index: "", columns: "" }
    },
    ndarray: {
      name: "NumPy array",
      label: "Array, written as a list of rows for np.array()",
      hint: "Every row must have the same length. One string anywhere makes NumPy store every element as a string.",
      index: true,
      example: { data: "[['Sakshi', 'Palak', 'Vivek', 'Pankaj'],\n [29, 25, 33, 24],\n ['2nd', '2nd', '2nd', '1st']]", index: "", columns: "['Student1', 'Student2', 'Student3', 'Student4']" }
    },
    records: {
      name: "List of dictionaries",
      label: "List of dictionaries (one per row)",
      hint: "Keys become the column labels. Leave a key out of one dictionary to see NaN.",
      index: true,
      example: { data: "[{'Name': 'Sakshi', 'Marks': 29, 'Rank': '2nd'},\n {'Name': 'Palak', 'Marks': 27, 'Rank': '3rd'},\n {'Name': 'Vivek', 'Marks': 26},\n {'Name': 'Pankaj', 'Marks': 29, 'Rank': '2nd'}]", index: "", columns: "" }
    },
    zip: {
      name: "zip()",
      label: "Lists to zip, written as a list of lists",
      hint: "zip() pairs the lists element by element and stops at the shortest list.",
      index: false,
      example: { data: "[['Sakshi', 'Palak', 'Vivek', 'Pankaj'],\n [29, 25, 33, 24]]", index: "", columns: "['Name', 'Marks']" }
    },
    series: {
      name: "Dictionary of Series",
      label: "Dictionary of lists; each list becomes a pd.Series",
      hint: "Series are matched on their index, so a shorter list leaves NaN at the end of its column.",
      index: false,
      example: { data: "{'Name': ['Sakshi', 'Palak', 'Vivek', 'Pankaj'],\n 'Marks': [29, 25, 33],\n 'Year': ['2nd', '3rd', '2nd', '2nd']}", index: "", columns: "" }
    }
  };

  var state = {
    method: "list",
    frame: null,
    events: [],
    step: 0,
    leaves: {},
    cells: [],
    colHeads: [],
    rowHeads: []
  };

  /* ---------- Model: build the frame and the construction events ---------- */
  function optionalList(text, what) {
    var t = text.trim();
    if (!t) return null;
    var v = M.parse(t);
    if (!M.isSeq(v)) throw new M.PyError("TypeError", what + " must be a list, for example ['a', 'b'].");
    return v;
  }

  function labelText(frame, c) { return M.repr(frame.columns[c].label); }

  function build(method, data, indexV, columnsV) {
    var res;
    var events = [];
    var notes = [];
    switch (method) {
      case "list":
        res = M.fromList(data, indexV, columnsV);
        if (data.items.length && data.items.every(function (x) { return x.t === "dict"; })) {
          notes.push("A list of dictionaries is treated as Method 4: one row per dictionary.");
          events = recordEvents(data, res.frame);
        } else {
          data.items.forEach(function (row, r) {
            if (M.isSeq(row)) {
              row.items.forEach(function (x, c) {
                events.push({ path: r + "." + c, r: r, c: c, text: "Element " + M.repr(x) + " of inner list " + r + " (position " + c + ") goes to row " + M.pyStr(res.frame.index[r]) + ", column " + labelText(res.frame, c) + "." });
              });
            } else {
              events.push({ path: String(r), r: r, c: 0, text: "Element " + M.repr(row) + " (position " + r + ") goes to row " + M.pyStr(res.frame.index[r]) + ", column " + labelText(res.frame, 0) + "." });
            }
          });
        }
        break;
      case "dict":
        res = M.fromDict(data, indexV, columnsV);
        res.frame.columns.forEach(function (col, c) {
          var k = M.labelIndex(data.keys, col.label);
          if (k === -1) return;
          var v = data.vals[k];
          if (M.isSeq(v)) {
            v.items.forEach(function (x, r) {
              events.push({ path: "v" + k + "." + r, r: r, c: c, text: "Element " + r + " of the list for key " + M.repr(data.keys[k]) + ", " + M.repr(x) + ", goes to row " + M.pyStr(res.frame.index[r]) + " of column " + M.repr(col.label) + "." });
            });
          } else {
            res.frame.index.forEach(function (lab, r) {
              events.push({ path: "v" + k, r: r, c: c, text: "The single value " + M.repr(v) + " for key " + M.repr(data.keys[k]) + " is repeated in row " + M.pyStr(lab) + "." });
            });
          }
        });
        if (columnsV) notes.push("columns= selects and orders the keys; a label that is not a key gives a column of NaN.");
        break;
      case "ndarray":
        res = M.fromArray(data, indexV, columnsV);
        if (res.array.oneD) {
          data.items.forEach(function (x, r) {
            events.push({ path: String(r), r: r, c: 0, text: "Element " + M.repr(x) + " of the 1-D array goes to row " + M.pyStr(res.frame.index[r]) + ", column " + labelText(res.frame, 0) + "." });
          });
        } else {
          data.items.forEach(function (row, r) {
            row.items.forEach(function (x, c) {
              var stored = res.array.rows[r][c];
              var conv = stored.t !== x.t ? ", stored as " + M.repr(stored) + "," : "";
              events.push({ path: r + "." + c, r: r, c: c, text: "Element " + M.repr(x) + " of row " + r + conv + " goes to [" + r + ", " + c + "]: row " + M.pyStr(res.frame.index[r]) + ", column " + labelText(res.frame, c) + "." });
            });
          });
        }
        if (res.array.dtype === "str") notes.push("The array mixes text and numbers, so NumPy stored every element as a string.");
        if (res.array.dtype === "object") notes.push("The array contains None, so NumPy made it an array of Python objects.");
        break;
      case "records":
        res = M.fromRecords(data, columnsV, indexV);
        events = recordEvents(data, res.frame);
        break;
      case "zip":
        res = M.fromZip(data, columnsV);
        res.zipped.forEach(function (tuple, r) {
          tuple.items.forEach(function (x, c) {
            events.push({ path: c + "." + r, r: r, c: c, text: "zip() takes element " + r + " of list " + (c + 1) + ", " + M.repr(x) + ", into pair " + r + "; it goes to row " + r + ", column " + labelText(res.frame, c) + "." });
          });
        });
        if (res.truncated) notes.push("The lists have different lengths, so zip() stopped after " + res.zipped.length + " pairs and dropped the rest.");
        break;
      case "series":
        res = M.fromSeriesDict(data, columnsV);
        res.frame.columns.forEach(function (col, c) {
          var k = M.labelIndex(data.keys, col.label);
          if (k === -1) return;
          data.vals[k].items.forEach(function (x, r) {
            events.push({ path: "v" + k + "." + r, r: r, c: c, text: "Series " + M.repr(data.keys[k]) + " has " + M.repr(x) + " at index " + r + "; it goes to row " + r + " of column " + M.repr(col.label) + "." });
          });
        });
        if (data.vals.some(function (v) { return v.items.length !== res.frame.nrows(); })) {
          notes.push("The Series have different lengths; pandas aligns them on the index and fills the gaps with NaN.");
        }
        break;
    }
    if (res.warning) notes.push(res.warning);
    return { frame: res.frame, events: events, notes: notes };
  }

  function recordEvents(data, frame) {
    var events = [];
    data.items.forEach(function (d, r) {
      d.keys.forEach(function (k, j) {
        var c = frame.colPos(k);
        if (c === -1) return;
        events.push({ path: r + ".v" + j, r: r, c: c, text: "Dictionary " + r + ", key " + M.repr(k) + ": " + M.repr(d.vals[j]) + " goes to row " + M.pyStr(frame.index[r]) + ", column " + M.repr(k) + "." });
      });
    });
    return events;
  }

  /* ---------- Python program text ---------- */
  function programText(method, data, indexV, columnsV) {
    var needsNp = method === "ndarray" || M.usesNan(data);
    var lines = ["import pandas as pd"];
    if (needsNp) lines.push("import numpy as np");
    lines.push("");
    var args = function (first) {
      var a = [first];
      if (indexV && METHODS[method].index) a.push("index=" + M.repr(indexV));
      if (columnsV) a.push("columns=" + M.repr(columnsV));
      return a.join(", ");
    };
    switch (method) {
      case "list":
        lines.push("data = " + M.repr(data));
        lines.push("df = pd.DataFrame(" + args("data") + ")");
        break;
      case "dict":
        lines.push("data = " + M.repr(data));
        lines.push("df = pd.DataFrame(" + args("data") + ")");
        break;
      case "ndarray":
        lines.push("narray = np.array(" + M.repr(data) + ")");
        lines.push("df = pd.DataFrame(" + args("narray") + ")");
        break;
      case "records":
        lines.push("list_of_dictionaries = " + M.repr(data));
        lines.push("df = pd.DataFrame(" + args("list_of_dictionaries") + ")");
        break;
      case "zip":
        var names = data.items.map(function (l, i) {
          lines.push("list" + (i + 1) + " = " + M.repr(l));
          return "list" + (i + 1);
        });
        lines.push("df = pd.DataFrame(" + args("list(zip(" + names.join(", ") + "))") + ")");
        break;
      case "series":
        var pairs = data.keys.map(function (k, i) {
          lines.push("s" + (i + 1) + " = pd.Series(" + M.repr(data.vals[i]) + ")");
          return M.repr(k) + ": s" + (i + 1);
        });
        lines.push("data = {" + pairs.join(", ") + "}");
        lines.push("df = pd.DataFrame(" + args("data") + ")");
        break;
    }
    lines.push("print(df)");
    lines.push("print(df.dtypes)");
    return lines.join("\n");
  }

  /* ---------- Rendering ---------- */
  function text(node, s) { node.appendChild(document.createTextNode(s)); }

  // Render a parsed literal as text, wrapping each scalar leaf in a span
  // keyed by its path (e.g. "1.2" = items[1].items[2], "v0.3" = dict value 0, item 3).
  function renderLiteral(value, host) {
    var leaves = {};
    function walk(x, path, parent, depth) {
      if (M.isSeq(x)) {
        var open = x.t === "list" ? "[" : "(";
        var close = x.t === "list" ? "]" : ")";
        var block = depth === 0 && x.items.some(function (y) { return M.isSeq(y) || y.t === "dict"; });
        text(parent, open);
        x.items.forEach(function (y, i) {
          if (i) text(parent, block ? ",\n " : ", ");
          walk(y, path === "" ? String(i) : path + "." + i, parent, depth + 1);
        });
        if (x.t === "tuple" && x.items.length === 1) text(parent, ",");
        text(parent, close);
        return;
      }
      if (x.t === "dict") {
        var blockD = depth === 0 && x.vals.some(function (y) { return M.isSeq(y); });
        text(parent, "{");
        x.keys.forEach(function (k, i) {
          if (i) text(parent, blockD ? ",\n " : ", ");
          text(parent, M.repr(k) + ": ");
          walk(x.vals[i], (path === "" ? "" : path + ".") + "v" + i, parent, depth + 1);
        });
        text(parent, "}");
        return;
      }
      var span = document.createElement("span");
      span.className = "lit";
      span.textContent = M.repr(x);
      parent.appendChild(span);
      leaves[path] = span;
    }
    host.textContent = "";
    walk(value, "", host, 0);
    return leaves;
  }

  function renderTable(frame) {
    var wrap = $("frame-wrap");
    wrap.textContent = "";
    state.cells = [];
    state.colHeads = [];
    state.rowHeads = [];
    if (!frame.ncols() || !frame.nrows()) {
      var p = document.createElement("p");
      p.className = "sim-empty";
      p.textContent = "The DataFrame is empty: " + frame.nrows() + " rows and " + frame.ncols() + " columns.";
      wrap.appendChild(p);
      return;
    }
    var table = document.createElement("table");
    table.className = "xp-table";
    var cap = document.createElement("caption");
    cap.className = "visually-hidden";
    cap.textContent = "The DataFrame, with row labels in the first column";
    table.appendChild(cap);
    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    var corner = document.createElement("th");
    corner.scope = "col";
    corner.innerHTML = '<span class="visually-hidden">Row label</span>';
    hr.appendChild(corner);
    frame.columns.forEach(function (col) {
      var th = document.createElement("th");
      th.scope = "col";
      th.className = "col-head" + (col.dtype === "str" || col.dtype === "object" ? " t-left" : "");
      th.textContent = M.pyStr(col.label);
      hr.appendChild(th);
      state.colHeads.push(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    frame.index.forEach(function (label, r) {
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      th.className = "row-head";
      th.textContent = M.pyStr(label);
      tr.appendChild(th);
      state.rowHeads.push(th);
      var row = [];
      frame.columns.forEach(function (col, c) {
        var td = document.createElement("td");
        var left = col.dtype === "str" || col.dtype === "object";
        td.className = "cell" + (left ? " t-left" : "") + (M.isMissing(col.values[r]) ? " is-missing" : "");
        td.textContent = M.cellText(frame, r, c);
        tr.appendChild(td);
        row.push(td);
      });
      tbody.appendChild(tr);
      state.cells.push(row);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function shapeText(frame) {
    var r = frame.nrows();
    var c = frame.ncols();
    return r + " row" + (r === 1 ? "" : "s") + " × " + c + " column" + (c === 1 ? "" : "s");
  }

  function renderStep() {
    var n = state.events.length;
    var k = state.step;
    var done = {};
    Object.keys(state.leaves).forEach(function (p) { state.leaves[p].classList.remove("is-current", "is-done"); });
    state.colHeads.forEach(function (h) { h.classList.remove("is-current"); });
    state.rowHeads.forEach(function (h) { h.classList.remove("is-current"); });
    state.cells.forEach(function (row) {
      row.forEach(function (td) { td.classList.remove("is-current"); td.classList.add("is-pending"); });
    });
    for (var i = 0; i < Math.min(k, n); i++) {
      var e = state.events[i];
      var leaf = state.leaves[e.path];
      if (leaf) leaf.classList.add(i === k - 1 ? "is-current" : "is-done");
      if (state.cells[e.r] && state.cells[e.r][e.c]) state.cells[e.r][e.c].classList.remove("is-pending");
      done[e.r + "," + e.c] = true;
    }
    if (k >= n) {
      state.cells.forEach(function (row) { row.forEach(function (td) { td.classList.remove("is-pending"); }); });
    }
    var msg;
    if (!state.frame) msg = "–";
    else if (k === 0) msg = n ? "Start: the table has its labels but no values yet." : "There are no elements to place.";
    else {
      var cur = state.events[k - 1];
      msg = cur.text;
      if (state.cells[cur.r] && state.cells[cur.r][cur.c]) state.cells[cur.r][cur.c].classList.add("is-current");
      if (state.colHeads[cur.c]) state.colHeads[cur.c].classList.add("is-current");
      if (state.rowHeads[cur.r]) state.rowHeads[cur.r].classList.add("is-current");
      if (k === n) {
        var gaps = 0;
        state.cells.forEach(function (row, r) { row.forEach(function (td, c) { if (!done[r + "," + c]) gaps++; }); });
        if (gaps) msg += " The remaining " + gaps + (gaps === 1 ? " cell has no value and shows NaN." : " cells have no value and show NaN.");
      }
    }
    $("ro-step").textContent = msg;
    $("step-label").textContent = !state.frame ? "Start" : k === 0 ? "Start" : "Step " + k + " of " + n;
    var range = $("step-range");
    range.max = String(n);
    range.value = String(k);
    range.disabled = !state.frame || !n;
    V.syncRange(range);
    $("step-prev").disabled = !state.frame || k <= 0;
    $("step-next").disabled = !state.frame || k >= n;
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function setProgram(src) {
    var code = $("program");
    code.textContent = src;
    if (window.Prism && window.Prism.highlightElement) window.Prism.highlightElement(code);
  }

  function showError(err, src) {
    state.frame = null;
    state.events = [];
    state.step = 0;
    state.cells = [];
    state.colHeads = [];
    state.rowHeads = [];
    var out = $("out-df");
    out.textContent = err.toString();
    out.classList.add("is-error");
    $("out-dtypes").textContent = "Not reached: the program stopped with the error above.";
    $("out-note").hidden = true;
    $("download").disabled = true;
    $("ro-shape").textContent = "–";
    $("stage-state").textContent = "Error";
    var wrap = $("frame-wrap");
    wrap.textContent = "";
    var p = document.createElement("p");
    p.className = "sim-empty";
    p.textContent = "No DataFrame: " + err.type + ".";
    wrap.appendChild(p);
    if (src) setProgram(src);
    renderStep();
  }

  /* ---------- Actions ---------- */
  function create() {
    var method = $("method").value;
    var meta = METHODS[method];
    state.method = method;
    $("ro-method").textContent = meta.name;
    var data;
    var indexV;
    var columnsV;
    try {
      data = M.parse($("data").value);
    } catch (e) {
      if (!(e instanceof M.PyError)) throw e;
      state.leaves = {};
      $("source").textContent = "";
      showError(e, null);
      setStatus("The data is not valid Python: " + e.message + " Fix it and create the DataFrame again.", "error");
      return;
    }
    try {
      indexV = meta.index ? optionalList($("index").value, "index") : null;
      columnsV = optionalList($("columns").value, "columns");
    } catch (e2) {
      if (!(e2 instanceof M.PyError)) throw e2;
      state.leaves = renderLiteral(data, $("source"));
      showError(e2, null);
      setStatus("Check the labels: " + e2.message, "error");
      return;
    }
    state.leaves = renderLiteral(data, $("source"));
    var src = programText(method, data, indexV, columnsV);
    var built;
    try {
      built = build(method, data, indexV, columnsV);
    } catch (e3) {
      if (!(e3 instanceof M.PyError)) throw e3;
      showError(e3, src);
      setStatus("pandas would stop with " + e3.type + ": " + e3.message.replace(/\.$/, "") + ". Change the input so the shapes fit.", "error");
      return;
    }
    var frame = built.frame;
    if (frame.nrows() > MAX_ROWS || frame.ncols() > MAX_COLS) {
      showError(new M.PyError("Limit", "the simulator shows up to " + MAX_ROWS + " rows and " + MAX_COLS + " columns"), src);
      setStatus("This DataFrame has " + shapeText(frame) + ". Use at most " + MAX_ROWS + " rows and " + MAX_COLS + " columns here.", "warn");
      return;
    }
    state.frame = frame;
    state.events = built.events;
    state.step = VLab.prefersReducedMotion() ? built.events.length : 0;
    setProgram(src);
    var printed = M.toString(frame);
    var out = $("out-df");
    out.classList.remove("is-error");
    out.textContent = printed;
    $("out-dtypes").textContent = M.dtypesText(frame);
    var note = $("out-note");
    if (M.widest(printed) > 80) {
      note.hidden = false;
      note.textContent = "This frame is wider than 80 characters. pandas would abbreviate it with … and add a line giving its size; it is shown in full here.";
    } else note.hidden = true;
    $("download").disabled = !frame.ncols();
    $("ro-shape").textContent = shapeText(frame);
    $("stage-state").textContent = shapeText(frame);
    renderTable(frame);
    renderStep();
    var tail = built.notes.length ? " " + built.notes.join(" ") : "";
    setStatus("Created a DataFrame with " + shapeText(frame) + "." + (built.events.length ? " Step through it to see where each element goes." : "") + tail, built.notes.length ? "warn" : "ok");
  }

  function loadExample(method) {
    var ex = METHODS[method].example;
    var meta = METHODS[method];
    $("data").value = ex.data;
    $("index").value = ex.index;
    $("columns").value = ex.columns;
    $("data-label").textContent = meta.label;
    $("data-hint").textContent = meta.hint;
    $("index-field").hidden = !meta.index;
  }

  function reset() {
    $("method").value = "list";
    loadExample("list");
    state.frame = null;
    state.events = [];
    state.step = 0;
    state.leaves = {};
    state.cells = [];
    $("source").textContent = "";
    $("frame-wrap").innerHTML = '<p class="sim-empty">Create a DataFrame to see it here.</p>';
    setProgram("# Create a DataFrame to see the program.");
    $("out-df").textContent = "Nothing printed yet.";
    $("out-df").classList.remove("is-error");
    $("out-dtypes").textContent = "Nothing printed yet.";
    $("out-note").hidden = true;
    $("download").disabled = true;
    $("ro-method").textContent = "–";
    $("ro-shape").textContent = "–";
    $("stage-state").textContent = "Not created yet";
    setStatus("The example is the practice frame pd.DataFrame([[1, 2, 3], [4, 5, 6], [7, 8, 9]], [0, 1, 2], ['One', 'Two', 'Three']). Create it, then step through.");
    renderStep();
  }

  function go(k) {
    if (!state.frame) return;
    state.step = Math.max(0, Math.min(state.events.length, k));
    renderStep();
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", function (e) {
    e.preventDefault();
    create();
  });
  $("method").addEventListener("change", function () {
    loadExample($("method").value);
    setStatus("Loaded the example for " + METHODS[$("method").value].name.toLowerCase() + ". Edit it or create the DataFrame.");
  });
  $("reset").addEventListener("click", reset);
  $("step-prev").addEventListener("click", function () { go(state.step - 1); });
  $("step-next").addEventListener("click", function () { go(state.step + 1); });
  $("step-range").addEventListener("input", function (e) { go(Number(e.target.value)); });
  $("download").addEventListener("click", function () {
    if (state.frame) V.downloadCSV("dataframe.csv", M.toCSVRows(state.frame));
  });

  reset();
})();
