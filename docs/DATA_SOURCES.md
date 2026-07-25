# Data Sources

## ASJP Database v21

Primary lexical data source.

The application uses the ASJP CLDF language catalogue and lexical forms. The accepted network model is based on ASJP-style lexical distance:

```text
Similarity = 1 - LDND
```

In live analysis:

- loan-marked forms are excluded
- up to two forms for a language/concept are retained
- the minimum shared-concept control is applied before a pair is accepted
- pairwise lexical computation runs in a Web Worker

Source endpoints used by the application:

```text
https://raw.githubusercontent.com/lexibank/asjp/v21/cldf/languages.csv
https://raw.githubusercontent.com/lexibank/asjp/v21/cldf/forms.csv
```

## Glottolog CLDF

Used for country metadata associated with language-level entries.

Country is displayed in:

- tooltips
- language inspector
- ranking table
- exports
- language selection filters

Country never creates a graph edge and is never a country node.

Pinned CLDF language-table source used by the application:

```text
https://raw.githubusercontent.com/glottolog/glottolog-cldf/072ca0d0410039fb8b779be8fc165bac575d2cda/cldf/languages.csv
```

## Precomputed lexical network data

Phase C supports sparse precomputed lexical edges so broad or all-language networks do not require browser-side recomputation of every lexical pair.

The application does not invent or synthesize a full global lexical-distance network. A valid precomputed edge file must contain real lexical similarities or LDND values.

See `assets/data/PRECOMPUTED_DATA_FORMAT.md`.
