# Phase C Architecture

## Design principle

The application separates data acquisition, lexical comparison, network analysis, interface state, layout, and rendering. Country is metadata attached to a language node and never participates as a graph node.

## Module responsibilities

### `assets/js/core.js`

Defines source URLs, constants, DOM references, visual palette, and central application state.

### `assets/js/utils.js`

Provides CSV parsing, streaming CSV helpers, text escaping, CSV export, progress utilities, formatting, and debouncing.

### `assets/js/data.js`

Responsible for:

- ASJP and Glottolog catalogue loading
- language aggregation
- identifier alias resolution
- country, family, macroarea, and search filtering
- automatic/custom/manual/all-language selection
- ASJP lexical-form streaming
- Web Worker LDND computation
- large-analysis workload warning preparation
- live versus precomputed computation routing
- precomputed lexical-edge CSV loading
- explicit coverage and comparison exclusions

The live LDND worker retains a sparse top-neighbor pair pool rather than returning every pair object. It still evaluates requested pairwise comparisons; the sparse pool bounds client memory and supports the application's nearest-neighbor graph control.

### `assets/js/analysis.js`

Responsible for:

- weighted adjacency construction
- weighted Louvain community detection
- weighted label propagation
- modularity
- degree and weighted strength
- local and weighted clustering coefficient
- weighted betweenness
- closeness
- eigenvector centrality
- components, isolates, density, transitivity
- weighted shortest paths
- diameter and average path length

For larger graphs, weighted betweenness, closeness, diameter, and average path length are calculated from explicitly reported sampled source nodes. This prevents the previous exact all-source shortest-path routine from becoming the next artificial scalability ceiling.

### `assets/js/ui.js`

Responsible for:

- computation and selection-mode status
- manual language-selection list
- analysis population transparency
- community focus
- graph rebuilding at new thresholds and `k`
- network summary
- searchable, sortable, paginated ranking
- filtered ranking export
- language inspector
- node visual encodings

### `assets/js/layouts.js`

Implements:

- force directed
- circular
- community clusters
- centrality rings
- community radial

The force layout changes its repulsion strategy for larger node populations to avoid an unconditional quadratic repulsion loop.

### `assets/js/render.js`

Canvas rendering, smart labels, edge highlighting, path highlighting, hover detection, tooltip rendering, zoom, pan, fit, and center-on-selected-node behavior.

### `assets/js/app.js`

Application event wiring, shortest-path interaction, CSV exports, ranking controls, modal decisions, manual file loading, pointer interactions, and startup.

## Phase C population workflow

```text
Global ASJP/Glottolog catalogue
        ↓
Country / family / macroarea / search filters
        ↓
Selection mode
        ↓
Requested language population
        ↓
Computation mode
  ┌───────────────┴────────────────┐
  ↓                                ↓
Live pairwise LDND           Precomputed edge pool
  ↓                                ↓
Coverage treatment            Pair availability treatment
  └───────────────┬────────────────┘
                  ↓
Eligible language nodes
                  ↓
Similarity threshold + nearest-k
                  ↓
Lexical graph
                  ↓
Community / centrality / clustering / layouts / ranking
```

## No silent reduction rule

A custom, filtered, manual, or all-language request is not silently capped. Large live analysis requests display the approximate pairwise workload and require an explicit user decision.


## Country population filtering

Country filtering is implemented as a mandatory pre-analysis population rule. `state.countrySelection` stores selected ISO 3166-1 alpha-2 codes. At least one country must be selected. The data pipeline takes the union of languages associated with the selected countries before optional language-selection treatment. Country metadata does not participate in lexical edge construction, similarity weighting, or community detection. Country may be visualized as an outer node ring and used only for visual focus.


## Workspace synchronization

`assets/js/workspace-bridge.js` serializes the active analytical result for detached workspaces. `network-workspace.html` and `ranking-workspace.html` consume the snapshot and synchronize selected-language state through a same-origin BroadcastChannel. No LDND recalculation occurs in the detached views.
