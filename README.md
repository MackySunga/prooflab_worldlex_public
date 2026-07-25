# ProofLab: World Lexical Language Network

## Phase C Corrective Build — Country Workflow and Methodology Fix

Created by: **Engr. Bob Mathew D. Sunga, MSc**

This modular browser application builds **language-to-language lexical similarity networks**.

- **Node:** language
- **Edge:** lexical similarity between two languages
- **Weight:** `1 - LDND`
- **Country:** language metadata only; it is never a network node

The application uses ASJP basic-vocabulary data for live LDND computation and Glottolog country metadata for language sub-information.

## What Phase C adds

### Language selection modes

- All available languages
- Automatic performance mode
- Custom number of languages
- Manual searchable selection
- All languages matching filters

Country, family, macroarea, and catalogue-search filters can define the working language universe. The application no longer uses the old 120-language hard ceiling.

### Computation modes

#### Live Pairwise Analysis

The browser streams selected ASJP forms, excludes loan-marked forms, applies the minimum lexical-coverage rule, and calculates pairwise LDND in a Web Worker.

Large live requests are **not silently reduced**. The application reports the estimated pairwise workload and requires the user to choose whether to continue, switch to precomputed mode, or cancel.

#### Global Precomputed Network

The application can load a sparse lexical edge CSV containing precomputed LDND or `1 - LDND` similarities. This mode is intended for broad and all-language exploration without recalculating millions of lexical pairs in the browser.

A full global precomputed edge matrix is **not fabricated or bundled as synthetic data**. Supply an empirically generated lexical edge file using the format documented in `assets/data/PRECOMPUTED_DATA_FORMAT.md`. The application's own **Edges CSV** export is directly reusable as a precomputed edge file.

### Ranking table

The network ranking is now:

- searchable by language, country, community, family, ISO 639-3, and Glottocode
- sortable by rank, language, country, community, degree, strength, betweenness, closeness, eigenvector, and clustering
- paginated with 25, 50, 100, 250, or all filtered rows
- horizontally scrollable with sticky Rank and Language columns
- exportable as a filtered ranking CSV
- clickable: clicking a ranking row selects, highlights, centers, and opens the language in the inspector

### Transparency and performance

The application reports:

- available language nodes
- filter matches
- requested or selected languages
- eligible languages
- exclusions due to insufficient lexical coverage
- exclusions due to unavailable lexical comparison
- graph nodes
- lexical edges
- exact versus sampled centrality/path analysis

For larger networks, degree, strength, clustering, communities, components, and eigenvector calculations remain graph-based. Weighted betweenness, closeness, diameter, and average path length use explicitly labeled sampled source nodes when the graph exceeds the exact-centrality threshold.

## Project structure

```text
ProofLab_World_Lexical_Language_Network_Phase_C/
├── index.html
├── assets/
│   ├── css/
│   │   └── app.css
│   ├── js/
│   │   ├── core.js
│   │   ├── utils.js
│   │   ├── data.js
│   │   ├── analysis.js
│   │   ├── ui.js
│   │   ├── layouts.js
│   │   ├── render.js
│   │   └── app.js
│   └── data/
│       ├── README.md
│       ├── PRECOMPUTED_DATA_FORMAT.md
│       └── precomputed_edges_template.csv
├── docs/
│   ├── ARCHITECTURE.md
│   └── DATA_SOURCES.md
├── README.md
└── start_server.bat
```

## How to run on Windows

### Recommended

1. Extract the ZIP package.
2. Double-click `start_server.bat`.
3. Open `http://localhost:8000` in Chrome or Microsoft Edge.
4. Wait for the ASJP and Glottolog catalogue status to become ready.
5. Choose a computation mode and language-selection mode.
6. Click **Build Lexical Network**.

### Direct browser opening

You may also open `index.html` directly. A local server is recommended because browser security rules can interfere with automatic source loading when an HTML file is opened through `file://`.

## Data source notes

See `docs/DATA_SOURCES.md`.

## Methodological note

Language family and country metadata do **not** create lexical edges. Communities are inferred from the current lexical similarity graph. Family metadata is retained as an external comparison and visual-encoding attribute.


## Phase C startup behavior fix

The application always starts in **Live Pairwise Analysis**, which is immediately usable after the ASJP and Glottolog catalogues load. **Global Precomputed Network** is disabled until a valid sparse lexical-edge CSV has been loaded. After successful precomputed-edge import, the mode is enabled and selected automatically.


## Multi-country population filter

The Phase C population controls now include a searchable multi-country selector. Country remains language metadata and a population filter only; it never creates nodes or edges.

- Select one or multiple countries.
- At least one country is required. When multiple countries are selected, all languages associated with any selected country form the combined analysis population.
- `Select All Filtered` selects all country rows matching the country-search field.
- `Clear Countries` removes the country restriction and returns to all-country eligibility.
- The selection preview reports the active country filter and match rule.

The lexical graph definition remains unchanged: language nodes are connected only by ASJP lexical similarity, with edge weight `1 - LDND`.


## Corrective build changes
- At least one country is required before Build Lexical Network is enabled.
- Removed Match Any / Match All. Selected countries form one combined language population.
- Default selection is all languages associated with the selected countries.
- Replaced the Minimum Shared Concepts slider with the fixed ASJP default coverage treatment of 28 attested non-loan items per language for live LDND analysis.
- Added outer country rings, segmented rings for multi-country membership, Focus Country, and a visible country-ring legend.
- Community Focus is ordered by Community ID ascending while preserving community size in parentheses.


## Corrective ranking-space fix

- The Language Inspector now has a controlled internal scroll region and cannot consume the full right panel.
- Strongest Lexical Neighbors is collapsible and starts closed after language selection.
- The Network Ranking retains an independent scroll area with a guaranteed minimum height.
- The currently selected language row is highlighted in the ranking table.


## Ranking viewport v2 corrective fix
- Inspector body now fills the available right-panel height.
- Ranking table owns the remaining panel space through an explicit grid row.
- Language selection no longer rebuilds the ranking DOM.
- Successful lexical builds reset ranking search/page/scroll state and repopulate the table from the new graph.
- Build failures replace stale ranking rows with an explicit unavailable state.


## Detached analytical workspaces

This build adds two synchronized detached views:

- **Network Workspace** — opens the current built lexical graph in a dedicated resizable window with zoom, fit, labels, focus-country, community focus, CSV export, compact node inspection, and browser full-screen mode.
- **Ranking Workspace** — opens the current ranking in a full-width/full-height table with search, sorting, page-size controls, pagination, CSV export, and browser full-screen mode.

The workspaces **do not rebuild LDND or create a new analytical result**. They receive the current nodes, edges, community assignments, metrics, threshold, nearest-neighbor setting, country metadata, and ranking from the main application. Selected-language state is synchronized between the main application and both workspaces when the application is served through `start_server.bat`.


## Corrective rebuild
- Fixed Network Workspace overlay blocking canvas interaction.
- Added explicit waiting / loaded / failed workspace states.
- Restored node click, empty-canvas drag-to-pan, and wheel zoom interaction.
- Fixed Ranking Workspace navigator clipping.
- Fixed main-app Network Ranking navigator/table vertical allocation.
