/*
 * Height and weight variation: frequency-table workbench.
 *
 * The data are the height (cm) and weight (kg) of 55 men and 49 women of a
 * similar age group, collected for this experiment. Each pair below is one
 * person; names were removed and are not kept anywhere on the site.
 *
 * The script tallies a grouped frequency table for the chosen variable and
 * class interval, then works out the grouped mean, standard deviation,
 * median and mode with the usual textbook formulas, and compares them with
 * the same statistics from the raw values. Nothing the student types is
 * stored or sent anywhere: it stays in this page.
 */
(function () {
  "use strict";

  var V = window.VLab;
  var $ = function (id) { return document.getElementById(id); };

  /* [height cm, weight kg] for each person */
  var MALE = [[162.5, 51], [171, 52], [165, 54], [167.6, 54], [170.7, 54], [160, 55], [172.7, 57], [172.7, 58], [175, 58], [158, 59], [163, 60], [165.1, 60], [167.6, 60], [170.1, 60], [172.7, 60], [162, 62], [168, 62], [168, 62], [172.7, 62], [159, 63], [175, 63], [167.6, 64], [170.1, 64], [168, 65], [170, 65], [177.8, 65], [180.3, 65], [182.8, 65], [185, 65], [185.4, 65], [162.5, 66], [160, 67], [167, 67], [185.4, 67], [186, 68], [171, 69], [177.8, 69], [172.7, 69.5], [175.2, 70], [182.8, 70], [174, 74], [177, 74], [175.2, 75], [177.8, 75], [182.8, 75], [174, 76], [172, 78], [180, 78], [180.3, 78], [171, 79], [180.3, 79], [172, 80], [175.2, 80], [183, 83], [175, 85]];
  var FEMALE = [[152, 40], [152.4, 42], [152.4, 43], [152.4, 43], [154.9, 43], [158, 43], [154, 44], [155, 45], [160, 45], [160, 46], [149.8, 47], [162.5, 47], [166, 47], [157.4, 48], [159, 49], [149.8, 50], [152.4, 50], [160, 50], [162, 51], [152.4, 52], [157.4, 52], [158, 52], [164, 52], [165.1, 52], [152.4, 53], [163, 53], [167.6, 53], [157, 55], [160, 55], [165, 55], [165.1, 55], [166, 55], [152.4, 57], [160, 57], [162.5, 57], [162.5, 57], [152.4, 58], [162, 59], [162.5, 59], [167.6, 59], [159, 65], [167.6, 66], [167.6, 69], [170.1, 69], [160, 70], [170, 70], [173, 71], [158, 72], [152, 77]];

  var VARS = {
    height: { index: 0, name: "Height", unit: "cm", min: 50, max: 250 },
    weight: { index: 1, name: "Weight", unit: "kg", min: 10, max: 250 }
  };
  var SEXES = {
    male: { name: "Men", noun: "men", rows: MALE },
    female: { name: "Women", noun: "women", rows: FEMALE }
  };

  var histPlot = null;
  var scatterPlot = null;
  var lastRows = null;

  /* ---------- Statistics (no DOM) ---------- */
  function values(sex, variable) {
    var i = VARS[variable].index;
    return SEXES[sex].rows.map(function (r) { return r[i]; });
  }

  function mean(a) {
    return a.reduce(function (s, v) { return s + v; }, 0) / a.length;
  }

  function sd(a, sample) {
    var m = mean(a);
    var ss = a.reduce(function (s, v) { return s + (v - m) * (v - m); }, 0);
    return Math.sqrt(ss / (a.length - (sample ? 1 : 0)));
  }

  function median(a) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    var n = s.length;
    return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
  }

  function pearson(x, y) {
    var mx = mean(x);
    var my = mean(y);
    var sxy = 0;
    var sxx = 0;
    var syy = 0;
    for (var i = 0; i < x.length; i++) {
      sxy += (x[i] - mx) * (y[i] - my);
      sxx += (x[i] - mx) * (x[i] - mx);
      syy += (y[i] - my) * (y[i] - my);
    }
    return sxy / Math.sqrt(sxx * syy);
  }

  /*
   * Tally values into classes of width w starting at `start`.
   * boundary "upper": a value equal to a class limit goes to the class that
   * starts there, [a, b); the top class is closed so the maximum is counted.
   * boundary "lower": it goes to the class that ends there, (a, b]; the first
   * class is closed so the minimum is counted.
   */
  function tally(data, start, w, boundary) {
    var max = Math.max.apply(null, data);
    var k = Math.max(1, Math.ceil((max - start) / w - 1e-9));
    var f = [];
    for (var j = 0; j < k; j++) f.push(0);
    data.forEach(function (x) {
      var pos = (x - start) / w;
      var i = boundary === "lower" ? Math.ceil(pos - 1e-9) - 1 : Math.floor(pos + 1e-9);
      i = Math.min(k - 1, Math.max(0, i));
      f[i] += 1;
    });
    return f;
  }

  function grouped(data, start, w, boundary) {
    var f = tally(data, start, w, boundary);
    var n = data.length;
    var rows = [];
    var cf = 0;
    var sumFx = 0;
    f.forEach(function (fi, i) {
      var lo = start + i * w;
      var xi = lo + w / 2;
      cf += fi;
      sumFx += fi * xi;
      rows.push({ lo: lo, hi: lo + w, xi: xi, f: fi, cf: cf, fx: fi * xi });
    });
    var m = sumFx / n;
    var sumFd2 = 0;
    rows.forEach(function (r) {
      r.d = r.xi - m;
      r.fd2 = r.f * r.d * r.d;
      sumFd2 += r.fd2;
    });

    // Median: L + ((N/2 - cf before) / f) * w for the first class with cf >= N/2.
    var med = NaN;
    var medClass = -1;
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].cf >= n / 2) {
        var before = i ? rows[i - 1].cf : 0;
        med = rows[i].lo + ((n / 2 - before) / rows[i].f) * w;
        medClass = i;
        break;
      }
    }

    // Mode: L + (f1 - f0) / (2 f1 - f0 - f2) * w for the (first) modal class.
    var top = Math.max.apply(null, f);
    var modal = f.indexOf(top);
    var modalCount = f.filter(function (v) { return v === top; }).length;
    var f0 = modal > 0 ? f[modal - 1] : 0;
    var f2 = modal < f.length - 1 ? f[modal + 1] : 0;
    var den = 2 * top - f0 - f2;
    var mode = rows[modal].lo + (den > 0 ? ((top - f0) / den) * w : w / 2);

    return {
      rows: rows,
      n: n,
      sumFx: sumFx,
      sumFd2: sumFd2,
      mean: m,
      sdPop: Math.sqrt(sumFd2 / n),
      sdSample: n > 1 ? Math.sqrt(sumFd2 / (n - 1)) : NaN,
      median: med,
      medClass: medClass,
      mode: mode,
      modal: modal,
      modalCount: modalCount,
      empty: f.filter(function (v) { return v === 0; }).length
    };
  }

  function normalPdf(x, m, s) {
    var z = (x - m) / s;
    return Math.exp(-0.5 * z * z) / (s * Math.sqrt(2 * Math.PI));
  }

  /* ---------- Rendering ---------- */
  function num(v, d) {
    if (!Number.isFinite(v)) return "–";
    return V.fmt(Number(v.toFixed(d)), 8);
  }

  function setStatus(message, tone) {
    var s = $("status");
    s.textContent = message || "";
    if (tone) s.setAttribute("data-tone", tone);
    else s.removeAttribute("data-tone");
  }

  function classLabel(r, boundary, last, first) {
    var a = num(r.lo, 2);
    var b = num(r.hi, 2);
    if (boundary === "lower") return (first ? "[" : "(") + a + ", " + b + "]";
    return "[" + a + ", " + b + (last ? "]" : ")");
  }

  function renderTable(g, boundary, unit) {
    var body = $("table-body");
    body.textContent = "";
    g.rows.forEach(function (r, i) {
      var tr = document.createElement("tr");
      if (i === g.medClass) tr.className = "is-median";
      var cells = [
        classLabel(r, boundary, i === g.rows.length - 1, i === 0),
        num(r.xi, 2), String(r.f), String(r.cf), num(r.fx, 2), num(r.d, 2), num(r.fd2, 2)
      ];
      cells.forEach(function (c, j) {
        var td = document.createElement("td");
        td.textContent = c;
        if (j === 0) td.className = "t-left";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
    var total = document.createElement("tr");
    total.className = "is-final";
    ["Total", "", String(g.n), "", num(g.sumFx, 2), "", num(g.sumFd2, 2)].forEach(function (c, j) {
      var td = document.createElement(j === 0 ? "th" : "td");
      if (j === 0) { td.scope = "row"; td.className = "t-left"; }
      td.textContent = c;
      total.appendChild(td);
    });
    body.appendChild(total);
    $("table-unit").textContent = unit;
  }

  function emptyTable() {
    $("table-body").innerHTML = '<tr><td colspan="7" class="t-left"><span class="field__hint">Tally the data to fill the frequency table.</span></td></tr>';
  }

  function histogramSeries(g, w) {
    var pts = [[g.rows[0].lo, 0]];
    g.rows.forEach(function (r) { pts.push([r.lo, r.f]); });
    pts.push([g.rows[g.rows.length - 1].hi, 0]);
    var poly = [[g.rows[0].xi - w, 0]];
    g.rows.forEach(function (r) { poly.push([r.xi, r.f]); });
    poly.push([g.rows[g.rows.length - 1].xi + w, 0]);
    var curve = [];
    var a = g.rows[0].lo - w;
    var b = g.rows[g.rows.length - 1].hi + w;
    for (var i = 0; i <= 120; i++) {
      var x = a + ((b - a) * i) / 120;
      curve.push([x, g.n * w * normalPdf(x, g.mean, g.sdPop)]);
    }
    return { bars: pts, poly: poly, curve: curve };
  }

  function drawHistogram(g, w, label, unit, mine) {
    var s = histogramSeries(g, w);
    var opts = {
      label: "Histogram of " + label.toLowerCase() + " with frequency polygon and normal curve",
      xLabel: label + " (" + unit + ")",
      yLabel: "Frequency (number of people)",
      y: { min: 0 },
      zero: false,
      aspect: 0.56,
      series: [
        { name: "Histogram", points: s.bars, style: "step", color: 1 },
        { name: "Frequency polygon", points: s.poly, style: "both", color: 2, radius: 3 },
        { name: "Normal curve, same mean and SD", points: s.curve, style: "line", color: 3, dashed: true, width: 1.5 }
      ],
      marks: [{ x: g.mean, y: 0, label: "Mean", color: 4 }],
      bands: []
    };
    if (mine) {
      opts.bands.push({ x1: mine.lo, x2: mine.hi, color: 4 });
      opts.marks.push({ x: mine.value, y: mine.f, label: "Your value", color: 4 });
    }
    var el = $("hist-plot");
    if (!histPlot) histPlot = V.plot(el, opts);
    else histPlot.update(opts);
  }

  function drawScatter() {
    var m = MALE.map(function (r) { return [r[0], r[1]]; });
    var f = FEMALE.map(function (r) { return [r[0], r[1]]; });
    var opts = {
      label: "Scatter plot of weight against height for men and women",
      xLabel: "Height (cm)",
      yLabel: "Weight (kg)",
      zero: false,
      aspect: 0.7,
      series: [
        { name: "Men", points: m, style: "points", color: 1, radius: 3.4 },
        { name: "Women", points: f, style: "points", color: 2, radius: 3.4, hollow: true }
      ]
    };
    scatterPlot = V.plot($("scatter-plot"), opts);
    var rm = pearson(MALE.map(function (r) { return r[0]; }), MALE.map(function (r) { return r[1]; }));
    var rf = pearson(FEMALE.map(function (r) { return r[0]; }), FEMALE.map(function (r) { return r[1]; }));
    var all = MALE.concat(FEMALE);
    var ra = pearson(all.map(function (r) { return r[0]; }), all.map(function (r) { return r[1]; }));
    $("r-male").textContent = num(rm, 3);
    $("r-female").textContent = num(rf, 3);
    $("r-all").textContent = num(ra, 3);
  }

  function skewWords(sk) {
    var a = Math.abs(sk);
    if (a < 0.2) return "approximately symmetrical";
    var side = sk > 0 ? "right (positively) skewed, with a longer tail of larger values" : "left (negatively) skewed, with a longer tail of smaller values";
    return (a < 0.5 ? "slightly " : "clearly ") + side;
  }

  function interpret(sex, variable, g, raw, k) {
    var v = VARS[variable];
    var other = sex === "male" ? "female" : "male";
    var mMale = mean(values("male", variable));
    var mFemale = mean(values("female", variable));
    var sk = (3 * (raw.mean - raw.median)) / raw.sdSample;
    var peak = g.rows[g.modal];
    var parts = [];
    parts.push("The " + g.n + " values fall in " + k + " classes. Most " + SEXES[sex].noun + " lie in the middle classes and fewer at each extreme, the bell shape expected for a continuously varying trait.");
    parts.push("The tallest bar is the " + num(peak.lo, 2) + "–" + num(peak.hi, 2) + " " + v.unit + " class" + (g.modalCount > 1 ? " (shared with " + (g.modalCount - 1) + " other class" + (g.modalCount > 2 ? "es" : "") + ", so the mode is only a rough guide)" : "") + ".");
    parts.push("Mean " + num(g.mean, 2) + ", median " + num(g.median, 2) + " and mode " + num(g.mode, 2) + " " + v.unit + " are close together, and Pearson’s skewness 3(mean − median)/s from the raw values is " + num(sk, 2) + ": the distribution is " + skewWords(sk) + ".");
    parts.push("About two-thirds of a normal population lies within one SD of the mean, here " + num(g.mean - g.sdPop, 1) + " to " + num(g.mean + g.sdPop, 1) + " " + v.unit + ".");
    parts.push("The mean " + v.name.toLowerCase() + " of women is " + num((mFemale / mMale) * 100, 1) + "% of that of men in this sample" + (sex === "female" ? "" : "; switch to the " + SEXES[other].noun + "’s data to compare the two distributions") + ".");
    return parts.join(" ");
  }

  /* ---------- Reading the form ---------- */
  function readNumber(id) {
    var raw = $(id).value.trim();
    if (raw === "") return null;
    var v = Number(raw);
    return Number.isFinite(v) ? v : NaN;
  }

  function defaultStart() {
    var data = values($("sex").value, $("variable").value);
    return Math.floor(Math.min.apply(null, data));
  }

  function syncUnits() {
    var v = VARS[$("variable").value];
    Array.prototype.forEach.call(document.querySelectorAll("[data-unit]"), function (el) {
      el.textContent = v.unit;
    });
    $("width-out").textContent = $("width").value + " " + v.unit;
    $("start").value = defaultStart();
    $("start-hint").textContent = "The smallest value is " + num(Math.min.apply(null, values($("sex").value, $("variable").value)), 1) + " " + v.unit + "; the first class must start at or below it.";
    $("mine-hint").textContent = "Optional. " + v.min + " to " + v.max + " " + v.unit + ". It stays in this page: nothing you type is stored or sent anywhere.";
  }

  function run(event) {
    if (event) event.preventDefault();
    var sex = $("sex").value;
    var variable = $("variable").value;
    var v = VARS[variable];
    var data = values(sex, variable);
    var w = Number($("width").value);
    var start = readNumber("start");
    var boundary = $("boundary").value;
    var minV = Math.min.apply(null, data);

    if (start === null || Number.isNaN(start)) {
      setStatus("Enter the lower limit of the first class, for example " + Math.floor(minV) + ".", "error");
      $("start").focus();
      return;
    }
    if (start > minV) {
      setStatus("The first class starts above the smallest value (" + num(minV, 1) + " " + v.unit + "), so some people would not be counted. Lower it to " + Math.floor(minV) + " or less.", "error");
      $("start").focus();
      return;
    }
    if (minV - start >= w) {
      setStatus("The first class would be empty: start it within one class width of the smallest value (" + num(minV, 1) + " " + v.unit + ").", "error");
      $("start").focus();
      return;
    }

    var mineVal = readNumber("mine");
    if (Number.isNaN(mineVal) || (mineVal !== null && (mineVal < v.min || mineVal > v.max))) {
      setStatus("Your own " + v.name.toLowerCase() + " must be a number from " + v.min + " to " + v.max + " " + v.unit + ", or leave it blank.", "error");
      $("mine").focus();
      return;
    }

    var g = grouped(data, start, w, boundary);
    var raw = { mean: mean(data), sdPop: sd(data, false), sdSample: sd(data, true), median: median(data) };
    var k = g.rows.length;
    var label = v.name + " of " + SEXES[sex].noun;

    renderTable(g, boundary, v.unit);

    var mine = null;
    if (mineVal !== null) {
      var idx = -1;
      g.rows.forEach(function (r, i) {
        if (mineVal >= r.lo && mineVal < r.hi) idx = i;
      });
      var below = data.filter(function (x) { return x < mineVal; }).length;
      var z = (mineVal - raw.mean) / raw.sdSample;
      mine = { value: mineVal, lo: idx >= 0 ? g.rows[idx].lo : mineVal, hi: idx >= 0 ? g.rows[idx].hi : mineVal, f: idx >= 0 ? g.rows[idx].f : 0 };
      $("ro-mine").textContent = num(z, 2) + " SD";
      $("mine-text").textContent = num(mineVal, 1) + " " + v.unit + " is " + (z >= 0 ? "above" : "below") + " the mean by " + num(Math.abs(z), 2) + " standard deviations; " + below + " of the " + g.n + " " + SEXES[sex].noun + " (" + num((below / g.n) * 100, 0) + "%) have a smaller value" + (idx < 0 ? ". It lies outside the classes of this sample." : ".");
      $("mine-row").hidden = false;
    } else {
      $("ro-mine").textContent = "–";
      $("mine-row").hidden = true;
    }

    drawHistogram(g, w, label, v.unit, mine);

    $("ro-n").textContent = String(g.n);
    $("ro-k").textContent = String(k);
    $("ro-mean").innerHTML = "";
    $("ro-mean").appendChild(document.createTextNode(num(g.mean, 2)));
    var small = document.createElement("small");
    small.textContent = v.unit;
    $("ro-mean").appendChild(small);
    $("stage-note").textContent = label + ", class width " + w + " " + v.unit;

    $("sum-mean").textContent = num(g.mean, 2) + " / " + num(raw.mean, 2);
    $("sum-sdp").textContent = num(g.sdPop, 2) + " / " + num(raw.sdPop, 2);
    $("sum-sds").textContent = num(g.sdSample, 2) + " / " + num(raw.sdSample, 2);
    $("sum-median").textContent = num(g.median, 2) + " / " + num(raw.median, 2);
    $("sum-mode").textContent = num(g.mode, 2) + (g.modalCount > 1 ? " (first of " + g.modalCount + " modal classes)" : "");
    $("sum-range").textContent = num(minV, 1) + " to " + num(Math.max.apply(null, data), 1) + " (" + num(Math.max.apply(null, data) - minV, 1) + ")";
    $("sum-formula").textContent = "x̄ = Σfx / N = " + num(g.sumFx, 2) + " / " + g.n + " = " + num(g.mean, 2) + " " + v.unit;
    Array.prototype.forEach.call(document.querySelectorAll(".sum-unit"), function (el) { el.textContent = v.unit; });

    $("interpretation").textContent = interpret(sex, variable, g, raw, k);
    $("interpretation").className = "";

    // Instructive warnings about the choice of class interval.
    var sturges = 1 + 3.322 * Math.log10(g.n);
    if (k < 5) {
      setStatus("Only " + k + " classes: the classes are so wide that the shape of the distribution is hidden. Try a narrower class (about " + Math.round(sturges) + " classes suits " + g.n + " values).", "warn");
    } else if (k > 15 || g.empty > k / 4) {
      setStatus(k + " classes, " + g.empty + " of them empty: the classes are so narrow that the histogram is jagged and the mode is unreliable. Try a wider class (about " + Math.round(sturges) + " classes suits " + g.n + " values).", "warn");
    } else {
      setStatus("Tallied " + g.n + " values into " + k + " classes. Grouped mean " + num(g.mean, 2) + " " + v.unit + ", SD " + num(g.sdPop, 2) + " " + v.unit + ".", "ok");
    }

    lastRows = [["Class lower limit (" + v.unit + ")", "Class upper limit (" + v.unit + ")", "Mid-point xi", "Frequency fi", "Cumulative frequency cf", "fi*xi", "d = xi - mean", "fi*d^2"]];
    g.rows.forEach(function (r) {
      lastRows.push([r.lo, r.hi, r.xi, r.f, r.cf, +r.fx.toFixed(4), +r.d.toFixed(4), +r.fd2.toFixed(4)]);
    });
    lastRows.push(["Total", "", "", g.n, +g.sumFx.toFixed(4), "", "", +g.sumFd2.toFixed(4)]);
    lastRows.push([]);
    lastRows.push(["Grouped mean", +g.mean.toFixed(4)]);
    lastRows.push(["SD, population (sqrt(sum f d^2 / N))", +g.sdPop.toFixed(4)]);
    lastRows.push(["SD, sample (sqrt(sum f d^2 / (N - 1)))", +g.sdSample.toFixed(4)]);
    lastRows.push(["Grouped median", +g.median.toFixed(4)]);
    lastRows.push(["Grouped mode", +g.mode.toFixed(4)]);
    $("download").disabled = false;
  }

  function reset() {
    $("sex").value = "male";
    $("variable").value = "height";
    $("width").value = 4;
    V.syncRange($("width"));
    $("boundary").value = "upper";
    $("mine").value = "";
    syncUnits();
    emptyTable();
    $("hist-plot").textContent = "";
    var p = document.createElement("p");
    p.className = "sim-empty";
    p.textContent = "The histogram appears when you tally the data.";
    $("hist-plot").appendChild(p);
    $("hist-plot").classList.remove("plot");
    histPlot = null;
    ["ro-n", "ro-k", "ro-mean", "ro-mine", "sum-mean", "sum-sdp", "sum-sds", "sum-median", "sum-mode", "sum-range"].forEach(function (id) { $(id).textContent = "–"; });
    $("sum-formula").textContent = "";
    $("mine-row").hidden = true;
    $("interpretation").textContent = "Tally the data to see what the distribution shows.";
    $("interpretation").className = "sim-empty";
    $("stage-note").textContent = "No data tallied yet";
    $("download").disabled = true;
    lastRows = null;
    setStatus("Choose a data set and a class interval, then tally the data.");
  }

  /* ---------- Wiring ---------- */
  $("setup").addEventListener("submit", run);
  $("reset").addEventListener("click", reset);
  $("sex").addEventListener("change", syncUnits);
  $("variable").addEventListener("change", function () {
    $("mine").value = "";
    syncUnits();
  });
  $("width").addEventListener("input", function () {
    $("width-out").textContent = $("width").value + " " + VARS[$("variable").value].unit;
  });
  $("download").addEventListener("click", function () {
    if (!lastRows) return;
    V.downloadCSV("frequency-table-" + $("sex").value + "-" + $("variable").value + ".csv", lastRows);
  });

  drawScatter();
  reset();
})();
