# V-Lab @ ANDC

V-Lab @ ANDC is the Virtual Labs portal of Acharya Narendra Dev College (ANDC), University of Delhi. It hosts browser-based experiments for undergraduate practicals in physics, electronics, chemistry, the biological sciences and computer science.

Virtual Labs is an initiative of the Ministry of Human Resource Development (now the Ministry of Education) under the National Mission on Education through ICT (NMEICT). ANDC is a nodal centre for the initiative.

Live site: <https://vai938.github.io/Virtual_Labs_ANDC/>

Each experiment has aim, theory and procedure, with observations, results and references where they apply, and links to its interactive simulator. Students operate apparatus, apply reagents and record observations, or run and step an algorithm with a live geometric or execution trace.

## Experiments

The landing page lists all 36 experiments and has a search box. Each subject also has its own page.

### Physics: `phySc/physics.html`

Mathematical physics (`phySc/mpPhy/`)

| Experiment | Page |
| --- | --- |
| Random number operations (Monte Carlo estimation of π) | `monteCarlo/monte-main.html` |
| Bisection method | `bisection/bisection-main.html` |
| Newton-Raphson method | `newtonRaphson/newton-main.html` |
| Secant method | `secant/secant-main.html` |
| Iterative (fixed-point) method | `iterative/iterative-main.html` |
| Trapezoidal rule | `trapezoidal/trapezoidal-main.html` |
| Simpson's 1/3 rule | `simpson1by3/simpson13-main.html` |
| Simpson's 3/8 rule | `simpson3by8/simpson38-main.html` |
| Euler's method | `euler method/euler-main.html` |
| Modified Euler's method | `modified euler method/eulerM-main.html` |
| Factorial of a number | `factorial/fact-main.html` |

Computational physics (`phySc/compPhysics/`)

| Experiment | Page |
| --- | --- |
| Verification of a palindrome | `palindrome/palindome.html` |
| LCM of two numbers | `lcm/lcm.html` |
| Fibonacci series | `fibonacci/fibonacci.html` |

### Electronics: `phySc/electronics.html`

| Experiment | Page (`phySc/electronics/`) |
| --- | --- |
| Law of Malus | `malus/malusLaw.html` |
| Boltzmann's constant from a p-n junction diode | `boltzmanC/boltzmanF.html` |
| First-order low-pass filter (op-amp, IC 741) | `low_pass_filter/low_pass_filter.html` |
| V-I characteristics of a Zener diode | `zener_diode/zener.html` |

### Chemistry: `chSc/chemistry.html`

| Experiment | Page |
| --- | --- |
| Redox titration | `chSc/titration/redox-titration.html` |

### Biological sciences: `bioSc/bms.html`, `bioSc/bot.html`, `bioSc/zoo.html`

| Area | Experiment | Page (`bioSc/`) |
| --- | --- | --- |
| Biomedical science | Plastic impressions of footprints | `bms/plastic_impression.html` |
| Botany | Quantification of unknown DNA (diphenylamine) | `botany/unknown-DNA/quantification.html` |
| Botany | Gram staining | `botany/gram-staining/gram-staining.html` |
| Zoology | Isolation of genomic DNA from *E. coli* DH5α | `zoology/eColi/dna-extract.html` |
| Zoology | Isolation of plasmid DNA from *E. coli* DH5α | `zoology/isolation/plasmid-DNA.html` |
| Zoology | Enzymatic activity of trypsin | `zoology/tripsin/tripsin.html` |
| Zoology | Presence of DNA in ciliates (Feulgen) | `zoology/dna/dna.html` |
| Zoology | Proteins by mercuric bromophenol blue | `zoology/mbb/mbb.html` |
| Zoology | PAS reaction for mucopolysaccharides | `zoology/pas/pas.html` |
| Zoology | Height and weight of 100 individuals | `zoology/hnw/height.html` |
| Zoology | Regulation of the lac operon | `zoology/lac_operon/lac_operon.html` |
| Zoology | Qualitative tests for carbohydrates | `zoology/dna-extract.html` |

### Computer science: `csSc/comp.html`

| Experiment | Page (`csSc/`) |
| --- | --- |
| DataFrame, set I | `dataframe/dataFrame.html` |
| DataFrame, set II | `harsh_df/dataFrame.html` |
| DataFrame, set III (add, update, delete) | `crud_df/addupdatedelete.html` |
| Prime numbers | `p_num/dataFrame.html` |
| Bubble sort | `bubble_sort/bubble_sorting.html` |

## Team

From `team.html`:

- **Patron:** Prof. Ravi Toteja, Officiating Principal
- **Nodal co-ordinators:** Prof. Seema Makhija (Zoology), Dr. Sumit Sahni (Botany), Dr. Vineet Singh (Botany)
- **Convenors:** Dr. Sanjeeta Rani (Physical sciences), Dr. Anita Narang (Biological sciences), Dr. Sharanjit Kaur (Computer sciences), Dr. Neeti Misra (Chemical sciences)
- **Developers:** Vaibhav Thapliyal and Ayush Mishra, B.Sc. Physics (Hons)

The portal is created and maintained by Vaibhav Thapliyal.

`credits.html` renders a table of student contributions from the data in `credits.js`. The rows there are still sample values, so the page is not linked from the site and is marked `noindex` until real data is added.

## How it is built

The site is plain HTML, CSS and JavaScript with no build step, so GitHub Pages serves the files exactly as they are in the repository.

```text
index.html             Landing page: experiment catalogue and search, about, team, resources
team.html, credits.html
assets/css/portal.css  Styles for the portal pages (landing, subject pages, team, credits)
assets/js/portal.js    Mobile menu and the experiment filter; pages work without it
images/                Logos, photos and team portraits
images/optimized/      Resized WebP copies used by the portal pages
phySc/ chSc/ bioSc/ csSc/
                       One folder per subject: the subject page plus one folder per experiment
```

Each experiment folder is self-contained, with its own HTML, `css/`, `js/` and `images/`. Experiment pages keep their own styles and are not affected by `portal.css`.

To add an experiment, create its folder under the right subject, then add an entry to that subject page and to the catalogue in `index.html` (the entry's text and `data-keywords` are what the search matches against).

## Running locally

Any static file server works. From the folder that contains the repository:

```sh
python3 -m http.server 8000 --directory Virtual_Labs_ANDC
```

Then open <http://localhost:8000/>. Opening `index.html` directly from disk also works for most pages, but a server matches how GitHub Pages resolves paths.

## Deployment

GitHub Pages publishes the `main` branch. Anything merged into `main` is live within a few minutes. Links inside the site should stay relative: the site is served from `/Virtual_Labs_ANDC/`, so root-absolute paths such as `/index.html` break once deployed.

## Simulation design and limits

- The original plasmid and genomic DNA apparatus and protocol scripts are retained inside a responsive frame. Native movement controls support dragging, keyboard operation and full-size equipment settings without a fullscreen requirement or a runtime CDN dependency.
- Biology benches model specimen changes qualitatively. Electronics use stated idealised circuit models. Neither represents validated laboratory measurements or substitutes for supervised practical work.
- Numerical simulators support individual steps, run/pause, live geometry and observation tables. The algorithm and inputs remain visible to the student.
- Computer science runners use a bounded, explicitly documented Python subset, not a Python installation or an unrestricted interpreter. They run offline without a `/runcode` service; unsupported syntax returns a readable error.
- Experiment conversion requirements, including preserving apparatus interactions and validating wrong-action/reset paths, are in [`docs/experiment-template.md`](docs/experiment-template.md).
