/*
 * MiniDF: a small, dependency-free model of the parts of pandas used by the
 * DataFrame experiments (sets I, II and III). It is not pandas; it reproduces
 * the behaviour these experiments teach, checked against pandas 3.1:
 *
 *   - a safe Python-literal parser (numbers, quoted strings, lists, tuples,
 *     dicts, True, False, None, np.nan) and repr() back to Python source;
 *   - DataFrame construction from a list, a list of lists, a dict of lists,
 *     a 2-D NumPy array, a list of dicts, zip() and a dict of Series;
 *   - column dtypes int64, float64, bool, str and object, with NaN;
 *   - column assignment, df.loc[label] = [...], df.at[label, col] = value,
 *     drop() of rows and columns, and pd.concat(..., ignore_index=True);
 *   - print(df) text (DataFrame.to_string), df.dtypes and df.to_csv().
 *
 * Errors are thrown as MiniDF.PyError with the exception type and the
 * message pandas or NumPy gives, so a simulator can show them as Python would.
 *
 * Used by csSc/dataframe, csSc/harsh_df and csSc/crud_df.
 */
(function (global) {
  "use strict";

  /* ---------- Errors ---------- */
  function PyError(type, message) {
    this.type = type;
    this.message = message;
  }
  PyError.prototype.toString = function () {
    return this.type + ": " + this.message;
  };

  /* ---------- Tagged Python values ----------
   * Scalars: {t:"int"|"float"|"str"|"bool", v} and {t:"none"}.
   * Containers: {t:"list"|"tuple", items:[…]}, {t:"dict", keys:[…], vals:[…]}.
   * {t:"pyobj", text} is a non-scalar stored in an object column (shown as text).
   */
  function I(v) { return { t: "int", v: v }; }
  function F(v) { return { t: "float", v: v }; }
  function S(v) { return { t: "str", v: v }; }
  function B(v) { return { t: "bool", v: v }; }
  var NONE = { t: "none" };
  function nan() { return F(NaN); }

  function isMissing(x) {
    return x.t === "none" || (x.t === "float" && Number.isNaN(x.v));
  }
  function isSeq(x) { return x.t === "list" || x.t === "tuple"; }
  function isScalar(x) { return x.t === "int" || x.t === "float" || x.t === "str" || x.t === "bool" || x.t === "none"; }

  /* ---------- Python repr ---------- */
  function pyFloat(v) {
    if (Number.isNaN(v)) return "nan";
    if (!Number.isFinite(v)) return v > 0 ? "inf" : "-inf";
    var a = Math.abs(v);
    if (Number.isInteger(v) && a < 1e16) return String(v) + ".0";
    var s;
    if (a !== 0 && (a < 1e-4 || a >= 1e16)) s = v.toExponential();
    else s = String(v);
    // Python writes exponents with at least two digits: 1e-05, 1.5e+16
    return s.replace(/e([+-])(\d)$/, "e$10$2");
  }

  function pyStrRepr(s) {
    var q = s.indexOf("'") !== -1 && s.indexOf('"') === -1 ? '"' : "'";
    var out = "";
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (c === "\\") out += "\\\\";
      else if (c === q) out += "\\" + q;
      else if (c === "\n") out += "\\n";
      else if (c === "\t") out += "\\t";
      else if (c === "\r") out += "\\r";
      else out += c;
    }
    return q + out + q;
  }

  /* repr(value) as Python source. NaN is written np.nan. */
  function repr(x) {
    switch (x.t) {
      case "int": return String(x.v);
      case "float": return Number.isNaN(x.v) ? "np.nan" : pyFloat(x.v);
      case "str": return pyStrRepr(x.v);
      case "bool": return x.v ? "True" : "False";
      case "none": return "None";
      case "pyobj": return x.text;
      case "list": return "[" + x.items.map(repr).join(", ") + "]";
      case "tuple": return x.items.length === 1 ? "(" + repr(x.items[0]) + ",)" : "(" + x.items.map(repr).join(", ") + ")";
      case "dict":
        return "{" + x.keys.map(function (k, i) { return repr(k) + ": " + repr(x.vals[i]); }).join(", ") + "}";
    }
    return "?";
  }

  /* str(value), as print() would show it. */
  function pyStr(x) {
    switch (x.t) {
      case "int": return String(x.v);
      case "float": return pyFloat(x.v);
      case "str": return x.v;
      case "bool": return x.v ? "True" : "False";
      case "none": return "None";
      default: return repr(x);
    }
  }

  function usesNan(x) {
    if (x.t === "float") return Number.isNaN(x.v);
    if (isSeq(x)) return x.items.some(usesNan);
    if (x.t === "dict") return x.vals.some(usesNan) || x.keys.some(usesNan);
    return false;
  }

  /* ---------- Safe Python-literal parser ---------- */
  function parse(source) {
    var s = String(source === undefined || source === null ? "" : source);
    var i = 0;

    function err(msg) {
      throw new PyError("SyntaxError", msg + " (at character " + (Math.min(i, s.length) + 1) + ").");
    }
    function ws() {
      while (i < s.length && /\s/.test(s[i])) i++;
    }
    function value() {
      ws();
      if (i >= s.length) err("The value ends too early");
      var c = s[i];
      if (c === "[") return seq("]", "list");
      if (c === "(") return seq(")", "tuple");
      if (c === "{") return dict();
      if (c === "'" || c === '"') return str();
      if (/[0-9.+\-]/.test(c)) return num();
      if (/[A-Za-z_]/.test(c)) return name();
      err("Unexpected “" + c + "”");
    }
    function seq(close, kind) {
      i++;
      var items = [];
      var comma = false;
      ws();
      if (s[i] === close) { i++; return { t: kind, items: items }; }
      for (;;) {
        items.push(value());
        ws();
        if (s[i] === ",") {
          comma = true;
          i++;
          ws();
          if (s[i] === close) { i++; break; }
          continue;
        }
        if (s[i] === close) { i++; break; }
        if (i >= s.length) err("Missing “" + close + "”");
        err("Expected “,” or “" + close + "”");
      }
      if (kind === "tuple" && items.length === 1 && !comma) return items[0];
      return { t: kind, items: items };
    }
    function dict() {
      i++;
      var keys = [];
      var vals = [];
      ws();
      if (s[i] === "}") { i++; return { t: "dict", keys: keys, vals: vals }; }
      for (;;) {
        var k = value();
        if (!isScalar(k)) err("Dictionary keys must be numbers or strings");
        ws();
        if (s[i] !== ":") err("Expected “:” after the key");
        i++;
        var v = value();
        var at = -1;
        for (var j = 0; j < keys.length; j++) if (sameLabel(keys[j], k)) at = j;
        if (at === -1) { keys.push(k); vals.push(v); } else vals[at] = v;
        ws();
        if (s[i] === ",") {
          i++;
          ws();
          if (s[i] === "}") { i++; break; }
          continue;
        }
        if (s[i] === "}") { i++; break; }
        if (i >= s.length) err("Missing “}”");
        err("Expected “,” or “}”");
      }
      return { t: "dict", keys: keys, vals: vals };
    }
    function str() {
      var q = s[i++];
      var out = "";
      while (i < s.length && s[i] !== q) {
        var c = s[i++];
        if (c === "\n") err("A string cannot run over two lines");
        if (c === "\\") {
          var e = s[i++];
          if (e === "n") out += "\n";
          else if (e === "t") out += "\t";
          else if (e === "r") out += "\r";
          else if (e === "\\" || e === "'" || e === '"') out += e;
          else if (e === undefined) err("Unterminated string");
          else out += "\\" + e;
        } else out += c;
      }
      if (i >= s.length) err("Unterminated string: add the closing " + q);
      i++;
      return S(out);
    }
    function num() {
      var m = /^[+-]?\s*(?:\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)/.exec(s.slice(i));
      if (!m) err("Expected a number");
      var text = m[0].replace(/\s+/g, "");
      var body = text.replace(/^[+-]/, "");
      i += m[0].length;
      if (/[A-Za-z_]/.test(s[i] || "")) err("Unexpected “" + s[i] + "” after a number");
      if (/[.eE]/.test(body)) return F(parseFloat(text));
      if (/^0\d/.test(body)) err("Leading zeros are not allowed in Python integers");
      var n = parseInt(text, 10);
      if (!Number.isSafeInteger(n)) err("This whole number is too large for the simulator");
      return I(n);
    }
    function name() {
      var m = /^[A-Za-z_][A-Za-z_0-9]*(?:\.[A-Za-z_][A-Za-z_0-9]*)*/.exec(s.slice(i));
      var w = m[0];
      i += w.length;
      if (w === "True") return B(true);
      if (w === "False") return B(false);
      if (w === "None") return NONE;
      if (w === "np.nan" || w === "numpy.nan") return nan();
      i -= w.length;
      err("“" + w + "” is not allowed here: use numbers, quoted strings, lists, dicts, True, False, None or np.nan");
    }

    var v = value();
    ws();
    if (i < s.length) err("Unexpected text after the value");
    return v;
  }

  /* ---------- Labels ---------- */
  function sameLabel(a, b) {
    var na = a.t === "int" || a.t === "float";
    var nb = b.t === "int" || b.t === "float";
    if (na && nb) return a.v === b.v;
    if (a.t !== b.t) return false;
    if (a.t === "none") return true;
    return a.v === b.v;
  }
  function labelIndex(list, label) {
    for (var i = 0; i < list.length; i++) if (sameLabel(list[i], label)) return i;
    return -1;
  }
  function rangeLabels(n) {
    var out = [];
    for (var i = 0; i < n; i++) out.push(I(i));
    return out;
  }

  /* ---------- dtype inference (pandas rules for a list of values) ---------- */
  function resolve(values) {
    var kinds = { int: 0, float: 0, str: 0, bool: 0, none: 0, nan: 0, other: 0 };
    values.forEach(function (x) {
      if (x.t === "none") kinds.none++;
      else if (x.t === "float" && Number.isNaN(x.v)) kinds.nan++;
      else if (kinds[x.t] !== undefined) kinds[x.t]++;
      else kinds.other++;
    });
    var present = kinds.int + kinds.float + kinds.str + kinds.bool + kinds.other;
    var keep = function (dtype) { return { dtype: dtype, values: values.slice() }; };
    if (!present) {
      if (kinds.nan && !kinds.none) return keep("float64");
      return values.length ? keep("object") : keep("object");
    }
    if (kinds.other) return keep("object");
    if (kinds.int && !kinds.float && !kinds.str && !kinds.bool && !kinds.none && !kinds.nan) return keep("int64");
    if ((kinds.int || kinds.float) && !kinds.str && !kinds.bool) {
      return {
        dtype: "float64",
        values: values.map(function (x) { return x.t === "int" ? F(x.v) : x.t === "float" ? x : nan(); })
      };
    }
    if (kinds.bool && !kinds.int && !kinds.float && !kinds.str) {
      return kinds.none || kinds.nan ? keep("object") : keep("bool");
    }
    if (kinds.str && !kinds.int && !kinds.float && !kinds.bool) {
      return { dtype: "str", values: values.map(function (x) { return isMissing(x) ? nan() : x; }) };
    }
    return keep("object");
  }

  function emptyColumn(dtype) { return { dtype: dtype || "object", values: [] }; }

  /* ---------- DataFrame ---------- */
  function Frame(columns, index) {
    // columns: [{label, dtype, values}]
    this.columns = columns || [];
    this.index = index || [];
  }

  Frame.prototype.nrows = function () { return this.index.length; };
  Frame.prototype.ncols = function () { return this.columns.length; };
  Frame.prototype.columnLabels = function () { return this.columns.map(function (c) { return c.label; }); };
  Frame.prototype.clone = function () {
    return new Frame(
      this.columns.map(function (c) { return { label: c.label, dtype: c.dtype, values: c.values.slice() }; }),
      this.index.slice()
    );
  };
  Frame.prototype.colPos = function (label) {
    for (var i = 0; i < this.columns.length; i++) if (sameLabel(this.columns[i].label, label)) return i;
    return -1;
  };
  Frame.prototype.column = function (label) {
    var p = this.colPos(label);
    if (p === -1) throw new PyError("KeyError", repr(label));
    return this.columns[p];
  };
  Frame.prototype.cell = function (r, c) { return this.columns[c].values[r]; };

  function makeFrame(colLabels, colValues, index) {
    var cols = colLabels.map(function (label, i) {
      var r = resolve(colValues[i]);
      return { label: label, dtype: r.dtype, values: r.values };
    });
    return new Frame(cols, index);
  }

  /* ---------- Constructors ---------- */
  function toLabels(listV, what) {
    if (!listV) return null;
    if (!isSeq(listV)) throw new PyError("TypeError", what + " must be a list, for example ['a', 'b'].");
    listV.items.forEach(function (x) {
      if (!isScalar(x)) throw new PyError("TypeError", what + " labels must be numbers or strings.");
    });
    return listV.items.slice();
  }

  function checkColumns(columns, ncols) {
    if (columns && columns.length !== ncols) {
      throw new PyError("ValueError", columns.length + " columns passed, passed data had " + ncols + " columns");
    }
  }
  function checkIndex(index, nrows) {
    if (index && index.length !== nrows) {
      throw new PyError("ValueError", "Length of values (" + nrows + ") does not match length of index (" + index.length + ")");
    }
  }

  function asCell(x) {
    if (isScalar(x)) return x;
    return { t: "pyobj", text: repr(x) };
  }

  /* pd.DataFrame(list, index=…, columns=…) */
  function fromList(data, indexV, columnsV) {
    if (!isSeq(data)) throw new PyError("TypeError", "Enter a list, for example [10, 20, 30] or [[1, 2], [3, 4]].");
    var index = toLabels(indexV, "index");
    var columns = toLabels(columnsV, "columns");
    var items = data.items;
    var warning = null;
    if (!items.length) {
      checkIndex(index, 0);
      return { frame: makeFrame(columns || [], (columns || []).map(function () { return []; }), index || []), warning: null };
    }
    if (items.every(function (x) { return x.t === "dict"; })) return fromRecords(data, columnsV, indexV);
    var allSeq = items.every(isSeq);
    var rows;
    var ncols;
    if (allSeq) {
      rows = items.map(function (x) { return x.items; });
      ncols = Math.max.apply(null, rows.map(function (r) { return r.length; }));
      if (rows.some(function (r) { return r.length !== ncols; })) {
        warning = "pandas pads the shorter rows with NaN and warns that rows of different lengths are deprecated.";
      }
    } else {
      rows = items.map(function (x) { return [x]; });
      ncols = 1;
    }
    checkColumns(columns, ncols);
    checkIndex(index, rows.length);
    var colValues = [];
    for (var c = 0; c < ncols; c++) {
      colValues.push(rows.map(function (r) { return c < r.length ? asCell(r[c]) : nan(); }));
    }
    return { frame: makeFrame(columns || rangeLabels(ncols), colValues, index || rangeLabels(rows.length)), warning: warning };
  }

  /* np.array(nested) with NumPy's type coercion. */
  function npArray(data) {
    if (!isSeq(data)) throw new PyError("TypeError", "np.array() needs a list here, for example [[1, 2], [3, 4]].");
    var items = data.items;
    var rows;
    var oneD = false;
    if (items.length && items.every(isSeq)) {
      var n = items[0].items.length;
      var ragged = items.some(function (x) { return x.items.length !== n; });
      if (ragged) {
        throw new PyError("ValueError", "setting an array element with a sequence. The requested array has an inhomogeneous shape after 1 dimensions. The detected shape was (" + items.length + ",) + inhomogeneous part.");
      }
      items.forEach(function (x) {
        x.items.forEach(function (y) {
          if (!isScalar(y)) throw new PyError("ValueError", "Must pass 2-d input. Use a list of lists of numbers or strings.");
        });
      });
      rows = items.map(function (x) { return x.items.slice(); });
    } else if (items.every(isScalar)) {
      rows = items.map(function (x) { return [x]; });
      oneD = true;
    } else {
      throw new PyError("ValueError", "setting an array element with a sequence. The requested array has an inhomogeneous shape after 1 dimensions. The detected shape was (" + items.length + ",) + inhomogeneous part.");
    }
    var flat = [];
    rows.forEach(function (r) { flat = flat.concat(r); });
    var has = function (t) { return flat.some(function (x) { return x.t === t; }); };
    var dtype;
    var conv;
    if (has("none")) {
      dtype = "object";
      conv = function (x) { return x; };
    } else if (has("str")) {
      dtype = "str";
      conv = function (x) { return x.t === "str" ? x : S(pyStr(x)); };
    } else if (has("float")) {
      dtype = "float64";
      conv = function (x) { return x.t === "bool" ? F(x.v ? 1 : 0) : F(x.v); };
    } else if (has("int")) {
      dtype = "int64";
      conv = function (x) { return x.t === "bool" ? I(x.v ? 1 : 0) : x; };
    } else {
      dtype = flat.length ? "bool" : "float64";
      conv = function (x) { return x; };
    }
    return {
      dtype: dtype,
      rows: rows.map(function (r) { return r.map(conv); }),
      shape: [rows.length, oneD ? 1 : (rows[0] ? rows[0].length : 0)],
      oneD: oneD
    };
  }

  /* pd.DataFrame(np.array(…), index=…, columns=…) */
  function fromArray(data, indexV, columnsV) {
    var arr = npArray(data);
    var index = toLabels(indexV, "index");
    var columns = toLabels(columnsV, "columns");
    var R = arr.shape[0];
    var C = arr.shape[1];
    var ir = index ? index.length : R;
    var ic = columns ? columns.length : C;
    if (ir !== R || ic !== C) {
      throw new PyError("ValueError", "Shape of passed values is (" + R + ", " + C + "), indices imply (" + ir + ", " + ic + ")");
    }
    var cols = [];
    for (var c = 0; c < C; c++) {
      cols.push({
        label: columns ? columns[c] : I(c),
        dtype: arr.dtype,
        values: arr.rows.map(function (r) { return r[c]; })
      });
    }
    return { frame: new Frame(cols, index || rangeLabels(R)), warning: null, array: arr };
  }

  /* pd.DataFrame(dict_of_lists, index=…, columns=…) */
  function fromDict(data, indexV, columnsV) {
    if (data.t !== "dict") throw new PyError("TypeError", "Enter a dictionary, for example {'Name': ['A', 'B'], 'Marks': [1, 2]}.");
    var index = toLabels(indexV, "index");
    var columns = toLabels(columnsV, "columns");
    var lengths = [];
    data.vals.forEach(function (v) {
      if (isSeq(v)) lengths.push(v.items.length);
      else if (!isScalar(v)) throw new PyError("TypeError", "Give each key a list of values, for example 'Marks': [20, 21].");
    });
    if (!lengths.length && data.vals.length && !index) {
      throw new PyError("ValueError", "If using all scalar values, you must pass an index");
    }
    var n = lengths.length ? lengths[0] : index ? index.length : 0;
    if (lengths.some(function (l) { return l !== n; })) throw new PyError("ValueError", "All arrays must be of the same length");
    checkIndex(index, n);
    var labels = columns || data.keys;
    var colValues = labels.map(function (label) {
      var k = labelIndex(data.keys, label);
      if (k === -1) return null;
      var v = data.vals[k];
      if (isSeq(v)) return v.items.map(asCell);
      var out = [];
      for (var i = 0; i < n; i++) out.push(v);
      return out;
    });
    var cols = labels.map(function (label, i) {
      if (colValues[i] === null) {
        var miss = [];
        for (var j = 0; j < n; j++) miss.push(nan());
        return { label: label, dtype: "object", values: miss };
      }
      var r = resolve(colValues[i]);
      return { label: label, dtype: r.dtype, values: r.values };
    });
    return { frame: new Frame(cols, index || rangeLabels(n)), warning: null };
  }

  /* pd.DataFrame(list_of_dicts, columns=…) */
  function fromRecords(data, columnsV, indexV) {
    if (!isSeq(data) || !data.items.every(function (x) { return x.t === "dict"; })) {
      throw new PyError("TypeError", "Enter a list of dictionaries, for example [{'Name': 'A', 'Marks': 1}, {'Name': 'B', 'Marks': 2}].");
    }
    var index = toLabels(indexV, "index");
    var columns = toLabels(columnsV, "columns");
    var keys = [];
    data.items.forEach(function (d) {
      d.keys.forEach(function (k) { if (labelIndex(keys, k) === -1) keys.push(k); });
    });
    checkIndex(index, data.items.length);
    var labels = columns || keys;
    var colValues = labels.map(function (label) {
      return data.items.map(function (d) {
        var k = labelIndex(d.keys, label);
        return k === -1 ? nan() : asCell(d.vals[k]);
      });
    });
    return { frame: makeFrame(labels, colValues, index || rangeLabels(data.items.length)), warning: null };
  }

  /* pd.DataFrame(list(zip(*lists)), columns=…): zip stops at the shortest list. */
  function fromZip(lists, columnsV) {
    if (!isSeq(lists) || !lists.items.length || !lists.items.every(isSeq)) {
      throw new PyError("TypeError", "Enter the lists to zip as a list of lists, for example [['A', 'B'], [1, 2]].");
    }
    var n = Math.min.apply(null, lists.items.map(function (l) { return l.items.length; }));
    var rows = [];
    for (var i = 0; i < n; i++) {
      rows.push({ t: "tuple", items: lists.items.map(function (l) { return l.items[i]; }) });
    }
    var res = fromList({ t: "list", items: rows }, null, columnsV);
    if (!n) {
      var columns = toLabels(columnsV, "columns");
      res = { frame: makeFrame(columns || [], (columns || []).map(function () { return []; }), []), warning: null };
    }
    res.zipped = rows;
    res.truncated = lists.items.some(function (l) { return l.items.length !== n; });
    return res;
  }

  /* pd.DataFrame({'a': pd.Series([…]), …}): Series align on their index. */
  function fromSeriesDict(data, columnsV) {
    if (data.t !== "dict" || !data.vals.every(isSeq)) {
      throw new PyError("TypeError", "Enter a dictionary of lists; each list becomes a pd.Series, for example {'Name': ['A', 'B'], 'Marks': [1, 2]}.");
    }
    var columns = toLabels(columnsV, "columns");
    var n = data.vals.length ? Math.max.apply(null, data.vals.map(function (v) { return v.items.length; })) : 0;
    var labels = columns || data.keys;
    var colValues = labels.map(function (label) {
      var k = labelIndex(data.keys, label);
      var out = [];
      for (var i = 0; i < n; i++) out.push(k !== -1 && i < data.vals[k].items.length ? asCell(data.vals[k].items[i]) : nan());
      return out;
    });
    return { frame: makeFrame(labels, colValues, rangeLabels(n)), warning: null };
  }

  /* ---------- Mutations (return new frames; the input is not changed) ---------- */

  /* df[label] = values (array of tagged values) or a scalar */
  function setColumn(frame, label, values) {
    var f = frame.clone();
    var vals;
    if (Array.isArray(values)) {
      if (!f.columns.length && !f.index.length) {
        f.index = rangeLabels(values.length);
      } else if (values.length !== f.index.length) {
        throw new PyError("ValueError", "Length of values (" + values.length + ") does not match length of index (" + f.index.length + ")");
      }
      vals = values.map(asCell);
    } else {
      vals = f.index.map(function () { return values; });
    }
    var r = resolve(vals);
    if (!vals.length) r = { dtype: values && !Array.isArray(values) ? resolve([values]).dtype : "object", values: [] };
    var col = { label: label, dtype: r.dtype, values: r.values };
    var p = f.colPos(label);
    if (p === -1) f.columns.push(col);
    else f.columns[p] = col;
    return f;
  }

  function invalid(value, dtype, extra) {
    return new PyError("TypeError", "Invalid value '" + pyStr(value) + "' for dtype '" + dtype + "'" + (extra || ""));
  }

  /* Coerce one value into an existing column (setting in place, pandas 3). */
  function coerceInPlace(value, dtype) {
    switch (dtype) {
      case "int64":
        if (value.t === "int") return value;
        if (value.t === "float" && Number.isInteger(value.v)) return I(value.v);
        throw invalid(value, dtype);
      case "float64":
        if (value.t === "int") return F(value.v);
        if (value.t === "float") return value;
        if (value.t === "none") return nan();
        throw invalid(value, dtype);
      case "bool":
        if (value.t === "bool") return value;
        throw invalid(value, dtype);
      case "str":
        if (value.t === "str") return value;
        if (isMissing(value)) return nan();
        throw invalid(value, dtype, ". Value should be a string or missing value, got '" + (value.t === "float" ? "float" : value.t) + "' instead.");
      default:
        return value;
    }
  }

  /* Column dtype after appending one value (loc enlargement, concat). */
  function combine(dtype, nrows, value) {
    if (dtype === "object") return "object";
    if (!nrows) return resolve([value]).dtype === "object" ? "object" : resolve([value]).dtype;
    var k = isMissing(value) ? "missing" : value.t;
    var table = {
      int64: { int: "int64", float: "float64", missing: "float64", str: "object", bool: "object" },
      float64: { int: "float64", float: "float64", missing: "float64", str: "object", bool: "object" },
      bool: { bool: "bool", missing: "object", int: "object", float: "object", str: "object" },
      str: { str: "str", missing: "str", int: "object", float: "object", bool: "object" }
    };
    return (table[dtype] && table[dtype][k]) || "object";
  }

  function castColumn(col, dtype) {
    if (col.dtype === dtype) return col;
    var values = col.values.map(function (x) {
      if (dtype === "float64") return x.t === "int" ? F(x.v) : isMissing(x) ? nan() : x;
      if (dtype === "str") return isMissing(x) ? nan() : x;
      return x;
    });
    return { label: col.label, dtype: dtype, values: values };
  }

  /* df.loc[label] = [v1, v2, …] */
  function locSet(frame, label, rowValues) {
    var f = frame.clone();
    if (rowValues.length !== f.columns.length) {
      throw new PyError("ValueError", "cannot set a row with mismatched columns");
    }
    var r = labelIndex(f.index, label);
    var info = { overwrote: r !== -1, upcast: [] };
    if (r !== -1) {
      f.columns = f.columns.map(function (col, c) {
        var values = col.values.slice();
        values[r] = coerceInPlace(rowValues[c], col.dtype);
        return { label: col.label, dtype: col.dtype, values: values };
      });
      return { frame: f, info: info };
    }
    f.columns = f.columns.map(function (col, c) {
      var v = rowValues[c];
      var dtype = combine(col.dtype, col.values.length, v);
      if (dtype !== col.dtype && col.values.length) info.upcast.push({ label: col.label, from: col.dtype, to: dtype });
      var cast = castColumn(col, dtype);
      var nv = dtype === "float64" ? (v.t === "int" ? F(v.v) : isMissing(v) ? nan() : v) : dtype === "str" && isMissing(v) ? nan() : v;
      if (dtype === "int64" && v.t === "float") nv = I(v.v);
      return { label: col.label, dtype: dtype, values: cast.values.concat([nv]) };
    });
    f.index = f.index.concat([label]);
    return { frame: f, info: info };
  }

  /* df.at[label, col] = value */
  function atSet(frame, label, colLabel, value) {
    var f = frame.clone();
    var r = labelIndex(f.index, label);
    var c = f.colPos(colLabel);
    if (c === -1) throw new PyError("KeyError", repr(colLabel));
    if (r === -1) {
      // .at with a new row label enlarges the frame like .loc
      var row = f.columns.map(function (col, j) { return j === c ? value : nan(); });
      return locSet(f, label, row).frame;
    }
    var col = f.columns[c];
    var values = col.values.slice();
    values[r] = coerceInPlace(value, col.dtype);
    f.columns[c] = { label: col.label, dtype: col.dtype, values: values };
    return f;
  }

  function missingLabels(list, labels) {
    var miss = labels.filter(function (l) { return labelIndex(list, l) === -1; });
    return miss.length ? "[" + miss.map(repr).join(", ") + "] not found in axis" : null;
  }

  /* df.drop(labels=[…], axis=0) */
  function dropRows(frame, labels) {
    var m = missingLabels(frame.index, labels);
    if (m) throw new PyError("KeyError", m);
    var keep = [];
    frame.index.forEach(function (l, i) { if (labelIndex(labels, l) === -1) keep.push(i); });
    return new Frame(
      frame.columns.map(function (col) {
        return { label: col.label, dtype: col.dtype, values: keep.map(function (i) { return col.values[i]; }) };
      }),
      keep.map(function (i) { return frame.index[i]; })
    );
  }

  /* df.drop(columns=[…]) */
  function dropColumns(frame, labels) {
    var m = missingLabels(frame.columnLabels(), labels);
    if (m) throw new PyError("KeyError", m);
    var f = frame.clone();
    f.columns = f.columns.filter(function (col) { return labelIndex(labels, col.label) === -1; });
    return f;
  }

  /* pd.concat([a, b], ignore_index=True) */
  function concat(a, b) {
    var labels = a.columnLabels();
    b.columnLabels().forEach(function (l) { if (labelIndex(labels, l) === -1) labels.push(l); });
    var na = a.nrows();
    var nb = b.nrows();
    var cols = labels.map(function (label) {
      var pa = a.colPos(label);
      var pb = b.colPos(label);
      var va = pa === -1 ? null : a.columns[pa];
      var vb = pb === -1 ? null : b.columns[pb];
      var fill = function (n) { var o = []; for (var i = 0; i < n; i++) o.push(nan()); return o; };
      var values = (va ? va.values : fill(na)).concat(vb ? vb.values : fill(nb));
      var dtype;
      if ((va && va.dtype === "object") || (vb && vb.dtype === "object")) dtype = "object";
      else dtype = resolve(values).dtype;
      var r = dtype === "object" ? { values: values } : resolve(values);
      return { label: label, dtype: dtype, values: r.values };
    });
    return new Frame(cols, rangeLabels(na + nb));
  }

  /* ---------- Output ---------- */
  function floatColumn(values) {
    var finite = values.filter(function (x) { return !isMissing(x); }).map(function (x) { return x.v; });
    if (!finite.length) return values.map(function () { return "NaN"; });
    var dec = 1;
    finite.forEach(function (v) {
      var s = Math.abs(v).toFixed(6).replace(/0+$/, "");
      var d = s.length - s.indexOf(".") - 1;
      if (d > dec) dec = d;
    });
    var fixed = function (v) { return v.toFixed(dec); };
    var maxLen = Math.max.apply(null, finite.map(function (v) { return fixed(v).length; }));
    var small = finite.some(function (v) { return v !== 0 && Math.abs(v) < 1e-6; });
    var large = finite.some(function (v) { return Math.abs(v) > 1e6; });
    var sci = small || (large && maxLen > 12);
    return values.map(function (x) {
      if (isMissing(x)) return "NaN";
      if (sci) return x.v.toExponential(6).replace(/e([+-])(\d)$/, "e$10$2");
      return fixed(x.v);
    });
  }

  function isNumericDtype(dtype) {
    return dtype === "int64" || dtype === "float64" || dtype === "bool";
  }

  function formatValues(col) {
    if (col.dtype === "float64") {
      if (col.values.every(isMissing)) return col.values.map(function () { return "NaN"; });
      return floatColumn(col.values).map(function (s) { return s[0] === "-" ? s : " " + s; });
    }
    if (col.dtype === "int64") {
      return col.values.map(function (x) { return x.v < 0 ? String(x.v) : " " + x.v; });
    }
    return col.values.map(function (x) {
      if (col.dtype === "str" && isMissing(x)) return " NaN";
      if (x.t === "float" && Number.isNaN(x.v)) return " NaN";
      return " " + pyStr(x);
    });
  }

  function emptyText(frame) {
    return "Empty DataFrame\nColumns: [" + frame.columnLabels().map(pyStr).join(", ") +
      "]\nIndex: [" + frame.index.map(pyStr).join(", ") + "]";
  }

  /* print(df) */
  function toString(frame) {
    if (!frame.ncols() || !frame.nrows()) return emptyText(frame);
    var idx = frame.index.map(pyStr);
    var iw = Math.max.apply(null, idx.map(function (s) { return s.length; }));
    var lines = [Array(iw + 1).join(" ")];
    idx.forEach(function (s, i) { lines[i + 1] = s + Array(iw - s.length + 1).join(" "); });
    frame.columns.forEach(function (col) {
      var head = (isNumericDtype(col.dtype) ? " " : "") + pyStr(col.label);
      var vals = formatValues(col);
      var w = Math.max(head.length, Math.max.apply(null, vals.map(function (s) { return s.length; })));
      var pad = function (s) { return Array(w - s.length + 1).join(" ") + s; };
      lines[0] += " " + pad(head);
      vals.forEach(function (v, i) { lines[i + 1] += " " + pad(v); });
    });
    return lines.join("\n");
  }

  /* print(df.dtypes) */
  function dtypesText(frame) {
    if (!frame.ncols()) return "Series([], dtype: object)";
    var names = frame.columnLabels().map(pyStr);
    var iw = Math.max.apply(null, names.map(function (s) { return s.length; }));
    var vals = frame.columns.map(function (c) { return " " + c.dtype; });
    var vw = Math.max.apply(null, vals.map(function (s) { return s.length; }));
    return names.map(function (n, i) {
      return n + Array(iw - n.length + 1).join(" ") + "   " + Array(vw - vals[i].length + 1).join(" ") + vals[i];
    }).join("\n") + "\ndtype: object";
  }

  function csvCell(x, dtype) {
    if (isMissing(x)) return "";
    var s = x.t === "float" ? pyFloat(x.v) : pyStr(x);
    if (dtype === "float64" && x.t === "int") s = pyFloat(x.v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /* df.to_csv() as rows (for VLab.downloadCSV) */
  function toCSVRows(frame) {
    var rows = [[""].concat(frame.columnLabels().map(pyStr))];
    frame.index.forEach(function (label, r) {
      rows.push([pyStr(label)].concat(frame.columns.map(function (col) {
        var x = col.values[r];
        if (isMissing(x)) return "";
        return col.dtype === "float64" ? pyFloat(x.v) : pyStr(x);
      })));
    });
    return rows;
  }

  /* df.to_csv() as text */
  function toCSV(frame) {
    var lines = [frame.ncols() ? "," + frame.columnLabels().map(function (l) { return csvCell(l); }).join(",") : '""'];
    frame.index.forEach(function (label, r) {
      lines.push([csvCell(label)].concat(frame.columns.map(function (col) { return csvCell(col.values[r], col.dtype); })).join(","));
    });
    return lines.join("\n") + "\n";
  }

  /* Text for one cell as print(df) shows it (without padding). */
  function cellText(frame, r, c) {
    return formatValues(frame.columns[c])[r].replace(/^ /, "");
  }

  function widest(text) {
    return Math.max.apply(null, text.split("\n").map(function (l) { return l.length; }));
  }

  global.MiniDF = {
    PyError: PyError,
    parse: parse,
    repr: repr,
    pyStr: pyStr,
    pyFloat: pyFloat,
    usesNan: usesNan,
    I: I, F: F, S: S, B: B, NONE: NONE, nan: nan,
    isMissing: isMissing,
    isSeq: isSeq,
    isScalar: isScalar,
    sameLabel: sameLabel,
    labelIndex: labelIndex,
    resolve: resolve,
    Frame: Frame,
    emptyFrame: function () { return new Frame([], []); },
    fromList: fromList,
    fromArray: fromArray,
    npArray: npArray,
    fromDict: fromDict,
    fromRecords: fromRecords,
    fromZip: fromZip,
    fromSeriesDict: fromSeriesDict,
    setColumn: setColumn,
    locSet: locSet,
    atSet: atSet,
    dropRows: dropRows,
    dropColumns: dropColumns,
    concat: concat,
    toString: toString,
    dtypesText: dtypesText,
    toCSV: toCSV,
    toCSVRows: toCSVRows,
    cellText: cellText,
    widest: widest,
    emptyColumn: emptyColumn
  };
})(window);
