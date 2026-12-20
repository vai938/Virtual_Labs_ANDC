# Experiment page template

How to convert an experiment to the V-Lab @ ANDC design. Every experiment
has two pages: a **main page** (aim, theory, procedure and so on) and a
**simulator page**. Both use the portal styles plus one shared stylesheet
and one shared script:

| File | What it is |
| --- | --- |
| `assets/css/portal.css` | Portal tokens and chrome: header, footer, breadcrumb, buttons, graph paper. Do not edit for an experiment. |
| `assets/css/experiment.css` | Everything experiments share: title block, section nav, maths, code, steps, tables, quiz, simulator shell, controls, readouts, plots. |
| `assets/js/experiment.js` | Section-nav highlighting, Copy buttons, quizzes, sliders and switches, and `window.VLab` helpers for simulators. |
| `assets/vendor/prism/prism.js` | Prism 1.29.0 (C, C++, Python, JavaScript), only on pages with code. |

Reference conversions, copy from these:

- `phySc/mpPhy/bisection/` - theory with equations, a C++ program, a worked table, an input-driven simulator with a plot and an iteration stepper.
- `phySc/electronics/malus/` - figures, symbol lists, a blank record table, a laser note, and the original full-screen bench simulator finished with the shared `assets/css/sim-bench.css`.
- `bioSc/botany/gram-staining/` - requirements, reagent steps, an expected-results table, a self-check quiz and a hands-on staining bench.

The site is plain HTML, CSS and JavaScript served by GitHub Pages. There
is no build step; keep it that way.

### Preserve the experiment

The simulator is a working virtual laboratory, not an illustrated procedure.
Read the original simulator before changing it. Preserve its apparatus,
drag-and-drop mechanics, switches, measurement controls and observable results.
Keep the improved page frame, but never replace a working bench with a sequence
of pictures or a Next button.

### Full-screen bench simulators

The bench simulators (plasmid and genomic DNA isolation, redox titration, DNA
quantification, lac operon, Malus's law, Boltzmann constant, Zener diode) keep
their original page: the title bar with the full-screen icon, the tile panel,
the apparatus markup and the script. Do not rebuild or re-lay them out.

- Styling goes in `assets/css/sim-bench.css`, which is loaded after the page's
  own stylesheet. It changes type, colour, borders and shadows only.
- Never move or resize the bench, the apparatus or the control panel: the drag
  targets depend on those positions. Size changes belong inside the
  `min-width: 1201px` block so each page's small-screen sizes stay as they are.
- GSAP and Draggable stay on the version the bench was written for (3.2.6),
  loaded with `integrity` and `crossorigin` attributes.
- The tiles link to `#aim`, `#theory`, `#procedure`, `#animation`,
  `#simulator`, `#observation`, `#result` and `#references` on the experiment
  page. Keep those ids there.
- After any change, click the full-screen icon and perform the experiment from
  the first instruction to the last.

Students must perform meaningful actions: place the specimen, choose and apply
a reagent, set a time or speed, operate the equipment and take a reading. Offer
keyboard and touch alternatives to dragging. Wrong actions need useful feedback,
and Reset must restore the initial equipment and specimen state.

Numerical experiments are different: iteration stepping is appropriate when the
student controls the function and parameters and sees the method's geometry and
observation table change. Provide run, pause and reset as well as individual steps.
Electronics benches require operating controls and meters, not just a calculator.
State explicitly when an output is an idealised or qualitative simulation.

Do not preserve a copied, unrelated protocol merely because it was in the old
script. Use the experiment's actual theory and procedure, and explain that repair
in the validation report.

---

## 1. Main page

### 1.1 Skeleton

Copy this exactly. Change only what is marked `{…}`. Paths assume the
page is three folders below the root (`dept/subject/experiment/page.html`);
adjust the number of `../` if it is not.

```html
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{Experiment} | {Subject} | V-Lab @ ANDC</title>
    <meta name="description" content="{One or two plain sentences: what the student does and what the page contains.}">
    <link rel="canonical" href="https://vai938.github.io/Virtual_Labs_ANDC/{path/to/page.html}">
    <meta name="theme-color" content="#ffffff">
    <meta property="og:type" content="article">
    <meta property="og:site_name" content="V-Lab @ ANDC">
    <meta property="og:title" content="{Experiment} | V-Lab @ ANDC">
    <meta property="og:description" content="{Same as the lede}">
    <meta property="og:url" content="https://vai938.github.io/Virtual_Labs_ANDC/{path/to/page.html}">
    <meta property="og:image" content="https://vai938.github.io/Virtual_Labs_ANDC/images/logo.png">
    <link rel="icon" href="../../../images/vlab-logo.png" type="image/png">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <!-- Pages with code blocks use the Mono + Sans URL instead:
         https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&amp;family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&amp;display=swap -->
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&amp;display=swap">
    <link rel="stylesheet" href="../../../assets/css/portal.css">
    <link rel="stylesheet" href="../../../assets/css/experiment.css">
    <script>document.documentElement.classList.add("js");</script>
    <script src="../../../assets/js/portal.js" defer></script>
    <script src="../../../assets/js/experiment.js" defer></script>
    <!-- Only if the page has a code block: -->
    <!-- <script src="../../../assets/vendor/prism/prism.js" defer></script> -->
</head>

<body>
    <a class="skip-link" href="#main">Skip to content</a>

    <!-- Site header: copy verbatim from any reference page -->
    <header class="site-header">…</header>

    <main id="main">
        <header class="xp-head graph-paper">
            <div class="wrap xp-head__inner">
                <nav class="breadcrumb" aria-label="Breadcrumb">
                    <ol>
                        <li><a href="../../../index.html">Home</a></li>
                        <li><a href="../../{subject-index}.html">{Subject}</a></li>
                        <li><span aria-current="page">{Experiment}</span></li>
                    </ol>
                </nav>
                <h1>{Experiment}</h1>
                <p class="xp-head__lede">{One sentence, what the student will do and find out.}</p>
                <div class="xp-head__actions">
                    <a class="button" href="{sim}.html">Open the simulation</a>
                    <a class="button button--quiet" href="#{theory|procedure|program}">Read the {principle|procedure|program}</a>
                </div>
                <dl class="xp-meta">
                    <div><dt>{Paper|Department}</dt><dd>{…}</dd></div>
                    <div><dt>{Method|Apparatus|Technique}</dt><dd>{…}</dd></div>
                    <div><dt>Simulation</dt><dd>{What the simulator is, in a few words}</dd></div>
                </dl>
            </div>
        </header>

        <div class="wrap xp-layout">
            <nav class="xp-toc" aria-label="On this page">
                <p class="xp-toc__title">On this page</p>
                <ol>
                    <li><a href="#aim">Aim</a></li>
                    <!-- one <li> per section, same order as the sections -->
                </ol>
                <p class="xp-toc__sim"><a class="button button--small" href="{sim}.html">Open the simulation</a></p>
            </nav>

            <article class="xp-body">
                <section class="xp-section" id="aim" aria-labelledby="aim-title">
                    <h2 id="aim-title">Aim</h2>
                    <div class="xp-prose">
                        <p class="xp-lead">{Aim, one sentence.}</p>
                    </div>
                </section>

                <!-- more sections, see 1.2 -->

                <nav class="xp-end" aria-label="Experiment navigation">
                    <a href="../../{subject-index}.html">All {subject} experiments</a>
                    <a href="{sim}.html">Open the simulation</a>
                </nav>
            </article>
        </div>
    </main>

    <!-- Full site footer: copy verbatim from any reference main page -->
    <footer class="site-footer">…</footer>
</body>

</html>
```

The site header and both footers must be copied byte for byte from a
reference page; only the relative paths change with depth. In the header
nav, "Experiments" keeps `aria-current="true"`.

### 1.2 Sections and their order

Use only the sections the original experiment has content for, in this
order. Use these ids and headings (the heading may be the variant in
brackets when that fits the subject better):

| id | Heading |
| --- | --- |
| `aim` | Aim |
| `apparatus` or `requirements` | Apparatus (physics, chemistry) / Requirements (biology) |
| `theory` | Theory (Principle) |
| `procedure` | Procedure |
| `program` | Program (computational experiments) |
| `simulation` | Simulation |
| `observations` | Observations |
| `result` | Result (or "Observations and result" when combined) |
| `precautions` | Precautions |
| `self-check` | Self-check (only if the original has questions, or the answers follow directly from the page) |
| `references` | References (only if the original had references) |

Every section uses the same pattern:

```html
<section class="xp-section" id="theory" aria-labelledby="theory-title">
    <h2 id="theory-title">Theory</h2>
    …
</section>
```

### 1.3 Wiring the section nav

- Each TOC link is `<a href="#{id}">` and must match a `section id` exactly.
- TOC text may be shorter than the heading, but list the sections in page order.
- Nothing else is needed. `experiment.js` marks the section being read with `aria-current="true"`. On screens up to 60rem the TOC becomes a sticky, horizontally scrolling bar under the header, and the active item scrolls into view.
- Always include the `xp-toc__sim` button. It is hidden on phones, where the bar has no room for it.

### 1.4 Body components

Prose: put running text, `h3` sub-headings and ordinary `ol`/`ul` inside
`<div class="xp-prose">`, which limits the line length. Components below
sit **between** prose blocks, not inside them.

| Need | Markup |
| --- | --- |
| Lead sentence | `<p class="xp-lead">` inside `.xp-prose` |
| Apparatus, reagents, short items | `<ul class="xp-list">`; add `xp-list--cols` for 6+ short items |
| Procedure or any real sequence | `<ol class="xp-steps"><li><p><strong>Short title.</strong> Detail.</p></li>…</ol>` |
| Note | `<p class="xp-note"><strong>Lead.</strong> Text.</p>` |
| Safety warning | `<p class="xp-note xp-note--warn">…</p>` |
| Symbol list after an equation | `<dl class="xp-symbols"><dt><var>I</var><sub>0</sub></dt><dd>meaning</dd>…</dl>` |
| Figure | `<figure class="xp-figure"><img src width height loading="lazy" decoding="async" alt="…"><figcaption>Figure 1. …</figcaption></figure>`; use `xp-figure--narrow` for small diagrams |
| Table | `<div class="xp-table-wrap"><table class="xp-table"><caption>…</caption>…</table></div>`; `th scope="col"`; `class="t-left"` for text columns; units go in `<span class="t-unit">μA</span>` inside the `th`; `tr.is-final` highlights a final row; `xp-table--blank` for an empty record sheet |
| Simulation entry | `.xp-launch` block, see 1.6 |
| References | `<ol class="xp-refs"><li><span>…</span></li></ol>` |

External links open in a new tab and say so:

```html
<a href="https://…" target="_blank" rel="noopener noreferrer">Title<span class="visually-hidden"> (opens in a new tab)</span></a>
```

Images: keep the original image files, give every image `width`, `height`,
`loading="lazy"`, `decoding="async"` and a real `alt` that describes what
the figure shows. Number figures and refer to them in the text.

### 1.5 Maths

No MathJax or KaTeX is used anywhere. Write maths in HTML:

- Variables in `<var>`: `<var>x</var>`. Function names, units and numbers stay upright: `cos`, `sin`, `m s<sup>−1</sup>`.
- Use real characters: minus `−` (U+2212), `×`, `·`, `≤`, `≥`, `≈`, `∝`, `⇒`, Greek letters, `°`. Never a hyphen as a minus.
- Short inline expressions that must not wrap: `<span class="m"><var>x</var><sup>3</sup> + 4<var>x</var> = 0</span>`.
- Display equations are numbered, with a spoken label:

```html
<div class="xp-eq" role="math" aria-label="c equals a plus b over 2">
    <span class="xp-eq__body"><var>c</var> = <span class="frac"><span><var>a</var> + <var>b</var></span><span>2</span></span></span>
    <span class="xp-eq__tag">(2)</span>
</div>
```

- `.frac` is a stacked fraction: first child is the numerator, second the denominator. Nesting works but keep it shallow.
- Refer to equations as "equation (2)".

### 1.6 Simulation entry

```html
<section class="xp-section" id="simulation" aria-labelledby="simulation-title">
    <h2 id="simulation-title">Simulation</h2>
    <div class="xp-launch">
        <div class="xp-launch__art graph-paper" aria-hidden="true">
            <svg viewBox="0 0 96 72" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{simple line glyph of the apparatus}</svg>
        </div>
        <div class="xp-launch__body">
            <h3>{Name of the simulator}</h3>
            <p>{One sentence.}</p>
            <ul>
                <li>{What you can change}</li>
                <li>{What you see}</li>
                <li>{What you get: table, graph, CSV}</li>
            </ul>
            <a class="button" href="{sim}.html">Open the simulation</a>
        </div>
    </div>
</section>
```

The glyph is a few strokes in `currentColor`, about 96 × 72. No images, no colour.

### 1.7 Code

```html
<figure class="xp-code">
    <figcaption class="xp-code__bar">
        <span class="xp-code__name">bisection.cpp</span>
        <button class="xp-code__copy" type="button">Copy</button>
    </figcaption>
<pre><code class="language-cpp">…escaped code…</code></pre>
</figure>
```

- Start `<pre>` at column 0 so the code has no stray indent.
- Escape `<`, `>` and `&` in the code.
- Classes: `language-c`, `language-cpp`, `language-python`, `language-javascript`. For other languages leave the class off; the block still renders, just without colours.
- Load `assets/vendor/prism/prism.js` with `defer`. There is no Prism theme file: the token colours are in `experiment.css`.
- Program output goes in `<pre class="xp-output">`. Inline code is plain `<code>`.
- Fix real bugs in the program (wrong comments, infinite loops, unused headers) and say what the program prints, but keep the algorithm the original taught.

### 1.8 Self-check

```html
<form class="xp-quiz" novalidate>
    <fieldset class="xp-quiz__q" data-answer="b">
        <legend>1. Question?</legend>
        <label class="xp-quiz__opt"><input type="radio" name="q1" value="a"> Option</label>
        <label class="xp-quiz__opt"><input type="radio" name="q1" value="b"> Correct option</label>
        <label class="xp-quiz__opt"><input type="radio" name="q1" value="c"> Option</label>
        <p class="xp-quiz__why" hidden>Why the answer is right.</p>
    </fieldset>
    …
    <div class="xp-quiz__actions">
        <button class="button" type="submit">Check answers</button>
        <button class="button button--quiet" type="reset">Clear</button>
        <p class="xp-quiz__score" aria-live="polite"></p>
    </div>
</form>
```

`data-answer` holds the correct `value`. Each question needs a unique `name`.
`experiment.js` does the rest.

---

## 2. Simulator page

### 2.1 Skeleton

`<head>` is the same as the main page except: no Open Graph tags,
the title is `{Experiment} simulation | V-Lab @ ANDC`, and it loads the
page's own files last:

```html
    <link rel="stylesheet" href="../../../assets/css/portal.css">
    <link rel="stylesheet" href="../../../assets/css/experiment.css">
    <link rel="stylesheet" href="css/{name}-sim.css">   <!-- only if needed -->
    <script>document.documentElement.classList.add("js");</script>
    <script src="../../../assets/js/portal.js" defer></script>
    <script src="../../../assets/js/experiment.js" defer></script>
    <script src="js/{name}-sim.js" defer></script>
```

Body:

```html
<body>
    <a class="skip-link" href="#main">Skip to content</a>
    <header class="site-header">…same as the main page…</header>

    <main id="main">
        <header class="sim-head">
            <div class="wrap sim-head__inner">
                <nav class="breadcrumb" aria-label="Breadcrumb">
                    <ol>
                        <li><a href="../../../index.html">Home</a></li>
                        <li><a href="../../{subject-index}.html">{Subject}</a></li>
                        <li><a href="{main}.html">{Experiment}</a></li>
                        <li><span aria-current="page">Simulation</span></li>
                    </ol>
                </nav>
                <div class="sim-head__row">
                    <div>
                        <h1>{Simulator name}</h1>
                        <p class="sim-head__sub">{One sentence: what to do.}</p>
                    </div>
                    <div class="sim-head__links">
                        <a class="button button--quiet button--small" href="{main}.html#theory">Theory</a>
                        <a class="button button--quiet button--small" href="{main}.html#procedure">Procedure</a>
                    </div>
                </div>
            </div>
        </header>

        <div class="wrap sim">
            <section class="sim__stage" aria-labelledby="stage-title">
                <div class="sim__stage-bar">
                    <h2 class="sim__stage-title" id="stage-title">{Stage name}</h2>
                    <span>{short live state, or a .segmented--inline view switch}</span>
                </div>
                <div class="sim__canvas graph-paper">
                    {the apparatus SVG, canvas or VLab.plot container}
                </div>
                <dl class="readouts" aria-live="polite">
                    <div class="readout"><dt>{Quantity <var>x</var>}</dt><dd id="ro-x">–</dd></div>
                    <div class="readout readout--key"><dt>{Main output}</dt><dd id="ro-y">0<small>μA</small></dd></div>
                </dl>
            </section>

            <aside class="sim__panel" aria-labelledby="panel-title">
                <div class="sim__panel-head">
                    <h2 id="panel-title">Controls</h2>
                    <p>{One or two sentences of instructions.}</p>
                </div>
                <div class="sim__panel-body">   <!-- or <form class="sim__panel-body" novalidate> -->
                    {fields, see 2.3}
                    <p class="sim-status" id="status" role="status"></p>
                    <div class="sim__actions">
                        <button class="button" type="submit">{Run}</button>
                        <button class="button button--quiet" type="button" id="reset">Reset</button>
                    </div>
                </div>
            </aside>

            <div class="sim__results">
                <section class="sim-block" aria-labelledby="obs-title">
                    <div class="sim-block__head">
                        <h2 id="obs-title">Observations</h2>
                        <div class="sim__actions">
                            <button class="button button--quiet button--small" type="button" id="download" disabled>Download CSV</button>
                        </div>
                    </div>
                    <div class="xp-table-wrap"><table class="xp-table">…<tbody id="table-body"></tbody></table></div>
                </section>
                <!-- graphs: <div class="sim-grid-2"> with two figures -->
            </div>
        </div>
    </main>

    <footer class="site-footer site-footer--slim">
        <div class="wrap">
            <div class="site-footer__base">
                <p>&copy; 2026 V-Lab @ ANDC, Acharya Narendra Dev College, University of Delhi.</p>
                <p><a href="{main}.html">Back to the experiment</a></p>
            </div>
        </div>
    </footer>
</body>
```

Layout is automatic: on wide screens the stage and results share the left
column and the panel sticks on the right; at 64rem and below everything
stacks as stage, panel, results.

### 2.2 Stage

- Draw apparatus as inline SVG with `role="img"` and a `<desc>`. Use the palette tokens (`var(--ink)`, `var(--petrol)`, `var(--series-*)`) or close neutrals. Put drawing styles in `css/{name}-sim.css`.
- Labels that sit over an SVG may be HTML positioned with a custom property: `style="--x: 42%"`. This is the only inline style allowed in markup.
- `.readouts` shows live values. Mark the main output `readout--key`; use `readout--small` for long values and `readout--text` for sentences. Put units in `<small>`.
- For stepping through iterations, use the `.stepper` pattern from the bisection simulator: previous and next `.icon-button`s, a `.range`, and an `output.stepper__label`.

### 2.3 Controls

Every control has a visible label, its unit and its range.

```html
<!-- Slider with live value, scale and hint -->
<div class="field">
    <label class="field__label" for="pol">Polariser axis <output class="field__value" id="pol-out" for="pol">40°</output></label>
    <input class="range" type="range" id="pol" min="0" max="180" step="5" value="40" aria-describedby="pol-hint">
    <div class="range-scale" aria-hidden="true"><span>0°</span><span>90°</span><span>180°</span></div>
    <p class="field__hint" id="pol-hint">Set once at the start.</p>
</div>

<!-- Number with unit -->
<div class="field">
    <label class="field__label" for="v">Voltage</label>
    <div class="input-unit"><input class="input" id="v" type="number" min="0" max="30" step="0.1" inputmode="decimal" value="5"><span>V</span></div>
    <p class="field__hint">0 to 30 V</p>
</div>

<!-- Side by side: .field-row (2 columns) or .field-row--4 -->
<div class="field-row">…two .field…</div>

<!-- Select -->
<select class="select" id="example">…</select>

<!-- Segmented choice -->
<fieldset class="segmented">
    <legend class="visually-hidden">Type of equation</legend>
    <label><input type="radio" name="mode" value="poly" checked><span>Polynomial</span></label>
    <label><input type="radio" name="mode" value="fn"><span>Any function</span></label>
</fieldset>

<!-- On/off -->
<button class="switch" type="button" role="switch" aria-checked="true" id="laser">
    Laser <span class="switch__track" aria-hidden="true"></span>
</button>

<!-- Checkbox -->
<label class="check"><input type="checkbox" id="noise"> Add detector noise (about 1%)</label>

<!-- Group separator -->
<hr class="divider">
```

- Update the `<output>` text in your `input` handler.
- If you set a range's value from script, call `VLab.syncRange(input)` so the filled track follows.
- Switches toggle themselves; listen for `switch-change` (`event.detail.checked`).
- Fine-step buttons go in `.sim__actions` as `button--quiet button--small`.
- `.sim-status` messages: set `data-tone="ok" | "warn" | "error"` or remove it. Messages say what happened and what to do next.
- Hide things with the `hidden` attribute; `experiment.css` makes `[hidden]` always win.

### 2.4 Results

- Observation tables use `.xp-table`, numbered `S. no.` first, units in `.t-unit`. Show an empty-state row (`<td colspan class="t-left"><span class="field__hint">…</span></td>`) until there is data.
- Summaries use `<dl class="readouts readouts--boxed">`.
- Graphs: `VLab.plot`. Put each in a `figure` with `figcaption class="plot__caption"`, two side by side in `.sim-grid-2`. Show `<p class="sim-empty">…</p>` in the container until there is data.
- Offer **Download CSV** whenever there is a table of readings.

### 2.5 `window.VLab`

| Call | Use |
| --- | --- |
| `VLab.compile(source, ["x"])` | Parses a maths expression into a function. Supports `+ − * / ^`, implicit multiplication (`2x`, `x sin(x)`), `|x|`, `pi`, `e`, sin cos tan asin acos atan sinh cosh tanh exp ln log (base 10) log10 log2 sqrt cbrt abs floor ceil sign. Throws `SyntaxError` with a readable message. **Never use `eval` or `new Function`.** |
| `VLab.plot(el, opts)` | Responsive SVG chart. Returns `{ update(opts) }`. Options: `label` (accessible name), `xLabel`, `yLabel`, `x`/`y` `{min, max}`, `aspect`, `zero`, `series: [{ name, points: [[x, y], …], style: "line" \| "points" \| "both" \| "step", color: 1–4 \| "muted", dashed, width, radius, hollow }]`, `marks: [{ x, y, label, color }]`, `bands: [{ x1, x2, color }]`. Lines break at `NaN` and at poles. A legend appears when two or more series have names. |
| `VLab.fmt(n, digits)` | Formats a number: true minus sign, trailing zeros trimmed, `1.2 × 10⁻⁷` for very small or large values. |
| `VLab.downloadCSV(filename, rows)` | `rows` is an array of arrays; the first row is the header. Quotes embedded delimiters and protects user-entered text against spreadsheet formulas without changing numeric values. |
| `VLab.syncRange(input)` | Refresh a `.range` track after setting its value from script. |
| `VLab.prefersReducedMotion()` | `true` when the user asked for reduced motion. Skip animations (jump to the end state) when it is. |

Write the simulator script as one IIFE with `"use strict"`, `var V = window.VLab`,
and plain DOM code. Keep the physics or chemistry in small named functions
separate from rendering, as in `malus.js` and `bisection-sim.js`.

### 2.6 Replacing old libraries

| Found in the old page | Replace with |
| --- | --- |
| Plotly | `VLab.plot` |
| GSAP and Draggable | Keep when they power working apparatus. Pin an exact version; self-host with its licence or use CDN scripts with verified SRI and `crossorigin="anonymous"`. Native pointer controls are also suitable if they preserve the interaction. Honour reduced motion. |
| video.js and empty "Animation" sections | Remove. If a real video file exists, a native `<video controls>` in an `.xp-figure` |
| CodeMirror, chart.js or anything from a CDN with `@latest` | Remove, or self-host a pinned version under `assets/vendor/{lib}/` with its licence header |
| Bootstrap, jQuery, Font Awesome, old per-page CSS | Remove; the shared CSS covers it |
| Screenshots of tables or formulas | Real HTML tables and HTML maths |
| Digital-7 or other novelty fonts | IBM Plex Sans with `font-variant-numeric: tabular-nums` (already on readouts and tables) |

Delete files the converted pages no longer use (old CSS, fonts, unused
images) with `git rm`, after checking that nothing else in the repo links
to them by the same path.

---

## 3. Per-experiment checklist

Content

- [ ] Every original section with real content is kept; empty ones are removed.
- [ ] Typos, grammar and scientific errors fixed (sign errors, wrong maxima, wrong formulas, mismatched figure numbers). Nothing invented: no new data, claims, authors or references.
- [ ] If the page was copied from another experiment, rewrite it from standard textbook content for the right experiment, and leave References out unless the original had real ones.
- [ ] References are only the ones the original had, made specific (title, source, working link).
- [ ] Safety notes where the apparatus needs them (lasers, flames, mains, acids).
- [ ] Headings and buttons in sentence case. UK spelling as used in the reference pages (colour, polarise, analyse).

Links

- [ ] Breadcrumbs: main page Home / Subject / Experiment; simulator Home / Subject / Experiment / Simulation.
- [ ] Every TOC `href="#id"` matches a section; every `aria-labelledby`, `aria-describedby` and `for` points to an existing id.
- [ ] Main ↔ simulator links work both ways; subject index link and name are right (update the subject page only if needed).
- [ ] No 404s for CSS, JS or images. External links open in a new tab with the hidden "(opens in a new tab)" text.

Simulator correctness

- [ ] Original apparatus and meaningful interactions are preserved or repaired, not replaced by a slideshow.
- [ ] Students can perform the protocol with both pointer/touch and keyboard controls, including a wrong-action path.
- [ ] Equipment settings affect the experiment; observations reflect the specimen's current state, not a prerecorded result.
- [ ] Read the old script line by line. Fix logic bugs (wrong sign tests, arrays never cleared, wrong units, off-by-one, divide by zero, NaN shown to the user).
- [ ] Check outputs against hand or Python calculations for at least three cases, including an edge case. Write the numbers in your report.
- [ ] Invalid input gives a clear status message, never a broken table or a console error.
- [ ] Reset returns to the initial state.
- [ ] No console errors.

Layout and access

- [ ] 1280px and 390px: nothing overflows horizontally (`document.documentElement.scrollWidth <= clientWidth`), tables scroll inside `.xp-table-wrap`, the TOC bar works on phones.
- [ ] Keyboard: every control reachable with Tab, sliders move with arrow keys, the focus ring is visible, nothing is a click-only `div`.
- [ ] Reduced motion: animations jump to the end state; nothing essential depends on motion.
- [ ] Images have `alt`, SVG drawings have `role="img"` and `<desc>`, live values are in an `aria-live` region.

---

## 4. Do not

- Do not add inline `style` attributes, except a single custom property such as `style="--x: 40%"` on positioned labels, or colours that script sets at runtime.
- Do not add colours outside the tokens in `portal.css` and `experiment.css` (`--petrol`, `--ink`, `--series-1…4`, `--ok`, `--warn`, `--error` and their tints). No gradients, glass, glow, dark sections or drop shadows beyond `--shadow`.
- Do not change `portal.css`, `experiment.css` or `experiment.js` for one experiment. Page-specific drawing styles go in `css/{name}-sim.css`. If something shared is genuinely missing, add it to `experiment.css` and this guide together.
- Do not use cards for prose. Sections are separated by hairline rules, lists are hairline lists.
- Do not use all caps labels, emoji, icons in headings or arrows in button text.
- Do not load anything from a CDN with `@latest`, and do not add analytics, trackers or third-party embeds.
- Do not use `eval`, `new Function` or `innerHTML` with user input.
- Do not invent content, data, results or references.
- Do not rename experiment folders or page files; other pages and search engines link to them.

---

## 5. Testing locally

The site expects to live under `/Virtual_Labs_ANDC/`. Serve the parent of a
symlink so the paths match GitHub Pages:

```sh
mkdir -p /tmp/vlab-site
ln -s "$PWD" /tmp/vlab-site/Virtual_Labs_ANDC
python3 -m http.server 5121 --bind 127.0.0.1 --directory /tmp/vlab-site
# open http://127.0.0.1:5121/Virtual_Labs_ANDC/
```

For a true 390px check without resizing the browser window, open a small
harness page next to the symlink:

```html
<!-- /tmp/vlab-site/m.html, open as m.html#/Virtual_Labs_ANDC/path/page.html -->
<!DOCTYPE html>
<title>390px harness</title>
<style>body{margin:0;background:#ddd}iframe{width:390px;height:100vh;border:0;background:#fff;margin:8px}</style>
<iframe id="f"></iframe>
<script>f.src = location.hash.slice(1) || "/Virtual_Labs_ANDC/";</script>
```

Then check overflow from the console:

```js
const d = document.getElementById("f").contentDocument;
d.documentElement.scrollWidth <= d.documentElement.clientWidth;
```
