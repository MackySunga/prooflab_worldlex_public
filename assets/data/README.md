# Data directory

This directory is reserved for optional bundled lexical-network data.

Phase C supports a file named:

```text
precomputed_edges.csv
```

When present, the application attempts to load it automatically as the Global Precomputed Network edge pool.

A fabricated global edge dataset is intentionally not bundled. Use empirically generated ASJP LDND or `1 - LDND` data.

See `PRECOMPUTED_DATA_FORMAT.md`.
