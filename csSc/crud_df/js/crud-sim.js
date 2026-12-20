/*
 * DataFrame, set III: the DataFrame editor.
 *
 * Every operation is a pure step: (frame, inputs) -> { frame, lines, changed,
 * note }. MiniDF (../dataframe/js/minidf.js) applies pandas 3 rules:
 *
 *   df.loc[label] = [...]   adds a row, or overwrites the row if the label exists;
 *                           a new row of another type upcasts the column
 *                           (int64 -> float64, or object) with a warning.
 *   pd.concat([df, df2], ignore_index=True)
 *                           stacks rows; missing columns become NaN.
 *   df[name] = [...]        adds a column; the list needs one value per row.
 *   df.at[row, col] = v     sets one value; an unsuitable value raises
 *                           TypeError (pandas 2 upcast with a warning instead).
 *   df.drop(...)            deletes rows or columns; unknown labels raise KeyError.
 *
 * The history keeps every state, so Undo just steps back.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var M = window.MiniDF;
  var $ = function (id) { return document.getElementById(id); };
  var MAX_ROWS = 40;
  var MAX_COLS = 12;

  var START_NAMES = ["Siya", "Nilesh", "Amit", "Rishabh", "Shahnawaz"];
  var START_MARKS = [20, 10, 15, 5, 10];
  var CONCAT_DEFAULT = "{'Name': ['Amit', 'Divyam', 'Taneesha', 'Sahiba', 'Piyush'],\n 'Marks': [18, 15, 17, 19, 12]}";

  var history = [];

  /* ---------- Model ---------- */
  function startState(named) {
    var names = { t: "list", items: START_NAMES.map(M.S) };
    var marks = { t: "list", items: START_MARKS.map(M.I) };
    var data = { t: "dict", keys: [M.S("Name"), M.S("Marks")], vals: [names, marks] };
    var indexV = named ? { t: "list", items: ["Row1", "Row2", "Row3", "Row4", "Row5"].map(M.S) } : null;
    var frame = M.fromDict(data, indexV, null).frame;
    var lines = [
      "import pandas as pd",
      "",
      "data = {'Name': " + M.repr(names) + ",",
      "        'Marks': " + M.repr(marks) + "}",
      "df = pd.DataFrame(data" + (indexV ? ", index=" + M.repr(indexV) : "") + ")",
      "print(df)"
    ];
    return { frame: frame, lines: lines, added: lines.length, out: M.toString(frame), changed: null, what: "Created df from the dictionary data." };
  }

  // A value typed by the student: a Python literal, or bare text taken as a string.
  function readValue(text, what) {
    var t = String(text).trim();
    if (!t) throw new Error("Enter " + what + ".");
    var v;
    try {
      v = M.parse(t);
    } catch (e) {
      if (!(e instanceof M.PyError)) throw e;
      if (/^['"]/.test(t)) throw new Error("Check the quotes in " + what + ": " + e.message);
      return M.S(t);
    }
    if (!M.isScalar(v)) throw new Error("Enter a single value for " + what.replace(/^an? /, "") + ", not a list or dictionary.");
    return v;
  }

  function readLabel(text) {
    var v = readValue(text, "a row label");
    if (v.t === "float" || v.t === "none" || v.t === "bool") throw new Error("Use a whole number or text as the row label.");
    return v;
  }

  function labelList(labels) {
    return labels.length === 1 ? M.repr(labels[0]) : M.repr({ t: "list", items: labels });
  }

  function opLoc(frame, input) {
    var label = input.useLen ? M.I(frame.nrows()) : input.label;
    var target = input.useLen ? "len(df.index)" : M.repr(label);
    var r = M.locSet(frame, label, input.values);
    var notes = [];
    var tone = "ok";
    if (r.info.overwrote) {
      tone = "warn";
      notes.push((input.useLen ? "len(df.index) is " + frame.nrows() + ", but a row labelled " + M.pyStr(label) + " already exists" : "A row labelled " + M.pyStr(label) + " already exists") + ", so loc overwrote it instead of adding a row.");
    }
    r.info.upcast.forEach(function (u) {
      tone = "warn";
      notes.push("Column " + M.pyStr(u.label) + " changed from " + u.from + " to " + u.to + " to hold the new value; pandas 3 warns that this will become an error.");
    });
    return {
      frame: r.frame,
      lines: ["df.loc[" + target + "] = " + M.repr({ t: "list", items: input.values })],
      changed: { rows: [label], warn: r.info.overwrote },
      what: (r.info.overwrote ? "Overwrote row " : "Added row ") + M.pyStr(label) + " with loc.",
      note: notes.join(" "),
      tone: tone
    };
  }

  function opConcat(frame, input) {
    var d = input.data;
    if (d.t !== "dict") throw new Error("Write df2 as a dictionary of lists, for example {'Name': ['Amit'], 'Marks': [18]}.");
    var df2 = M.fromDict(d, null, null).frame;
    var out = M.concat(frame, df2);
    var newRows = out.index.slice(frame.nrows());
    var notes = [];
    out.columns.forEach(function (col) {
      var before = frame.column(col.label);
      if (!before) { if (frame.nrows()) notes.push("Column " + M.pyStr(col.label) + " is new, so the earlier rows have NaN in it."); }
      else if (before.dtype !== col.dtype && frame.nrows()) notes.push("Column " + M.pyStr(col.label) + " is now " + col.dtype + " (it was " + before.dtype + ").");
    });
    return {
      frame: out,
      lines: ["df2 = pd.DataFrame(" + M.repr(d) + ")", "df = pd.concat([df, df2], ignore_index=True)"],
      changed: { rows: newRows },
      what: "Added " + df2.nrows() + " row" + (df2.nrows() === 1 ? "" : "s") + " with pd.concat().",
      note: notes.join(" "),
      tone: notes.length ? "warn" : "ok"
    };
  }

  function opAddCol(frame, input) {
    var name = M.S(input.name);
    var replaced = frame.colPos(name) !== -1;
    var out = M.setColumn(frame, name, input.values.items);
    return {
      frame: out,
      lines: ["df[" + M.repr(name) + "] = " + M.repr(input.values)],
      changed: { cols: [name] },
      what: (replaced ? "Replaced column " : "Added column ") + input.name + ".",
      note: replaced ? "A column called " + input.name + " already existed, so it was replaced." : "",
      tone: replaced ? "warn" : "ok"
    };
  }

  function opAt(frame, input) {
    var out = M.atSet(frame, input.row, input.col, input.value);
    return {
      frame: out,
      lines: ["df.at[" + M.repr(input.row) + ", " + M.repr(input.col) + "] = " + M.repr(input.value)],
      changed: { cells: [[input.row, input.col]] },
      what: "Set df.at[" + M.repr(input.row) + ", " + M.repr(input.col) + "] to " + M.repr(input.value) + ".",
      note: "",
      tone: "ok"
    };
  }

  function opDropRows(frame, input) {
    if (!input.labels.length) throw new Error("Tick at least one row to delete.");
    var out = M.dropRows(frame, input.labels);
    var arg = input.form === "index" ? "index=" + labelList(input.labels) : "labels=" + labelList(input.labels) + ", axis=0";
    var nextLen = out.nrows();
    var clash = M.labelIndex(out.index, M.I(nextLen)) !== -1;
    return {
      frame: out,
      lines: ["df = df.drop(" + arg + ")"],
      changed: null,
      what: "Deleted row" + (input.labels.length === 1 ? " " : "s ") + input.labels.map(M.pyStr).join(", ") + ".",
      note: clash ? "The other rows keep their labels. len(df.index) is now " + nextLen + ", and row " + nextLen + " still exists: adding a row with loc[len(df.index)] would overwrite it." : "The other rows keep their labels.",
      tone: clash ? "warn" : "ok"
    };
  }

  function opDropCols(frame, input) {
    if (!input.labels.length) throw new Error("Tick at least one column to delete.");
    var out = M.dropColumns(frame, input.labels);
    return {
      frame: out,
      lines: ["df = df.drop(columns=" + labelList(input.labels) + ")"],
      changed: null,
      what: "Deleted column" + (input.labels.length === 1 ? " " : "s ") + input.labels.map(M.pyStr).join(", ") + ".",
      note: out.ncols() ? "" : "df has no columns left; add one, or reset.",
      tone: out.ncols() ? "ok" : "warn"
    };
  }

  var OPS = { loc: opLoc, concat: opConcat, addcol: opAddCol, at: opAt, droprow: opDropRows, dropcol: opDropCols };

  /* ---------- Reading the form ---------- */
  function current() { return history[history.length - 1]; }

  function parseOrExplain(text, what) {
    try {
      return M.parse(text);
    } catch (e) {
      if (e instanceof M.PyError) throw new Error(what + " is not valid Python: " + e.message);
      throw e;
    }
  }

  function readInput(op, frame) {
    switch (op) {
      case "loc":
        if (!frame.ncols()) throw new Error("df has no columns, so a row has nothing to fill. Add a column first.");
        return {
          useLen: $("loc-target").value === "len",
          label: $("loc-target").value === "len" ? null : readLabel($("loc-custom").value),
          values: frame.columns.map(function (col, i) {
            return readValue($("loc-v-" + i).value, "a value for " + M.pyStr(col.label));
          })
        };
      case "concat":
        return { data: parseOrExplain($("concat-data").value, "df2") };
      case "addcol":
        var name = $("col-name").value.trim();
        if (!name) throw new Error("Enter a name for the new column.");
        var v = parseOrExplain($("col-values").value, "The list of values");
        if (v.t !== "list" || !v.items.every(M.isScalar)) throw new Error("Write the values as a Python list of single values, for example ['A', 'B', 'C'].");
        if (!frame.ncols() && !frame.nrows() && !v.items.length) throw new Error("Give at least one value.");
        return { name: name, values: v };
      case "at":
        if (!frame.nrows() || !frame.ncols()) throw new Error("df has no cells to update.");
        return {
          row: frame.index[Number($("at-row").value)],
          col: frame.columns[Number($("at-col").value)].label,
          value: readValue($("at-value").value, "the new value")
        };
      case "droprow":
        return {
          labels: checked("drop-rows").map(function (i) { return frame.index[i]; }),
          form: document.querySelector('input[name="drop-form"]:checked').value
        };
      case "dropcol":
        return { labels: checked("drop-cols").map(function (i) { return frame.columns[i].label; }) };
    }
    return {};
  }

  function checked(containerId) {
    var boxes = $(containerId).querySelectorAll("input[type=checkbox]");
    var out = [];
    for (var i = 0; i < boxes.length; i++) if (boxes[i].checked) out.push(Number(boxes[i].value));
    return out;
  }

  /* ---------- Rendering ---------- */
  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function renderListing() {
    var ol = $("listing");
    ol.textContent = "";
    var lines = [];
    history.forEach(function (h) { lines = lines.concat(h.lines); });
    var lastCount = current().added;
    lines.forEach(function (line, i) {
      var li = document.createElement("li");
      li.textContent = line;
      li.className = i >= lines.length - lastCount ? "is-current" : "is-done";
      ol.appendChild(li);
    });
    var wrap = ol.parentNode;
    wrap.scrollTop = wrap.scrollHeight;
  }

  function hasLabel(list, label) {
    return !!(list && list.some(function (l) { return M.sameLabel(l, label); }));
  }

  function renderTable(frame, changed) {
    var wrap = $("frame-wrap");
    wrap.textContent = "";
    if (!frame.ncols() || !frame.nrows()) {
      var p = document.createElement("p");
      p.className = "sim-empty";
      p.textContent = "df is empty: " + frame.nrows() + " rows and " + frame.ncols() + " columns.";
      wrap.appendChild(p);
      return;
    }
    var ch = changed || {};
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
      th.className = "col-head" + (hasLabel(ch.cols, col.label) ? " is-changed" : "");
      th.textContent = M.pyStr(col.label);
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    frame.index.forEach(function (label, r) {
      var rowChanged = hasLabel(ch.rows, label);
      var mark = ch.warn ? " is-warn" : " is-changed";
      var tr = document.createElement("tr");
      var th = document.createElement("th");
      th.scope = "row";
      th.className = "row-head" + (rowChanged ? mark : "");
      th.textContent = M.pyStr(label);
      tr.appendChild(th);
      frame.columns.forEach(function (col, c) {
        var td = document.createElement("td");
        var hit = rowChanged || hasLabel(ch.cols, col.label) ||
          !!(ch.cells && ch.cells.some(function (rc) { return M.sameLabel(rc[0], label) && M.sameLabel(rc[1], col.label); }));
        td.className = "cell" + (col.dtype === "str" || col.dtype === "object" ? " t-left" : "") +
          (M.isMissing(col.values[r]) ? " is-missing" : "") + (hit ? mark : "");
        td.textContent = M.cellText(frame, r, c);
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
  }

  function option(select, value, text) {
    var o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    select.appendChild(o);
  }

  function checkbox(container, value, text) {
    var label = document.createElement("label");
    label.className = "check";
    var input = document.createElement("input");
    input.type = "checkbox";
    input.value = value;
    var span = document.createElement("span");
    span.textContent = text;
    label.appendChild(input);
    label.appendChild(span);
    container.appendChild(label);
  }

  function emptyNote(text) {
    var p = document.createElement("p");
    p.className = "field__hint";
    p.textContent = text;
    return p;
  }

  function defaultValue(col) {
    if (col.dtype === "int64" || col.dtype === "float64") return "18";
    if (M.sameLabel(col.label, M.S("Name"))) return "'Amit'";
    return "'x'";
  }

  // Rebuild the controls that list labels, so they only offer what exists.
  function renderControls(frame) {
    var atRow = $("at-row");
    var atCol = $("at-col");
    var keepRow = atRow.value;
    var keepCol = atCol.value;
    atRow.textContent = "";
    atCol.textContent = "";
    frame.index.forEach(function (l, i) { option(atRow, String(i), M.repr(l)); });
    frame.columns.forEach(function (col, i) { option(atCol, String(i), M.repr(col.label)); });
    if (keepRow !== "" && Number(keepRow) < frame.nrows()) atRow.value = keepRow;
    if (keepCol !== "" && Number(keepCol) < frame.ncols()) atCol.value = keepCol;

    var rows = $("drop-rows");
    rows.textContent = "";
    frame.index.forEach(function (l, i) { checkbox(rows, String(i), M.pyStr(l)); });
    if (!frame.nrows()) rows.appendChild(emptyNote("There are no rows."));
    var cols = $("drop-cols");
    cols.textContent = "";
    frame.columns.forEach(function (col, i) { checkbox(cols, String(i), M.pyStr(col.label)); });
    if (!frame.ncols()) cols.appendChild(emptyNote("There are no columns."));

    var box = $("loc-values");
    var old = {};
    var inputs = box.querySelectorAll("input");
    for (var j = 0; j < inputs.length; j++) old[inputs[j].getAttribute("data-col")] = inputs[j].value;
    box.textContent = "";
    frame.columns.forEach(function (col, i) {
      var field = document.createElement("div");
      field.className = "field";
      var lab = document.createElement("label");
      lab.className = "field__label";
      lab.setAttribute("for", "loc-v-" + i);
      var text = document.createElement("span");
      text.textContent = M.pyStr(col.label) + " (" + col.dtype + ")";
      lab.appendChild(text);
      var input = document.createElement("input");
      input.className = "input input--mono";
      input.id = "loc-v-" + i;
      input.type = "text";
      input.maxLength = 40;
      input.autocomplete = "off";
      input.spellcheck = false;
      var key = M.repr(col.label);
      input.setAttribute("data-col", key);
      input.value = Object.prototype.hasOwnProperty.call(old, key) ? old[key] : defaultValue(col);
      field.appendChild(lab);
      field.appendChild(input);
      box.appendChild(field);
    });
    if (!frame.ncols()) box.appendChild(emptyNote("df has no columns."));

    var colValues = $("col-values");
    if (!colValues.value || colValues.getAttribute("data-rows") !== String(frame.nrows())) {
      var grades = ["'A'", "'C'", "'B'", "'D'", "'C'", "'A'", "'B'"];
      var items = [];
      for (var k = 0; k < Math.max(frame.nrows(), 1); k++) items.push(grades[k % grades.length]);
      colValues.value = "[" + items.join(", ") + "]";
      colValues.setAttribute("data-rows", String(frame.nrows()));
    }
  }

  function render() {
    var h = current();
    var frame = h.frame;
    renderListing();
    renderTable(frame, h.changed);
    renderControls(frame);
    var con = $("console");
    con.textContent = history.map(function (x) { return x.out; }).join("\n");
    con.scrollTop = con.scrollHeight;
    $("out-dtypes").textContent = M.dtypesText(frame);
    $("ro-count").textContent = String(history.length - 1);
    $("ro-shape").textContent = frame.nrows() + " rows × " + frame.ncols() + " columns";
    $("ro-last").textContent = h.what;
    $("stage-state").textContent = history.length === 1 ? "Starting DataFrame" : "After " + (history.length - 1) + " statement" + (history.length === 2 ? "" : "s");
    $("undo").disabled = history.length < 2;
    $("download").disabled = !frame.ncols();
  }

  /* ---------- Actions ---------- */
  function apply() {
    var op = $("op").value;
    var h = current();
    var input;
    var r;
    try {
      input = readInput(op, h.frame);
      r = OPS[op](h.frame, input);
    } catch (e) {
      if (e instanceof M.PyError) {
        setStatus("pandas raises " + e.toString() + (e.type === "TypeError" ? " The value does not suit the column’s dtype, so nothing changed." : " Nothing changed."), "error");
        return;
      }
      if (e instanceof Error) { setStatus(e.message, "error"); return; }
      throw e;
    }
    if (r.frame.nrows() > MAX_ROWS || r.frame.ncols() > MAX_COLS) {
      setStatus("The simulator keeps df to at most " + MAX_ROWS + " rows and " + MAX_COLS + " columns. Delete some first, or reset.", "warn");
      return;
    }
    var lines = r.lines.concat(["print(df)"]);
    history.push({ frame: r.frame, lines: lines, added: lines.length, out: M.toString(r.frame), changed: r.changed, what: r.what });
    render();
    setStatus(r.what + (r.note ? " " + r.note : ""), r.tone);
  }

  function undo() {
    if (history.length < 2) return;
    var gone = history.pop();
    render();
    setStatus("Undid: " + gone.what);
  }

  function showFields() {
    var op = $("op").value;
    Object.keys(OPS).forEach(function (k) { $("fields-" + k).hidden = k !== op; });
  }

  function restart() {
    var named = $("start").value === "named";
    history = [startState(named)];
    $("concat-data").value = CONCAT_DEFAULT;
    $("col-name").value = "Grade";
    $("col-values").value = "";
    $("at-value").value = "'Siya Agarwal'";
    $("loc-target").value = "len";
    $("loc-custom").value = named ? "'Row6'" : "10";
    $("loc-custom-field").hidden = true;
    $("loc-values").textContent = "";
    $("at-row").textContent = "";
    $("at-col").textContent = "";
    render();
    setStatus("df starts with five students and their marks. Choose an operation and apply it.");
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", function (e) {
    e.preventDefault();
    apply();
  });
  $("op").addEventListener("change", function () {
    showFields();
    setStatus("");
  });
  $("loc-target").addEventListener("change", function () {
    $("loc-custom-field").hidden = $("loc-target").value !== "custom";
  });
  $("start").addEventListener("change", restart);
  $("undo").addEventListener("click", undo);
  $("reset").addEventListener("click", function () {
    $("start").value = "range";
    $("op").value = "loc";
    showFields();
    restart();
  });
  $("download").addEventListener("click", function () {
    var f = current().frame;
    if (f.ncols()) V.downloadCSV("dataframe.csv", M.toCSVRows(f));
  });

  showFields();
  restart();
})();
