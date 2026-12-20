(function (global) {
  "use strict";
  var miniDF = global.MiniDF;
  function fail(message) { throw new Error(message); }
  function bounded(value) {
    var count = 0; var size = 0;
    function visit(item, ancestors) {
      if (++count > 2000 || ancestors.length > 15) fail("LimitError: nested data is too large or deep.");
      if (ancestors.indexOf(item) !== -1) fail("SubsetError: cyclic data is not supported.");
      if (item.t === "str") size += item.v.length;
      if (size > 20000) fail("LimitError: data text exceeds 20,000 characters.");
      var children = [];
      if (miniDF.isSeq(item)) children = item.items;
      else if (item.t === "dict") children = item.keys.concat(item.vals);
      else if (item.t === "series") children = item.values;
      else if (item.t === "array") children = [].concat.apply([], item.rows);
      else if (item instanceof miniDF.Frame) children = item.index.concat(item.columnLabels(), [].concat.apply([], item.columns.map(function (column) { return column.values; })));
      children.forEach(function (child) { visit(child, ancestors.concat([item])); });
    }
    visit(value, []);
    return value;
  }
  function seq(items, kind) {
    if (items.length > 1000) fail("LimitError: collections are limited to 1,000 items.");
    return bounded({ t: kind || "list", items: items });
  }
  function number(value, floating) {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) fail("LimitError: numeric result is outside the safe range.");
    return floating || !Number.isInteger(value) ? miniDF.F(value) : miniDF.I(value);
  }
  function numeric(value) {
    if (!value || !/^(int|float|bool)$/.test(value.t)) fail("TypeError: expected a number.");
    return Number(value.v);
  }
  function truth(value) {
    if (miniDF.isSeq(value)) return value.items.length > 0;
    if (value.t === "dict") return value.keys.length > 0;
    return value.t !== "none" && Boolean(value.v);
  }
  function display(value) {
    bounded(value);
    if (value instanceof miniDF.Frame) return miniDF.toString(value);
    if (value.t === "array") return miniDF.repr(seq(value.rows.map(function (row) { return seq(row); })));
    if (value.t === "series") return miniDF.repr(seq(value.values));
    return miniDF.pyStr(value);
  }
  function tokenize(source) {
    var tokens = [];
    var offset = 0;
    while (offset < source.length) {
      var rest = source.slice(offset);
      var match = /^\s+/.exec(rest);
      if (match) { offset += match[0].length; continue; }
      if (rest[0] === "'" || rest[0] === '"') {
        var quote = rest[0];
        var end = 1;
        while (end < rest.length && rest[end] !== quote) { if (rest[end] === "\\") end++; end++; }
        if (end >= rest.length) fail("SyntaxError: unterminated string.");
        tokens.push({ kind: "value", value: miniDF.parse(rest.slice(0, end + 1)) });
        offset += end + 1;
        continue;
      }
      match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(rest);
      if (match) {
        tokens.push({ kind: "value", value: number(Number(match[0]), /[.eE]/.test(match[0])) });
        offset += match[0].length;
        continue;
      }
      match = /^[A-Za-z_][A-Za-z_0-9]*/.exec(rest);
      if (match) {
        if (match[0][0] === "_") fail("SubsetError: private names are not supported.");
        tokens.push({ kind: "name", text: match[0] });
        offset += match[0].length;
        continue;
      }
      match = /^(\*\*|\/\/|<=|>=|==|!=|[+\-*\/%<>()\[\]{},.:=])/.exec(rest);
      if (!match) fail("SubsetError: unsupported token “" + rest[0] + "”.");
      tokens.push({ kind: "symbol", text: match[0] });
      offset += match[0].length;
    }
    if (tokens.length > 2000) fail("LimitError: expression is too long.");
    tokens.push({ kind: "end", text: "" });
    return tokens;
  }
  function expression(source) {
    var tokens = tokenize(source);
    var position = 0;
    var depth = 0;
    var precedence = { or: 1, and: 2, "==": 3, "!=": 3, "<": 3, ">": 3, "<=": 3, ">=": 3, "+": 4, "-": 4, "*": 5, "/": 5, "//": 5, "%": 5, "**": 7 };
    function peek(text) { return tokens[position].text === text; }
    function take(text) { if (!peek(text)) fail("SyntaxError: expected “" + text + "”."); position++; }
    function collection(close, kind) {
      var items = [];
      while (!peek(close)) { items.push(parse(0)); if (!peek(",")) break; position++; }
      take(close);
      return { type: "sequence", kind: kind, items: items };
    }
    function parse(minimum) {
      if (++depth > 50) fail("LimitError: expression nesting is limited to 50.");
      var token = tokens[position++];
      var node;
      if (token.kind === "value") node = { type: "value", value: token.value };
      else if (token.text === "-" || token.text === "+" || token.text === "not") node = { type: "unary", op: token.text, value: parse(token.text === "not" ? 3 : 6) };
      else if (token.text === "[") node = collection("]", "list");
      else if (token.text === "(") {
        if (peek(")")) { position++; node = { type: "sequence", kind: "tuple", items: [] }; }
        else {
          node = parse(0);
          if (peek(",")) { position++; var tail = collection(")", "tuple"); tail.items.unshift(node); node = tail; }
          else take(")");
        }
      } else if (token.text === "{") {
        var keys = []; var values = [];
        while (!peek("}")) {
          keys.push(parse(0)); take(":"); values.push(parse(0));
          if (!peek(",")) break;
          position++;
        }
        take("}");
        node = { type: "dict", keys: keys, values: values };
      } else if (token.kind === "name") node = { type: "name", name: token.text };
      else fail("SyntaxError: expected an expression.");
      while (true) {
        if (peek(".")) {
          position++;
          var name = tokens[position++];
          if (name.kind !== "name") fail("SyntaxError: expected an attribute name.");
          node = { type: "attr", object: node, name: name.text };
        } else if (peek("[")) {
          position++;
          var index = parse(0);
          if (peek(",")) { position++; var indices = collection("]", "tuple"); indices.items.unshift(index); index = indices; }
          else take("]");
          node = { type: "index", object: node, index: index };
        } else if (peek("(")) {
          position++;
          var args = []; var kwargs = Object.create(null);
          while (!peek(")")) {
            if (tokens[position].kind === "name" && tokens[position + 1].text === "=") {
              var key = tokens[position++].text;
              position++;
              if (Object.prototype.hasOwnProperty.call(kwargs, key)) fail("SyntaxError: repeated keyword argument.");
              kwargs[key] = parse(0);
            } else {
              if (Object.keys(kwargs).length) fail("SyntaxError: positional argument follows keyword argument.");
              args.push(parse(0));
            }
            if (!peek(",")) break;
            position++;
          }
          take(")");
          node = { type: "call", target: node, args: args, kwargs: kwargs };
        } else {
          var operator = tokens[position].text;
          var binding = precedence[operator];
          if (!binding || binding < minimum) break;
          position++;
          node = { type: "binary", op: operator, left: node, right: parse(binding + (operator === "**" ? 0 : 1)) };
        }
      }
      depth--;
      return node;
    }
    var tree = parse(0);
    if (tokens[position].text === ",") {
      var items = [tree];
      while (tokens[position].text === ",") { position++; items.push(parse(0)); }
      tree = { type: "sequence", kind: "tuple", items: items };
    }
    if (tokens[position].kind !== "end") fail("SubsetError: unsupported expression near “" + tokens[position].text + "”.");
    return tree;
  }
  function cleanLine(line) {
    var quote = null; var brackets = 0; var text = "";
    for (var offset = 0; offset < line.length; offset++) {
      var char = line[offset];
      if (quote) {
        text += char;
        if (char === "\\") text += line[++offset] || "";
        else if (char === quote) quote = null;
      } else if (char === "#") break;
      else {
        text += char;
        if (char === "'" || char === '"') quote = char;
        else if ("([{".indexOf(char) !== -1) brackets++;
        else if (")]}".indexOf(char) !== -1) brackets--;
      }
    }
    if (quote) fail("SyntaxError: strings must close on the same line.");
    return { text: text, brackets: brackets };
  }
  function program(source) {
    if (source.length > 12000) fail("LimitError: code is limited to 12,000 characters.");
    var lines = []; var pending = null; var balance = 0;
    source.replace(/\r\n?/g, "\n").split("\n").forEach(function (line, offset) {
      if (/^\s*\t/.test(line)) fail("IndentationError: use spaces, not tabs.");
      var cleaned = cleanLine(line);
      if (!pending && !cleaned.text.trim()) return;
      if (!pending) pending = { line: offset + 1, indent: /^ */.exec(line)[0].length, source: "" };
      pending.source += (pending.source ? " " : "") + cleaned.text.trim();
      balance += cleaned.brackets;
      if (balance < 0) fail("SyntaxError: unmatched closing bracket at line " + (offset + 1) + ".");
      if (!balance) { lines.push(pending); pending = null; }
    });
    if (pending) fail("SyntaxError: unclosed bracket.");
    if (lines.length > 250) fail("LimitError: at most 250 statements are supported.");
    var position = 0;
    function block(indent, depth) {
      if (depth > 20) fail("LimitError: block nesting is limited to 20.");
      var nodes = [];
      while (position < lines.length && lines[position].indent === indent) {
        var item = lines[position++];
        var text = item.source;
        var match = /^(for|while|if)\s+(.+):$/.exec(text);
        if (match) {
          item.type = match[1];
          if (item.type === "for") {
            var loop = /^([A-Za-z][A-Za-z_0-9]*)\s+in\s+(.+)$/.exec(match[2]);
            if (!loop) fail("SubsetError: for loops need one variable and an iterable.");
            item.name = loop[1]; item.expr = expression(loop[2]);
          } else item.expr = expression(match[2]);
          if (position === lines.length || lines[position].indent <= indent) fail("IndentationError: missing block after line " + item.line + ".");
          item.body = block(lines[position].indent, depth + 1);
          if (item.type === "if" && position < lines.length && lines[position].indent === indent && lines[position].source === "else:") {
            position++;
            if (position === lines.length || lines[position].indent <= indent) fail("IndentationError: missing else block.");
            item.otherwise = block(lines[position].indent, depth + 1);
          }
        } else if (text === "break" || text === "continue" || text === "pass") item.type = text;
        else if (/^import\s+/.test(text)) {
          var imported = /^import (pandas|numpy)(?: as ([A-Za-z][A-Za-z_0-9]*))?$/.exec(text);
          if (!imported) fail("SubsetError: only pandas and numpy imports are supported.");
          item.type = "import"; item.module = imported[1]; item.name = imported[2] || imported[1];
        } else {
          var assignment = /^(.+?)\s*(\+=|-=|\*=|=(?!=))\s*(.+)$/.exec(text);
          if (assignment && !/^(print|\w+\.[A-Za-z]+)\(/.test(text)) {
            item.type = "assign"; item.target = expression(assignment[1]); item.expr = expression(assignment[3]); item.op = assignment[2];
          } else { item.type = "expression"; item.expr = expression(text); }
        }
        nodes.push(item);
        if (position < lines.length && lines[position].indent > indent) fail("IndentationError: unexpected indentation at line " + lines[position].line + ".");
      }
      return nodes;
    }
    if (lines.length && lines[0].indent) fail("IndentationError: the program must start without indentation.");
    var result = block(0, 0);
    if (position !== lines.length) fail("IndentationError: inconsistent indentation.");
    return result;
  }
  function execute(source) {
    var env = Object.create(null); var output = []; var trace = [];
    var steps = 0; var current = null; var outputSize = 0; var started = Date.now();
    function budget() {
      if (++steps > 20000 || Date.now() - started > 800) fail("LimitError: execution stopped (20,000 operations / 800 ms limit). Reduce the input or fix the loop.");
    }
    function collection(value) {
      if (miniDF.isSeq(value)) return value.items;
      if (value.t === "series") return value.values;
      fail("TypeError: expected a list or Series.");
    }
    function frameLimit(frame) {
      if (frame.nrows() > 40 || frame.ncols() > 12) fail("LimitError: DataFrames are limited to 40 rows and 12 columns.");
      return frame;
    }
    function binary(op, left, right) {
      if (left.t === "series" || right.t === "series") {
        var values = left.t === "series" ? left.values : right.values;
        if (left.t === "series" && right.t === "series" && left.values.length !== right.values.length) fail("ValueError: Series lengths differ.");
        if (left.t === "series" && right.t === "series" && left.index.some(function (label, offset) { return !miniDF.sameLabel(label, right.index[offset]); })) fail("SubsetError: arithmetic needs matching Series indexes.");
        return { t: "series", values: values.map(function (unusedValue, offset) { return binary(op, left.t === "series" ? left.values[offset] : left, right.t === "series" ? right.values[offset] : right); }), index: left.index || right.index };
      }
      if (op === "==" || op === "!=") {
        bounded(left); bounded(right);
        var equal = /^(int|float|bool)$/.test(left.t) && /^(int|float|bool)$/.test(right.t) ? numeric(left) === numeric(right) : miniDF.repr(left) === miniDF.repr(right);
        return miniDF.B(op === "==" ? equal : !equal);
      }
      if (op === "+" && left.t === "str" && right.t === "str") {
        if (left.v.length + right.v.length > 12000) fail("LimitError: string is too long.");
        return miniDF.S(left.v + right.v);
      }
      if (op === "+" && left.t === "list" && right.t === "list") return seq(left.items.concat(right.items));
      var first = numeric(left); var second = numeric(right);
      if (op === "<") return miniDF.B(first < second);
      if (op === ">") return miniDF.B(first > second);
      if (op === "<=") return miniDF.B(first <= second);
      if (op === ">=") return miniDF.B(first >= second);
      if ((op === "/" || op === "//" || op === "%") && second === 0) fail("ZeroDivisionError: division or modulo by zero.");
      if (op === "**" && Math.abs(second) > 100) fail("LimitError: exponent is limited to ±100.");
      var result;
      if (op === "+") result = first + second;
      else if (op === "-") result = first - second;
      else if (op === "*") result = first * second;
      else if (op === "/") result = first / second;
      else if (op === "//") result = Math.floor(first / second);
      else if (op === "%") result = ((first % second) + second) % second;
      else if (op === "**") result = Math.pow(first, second);
      else fail("SubsetError: unsupported operator.");
      return number(result, op === "/" || left.t === "float" || right.t === "float");
    }
    function readIndex(object, index) {
      if (object instanceof miniDF.Frame) return { t: "series", values: object.column(index).values.slice(), index: object.index.slice() };
      if (object.t === "dict") {
        var key = miniDF.labelIndex(object.keys, index);
        if (key < 0) fail("KeyError: " + miniDF.repr(index));
        return object.vals[key];
      }
      var items = object.t === "str" ? object.v.split("").map(miniDF.S) : collection(object);
      var offset = numeric(index);
      if (!Number.isInteger(offset)) fail("TypeError: list indices must be integers.");
      if (offset < 0) offset += items.length;
      if (offset < 0 || offset >= items.length) fail("IndexError: index is out of range.");
      return items[offset];
    }
    function evaluate(node) {
      budget();
      if (node.type === "value") return node.value;
      if (node.type === "name") {
        if (node.name === "True") return miniDF.B(true);
        if (node.name === "False") return miniDF.B(false);
        if (node.name === "None") return miniDF.NONE;
        if (!Object.prototype.hasOwnProperty.call(env, node.name)) fail("NameError: name '" + node.name + "' is not defined.");
        return env[node.name];
      }
      if (node.type === "sequence") return seq(node.items.map(evaluate), node.kind);
      if (node.type === "dict") {
        var keys = []; var values = [];
        node.keys.forEach(function (keyNode, offset) {
          var key = evaluate(keyNode);
          if (!miniDF.isScalar(key)) fail("TypeError: only scalar dictionary keys are supported.");
          var value = evaluate(node.values[offset]); var previous = miniDF.labelIndex(keys, key);
          if (previous < 0) { keys.push(key); values.push(value); } else values[previous] = value;
        });
        return { t: "dict", keys: keys, vals: values };
      }
      if (node.type === "unary") {
        var value = evaluate(node.value);
        return node.op === "not" ? miniDF.B(!truth(value)) : number((node.op === "-" ? -1 : 1) * numeric(value), value.t === "float");
      }
      if (node.type === "binary") {
        var left = evaluate(node.left);
        if (node.op === "and") return truth(left) ? evaluate(node.right) : left;
        if (node.op === "or") return truth(left) ? left : evaluate(node.right);
        return binary(node.op, left, evaluate(node.right));
      }
      if (node.type === "index") return readIndex(evaluate(node.object), evaluate(node.index));
      if (node.type === "attr") {
        var object = evaluate(node.object);
        if (object instanceof miniDF.Frame) {
          if (node.name === "index") return seq(object.index.slice());
          if (node.name === "columns") return seq(object.columnLabels());
          if (node.name === "shape") return seq([miniDF.I(object.nrows()), miniDF.I(object.ncols())], "tuple");
          if (node.name === "dtypes") return miniDF.S(miniDF.dtypesText(object));
        }
        if (object.t === "module" && object.name === "numpy" && node.name === "nan") return miniDF.nan();
        fail("SubsetError: attribute '" + node.name + "' is not supported.");
      }
      if (node.type === "call") return call(node);
      fail("SubsetError: unsupported expression.");
    }
    function call(node) {
      var args = node.args.map(evaluate); var kwargs = Object.create(null);
      Object.keys(node.kwargs).forEach(function (key) { kwargs[key] = evaluate(node.kwargs[key]); });
      function signature(minimum, maximum, allowed) {
        if (args.length < minimum || args.length > maximum || Object.keys(kwargs).some(function (key) { return allowed.indexOf(key) < 0; })) fail("SubsetError: unsupported arguments to this call.");
      }
      var target = node.target;
      if (target.type === "name") {
        var name = target.name;
        if (name === "print") {
          signature(0, 10, []);
          var text = args.map(display).join(" ");
          outputSize += text.length + 1;
          if (outputSize > 20000) fail("LimitError: output is limited to 20,000 characters.");
          output.push(text); return miniDF.NONE;
        }
        if (name === "len") {
          signature(1, 1, []);
          return miniDF.I(args[0] instanceof miniDF.Frame ? args[0].nrows() : args[0].t === "str" ? args[0].v.length : args[0].t === "dict" ? args[0].keys.length : collection(args[0]).length);
        }
        if (name === "range") {
          signature(1, 3, []);
          var start = args.length > 1 ? numeric(args[0]) : 0;
          var stop = numeric(args[args.length > 1 ? 1 : 0]); var step = args.length === 3 ? numeric(args[2]) : 1;
          if (![start, stop, step].every(Number.isSafeInteger) || step === 0) fail("ValueError: range needs integers and a nonzero step.");
          var count = Math.max(0, Math.ceil((stop - start) / step));
          if (count > 1000) fail("LimitError: range is limited to 1,000 items.");
          return seq(Array.from({ length: count }, function (unusedValue, offset) { return miniDF.I(start + offset * step); }));
        }
        if (name === "list") { signature(0, 1, []); return seq(args.length ? collection(args[0]).slice() : []); }
        if (name === "zip") {
          signature(1, 10, []);
          var lists = args.map(collection); var size = Math.min.apply(null, lists.map(function (items) { return items.length; }));
          return seq(Array.from({ length: size }, function (unusedValue, offset) { return seq(lists.map(function (items) { return items[offset]; }), "tuple"); }));
        }
        if (name === "int" || name === "float" || name === "str") {
          signature(1, 1, []);
          if (name === "str") return miniDF.S(display(args[0]));
          var raw = args[0].t === "str" ? args[0].v.trim() : numeric(args[0]);
          if (raw === "" || (name === "int" && args[0].t === "str" && !/^[+-]?\d+$/.test(raw))) fail("ValueError: invalid number.");
          return number(name === "int" ? Math.trunc(Number(raw)) : Number(raw), name === "float");
        }
        fail("SubsetError: function '" + name + "' is not supported. input(), def and external packages are unavailable.");
      }
      if (target.type !== "attr") fail("SubsetError: only named calls are supported.");
      var object = evaluate(target.object); var method = target.name;
      if (object.t === "module") {
        if (object.name === "pandas" && method === "DataFrame") {
          signature(0, 1, ["data", "index", "columns"]);
          if (args.length && kwargs.data) fail("TypeError: data supplied twice.");
          var data = args[0] || kwargs.data; var index = kwargs.index || null; var columns = kwargs.columns || null; var result;
          if ((index && collection(index).length > 40) || (columns && collection(columns).length > 12)) fail("LimitError: DataFrames are limited to 40 rows and 12 columns.");
          if (data) bounded(data);
          if (index && collection(index).length > 40 || columns && collection(columns).length > 12) fail("LimitError: DataFrames are limited to 40 rows and 12 columns.");
          if (data) bounded(data);
          if (!data) {
            var rowLabels = index ? collection(index).slice() : [];
            var colLabels = columns ? collection(columns) : [];
            if (!rowLabels.concat(colLabels).every(miniDF.isScalar)) fail("SubsetError: row and column labels must be scalars.");
            return frameLimit(new miniDF.Frame(colLabels.map(function (label) { return { label: label, dtype: "object", values: rowLabels.map(function () { return miniDF.nan(); }) }; }), rowLabels));
          }
          if (data instanceof miniDF.Frame) { if (index || columns) fail("SubsetError: relabelling a copied DataFrame is not supported."); return data.clone(); }
          if (data.t === "array") result = miniDF.fromArray(seq(data.rows.map(function (row) { return seq(row); })), index, columns);
          else if (data.t === "dict" && data.vals.some(function (value) { return value.t === "series"; })) {
            if (index) fail("SubsetError: custom index with a dictionary of Series is not supported.");
            if (!data.vals.every(function (value) { return value.t === "series"; })) fail("SubsetError: do not mix Series and lists.");
            result = miniDF.fromSeriesDict({ t: "dict", keys: data.keys, vals: data.vals.map(function (value) { return seq(value.values); }) }, columns);
          } else if (data.t === "dict") result = miniDF.fromDict(data, index, columns);
          else if (miniDF.isSeq(data) && data.items.length && data.items.every(function (value) { return value.t === "dict"; })) result = miniDF.fromRecords(data, columns, index);
          else result = miniDF.fromList(data, index, columns);
          return frameLimit(result.frame);
        }
        if (object.name === "pandas" && method === "Series") {
          signature(1, 1, []);
          var values = collection(args[0]).slice();
          return { t: "series", values: values, index: values.map(function (unusedValue, offset) { return miniDF.I(offset); }) };
        }
        if (object.name === "pandas" && method === "concat") {
          signature(1, 1, ["ignore_index"]);
          if (!kwargs.ignore_index || kwargs.ignore_index.t !== "bool" || !kwargs.ignore_index.v) fail("SubsetError: concat requires ignore_index=True.");
          var frames = collection(args[0]);
          if (frames.length !== 2 || !frames.every(function (value) { return value instanceof miniDF.Frame; })) fail("SubsetError: concat requires two DataFrames.");
          return frameLimit(miniDF.concat(frames[0], frames[1]));
        }
        if (object.name === "numpy" && method === "array") { signature(1, 1, []); var array = miniDF.npArray(args[0]); array.t = "array"; return array; }
        fail("SubsetError: " + object.name + "." + method + " is not implemented.");
      }
      if (object instanceof miniDF.Frame && method === "drop") {
        signature(0, 1, ["labels", "axis", "columns", "index"]);
        if (args.length && kwargs.labels) fail("TypeError: labels supplied twice.");
        var labels = kwargs.columns || kwargs.index || kwargs.labels || args[0];
        if (!labels) fail("TypeError: drop requires labels.");
        var axis = kwargs.axis ? numeric(kwargs.axis) : 0;
        if (axis !== 0 && axis !== 1) fail("ValueError: axis must be 0 or 1.");
        if (kwargs.columns && (kwargs.index || kwargs.labels || args.length)) fail("SubsetError: drop one axis at a time.");
        var dropLabels = miniDF.isSeq(labels) ? labels.items : [labels];
        return kwargs.columns || axis === 1 ? miniDF.dropColumns(object, dropLabels) : miniDF.dropRows(object, dropLabels);
      }
      if (object.t === "list" && method === "append") { signature(1, 1, []); if (object.items.length >= 1000) fail("LimitError: list is full."); object.items.push(args[0]); return miniDF.NONE; }
      fail("SubsetError: method '" + method + "' is not supported.");
    }
    function assign(target, value) {
      if (target.type === "name") { env[target.name] = value; return; }
      if (target.type === "sequence" && miniDF.isSeq(value)) {
        if (target.items.length !== value.items.length) fail("ValueError: unpacking needs matching lengths.");
        target.items.forEach(function (item, offset) { assign(item, value.items[offset]); }); return;
      }
      if (target.type !== "index") fail("SubsetError: assignment target is not supported.");
      if (target.object.type === "attr" && /^(loc|at)$/.test(target.object.name)) {
        var frameNode = target.object.object;
        if (frameNode.type !== "name") fail("SubsetError: use a named DataFrame.");
        var frame = evaluate(frameNode);
        if (!(frame instanceof miniDF.Frame)) fail("TypeError: expected a DataFrame.");
        if (target.object.name === "loc" && !frame.ncols()) fail("ValueError: cannot set a frame with no defined columns.");
        if (target.object.name === "loc" && !frame.ncols()) fail("ValueError: cannot set a frame with no defined columns.");
        var labels = evaluate(target.index);
        if (target.object.name === "loc") env[frameNode.name] = frameLimit(miniDF.locSet(frame, labels, collection(value)).frame);
        else {
          if (!miniDF.isSeq(labels) || labels.items.length !== 2) fail("TypeError: at needs a row label and column label.");
          env[frameNode.name] = frameLimit(miniDF.atSet(frame, labels.items[0], labels.items[1], value));
        }
        return;
      }
      var object = evaluate(target.object); var index = evaluate(target.index);
      if (object instanceof miniDF.Frame) {
        if (target.object.type !== "name") fail("SubsetError: use a named DataFrame.");
        if (value.t === "series" && (object.index.length !== value.index.length || object.index.some(function (label, offset) { return !miniDF.sameLabel(label, value.index[offset]); }))) fail("SubsetError: column assignment needs matching Series indexes; use an explicit list for a new frame.");
        env[target.object.name] = frameLimit(miniDF.setColumn(object, index, miniDF.isScalar(value) ? value : collection(value)));
      } else if (object.t === "list") {
        var offset = numeric(index);
        if (!Number.isInteger(offset)) fail("TypeError: list indices must be integers.");
        if (offset < 0) offset += object.items.length;
        if (offset < 0 || offset >= object.items.length) fail("IndexError: assignment index is out of range.");
        object.items[offset] = value;
      } else fail("SubsetError: only list and DataFrame item assignment is supported.");
    }
    function snapshot(item) {
      if (trace.length >= 600) return;
      var locals = Object.keys(env).filter(function (key) { return env[key].t !== "module"; }).map(function (key) { return key + " = " + display(env[key]).slice(0, 1500); }).join("\n");
      trace.push({ line: item.line, source: item.source, locals: locals.slice(0, 5000), output: output.join("\n") });
    }
    function runBlock(nodes, inLoop) {
      for (var offset = 0; offset < nodes.length; offset++) {
        var item = nodes[offset]; current = item; budget();
        if (item.type === "break" || item.type === "continue") {
          if (!inLoop) fail("SyntaxError: '" + item.type + "' outside a loop.");
          snapshot(item); return item.type;
        }
        if (item.type === "import") env[item.name] = { t: "module", name: item.module };
        else if (item.type === "assign") {
          var value = evaluate(item.expr);
          if (item.op !== "=") value = binary(item.op[0], evaluate(item.target), value);
          assign(item.target, value);
        } else if (item.type === "expression") evaluate(item.expr);
        else if (item.type === "if") {
          var condition = truth(evaluate(item.expr)); snapshot(item);
          var signal = runBlock(condition ? item.body : item.otherwise || [], inLoop);
          if (signal) return signal;
          continue;
        } else if (item.type === "for" || item.type === "while") {
          var items = item.type === "for" ? collection(evaluate(item.expr)).slice() : null; var iteration = 0;
          while (true) {
            current = item; budget();
            if (items ? iteration >= items.length : !truth(evaluate(item.expr))) break;
            if (items) env[item.name] = items[iteration++];
            snapshot(item);
            if (runBlock(item.body, true) === "break") break;
          }
          current = item;
        }
        snapshot(item);
      }
      return null;
    }
    try {
      runBlock(program(source), false);
      return { output: output.join("\n"), trace: trace, env: env, truncated: trace.length === 600 };
    } catch (error) {
      return { output: output.join("\n"), trace: trace, error: (current ? "Line " + current.line + ": " : "") + (error && error.toString ? error.toString() : String(error)), truncated: trace.length === 600 };
    }
  }
  global.VLabPython = { execute: execute };
})(window);
