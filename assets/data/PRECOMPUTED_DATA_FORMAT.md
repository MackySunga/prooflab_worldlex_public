# Precomputed Lexical Edge Format

The Global Precomputed Network mode accepts CSV edge data.

## Minimum required fields

Provide identifiers for the two languages and either lexical similarity or LDND.

Recommended format:

```csv
source,target,similarity_1_minus_ldnd,ldnd,shared_concepts
```

Example column meanings:

- `source`: ASJP/Glottolog key, Glottocode, unique ISO 639-3 code, or unique language name
- `target`: same identifier rules as source
- `similarity_1_minus_ldnd`: lexical similarity `1 - LDND`
- `ldnd`: LDND lexical distance
- `shared_concepts`: number of comparable lexical concepts, when available

Either similarity or LDND is sufficient. When one is absent, the application derives it from the other.

## Accepted alternative column names

### Source

- `Source`
- `source`
- `a`

### Target

- `Target`
- `target`
- `b`

### Similarity

- `Similarity`
- `similarity`
- `similarity_1_minus_ldnd`
- `1-LDND`

### LDND

- `LDND`
- `ldnd`

### Comparable concepts

- `Shared_Concepts`
- `shared_concepts`
- `sharedCount`
- `Comparable_Items`
- `comparable_items`

## Reusing a ProofLab export

The application's **Edges CSV** export can be loaded directly back into the Precomputed lexical edges input.

## Minimum shared-concept treatment

If `shared_concepts` or an accepted equivalent is present, the application reapplies the current Minimum Shared Concepts rule.

If the field is not present, Phase C explicitly reports that the coverage rule cannot be revalidated for the imported precomputed edges.
