# Woodland and planting data

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The five JSON databases in this directory are made available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

Extracted through the Overpass API on 2026-12-27. `tools/nature.mjs` projects the data onto each game circuit, samples woodland on a 6 m grid and rounds single positions to one metre. Leaf type, genus and deciduous tags inform the tree models where available. Tree rows and shapes are reconstructed; this is not a tree survey.

## Canopy heights

Meta and World Resources Institute (WRI), 2024. [High Resolution Canopy Height Maps (CHM)](https://registry.opendata.aws/dataforgood-fb-forests/), accessed 27 December 2026. Source imagery for CHM © 2016 [Maxar](https://www.maxar.com/products/imagery-basemaps). Height data is used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

`tools/canopy.py` resamples the global v1 height estimates at the projected centres of occupied cells and individual trees. For each point it takes the 80th percentile over an approximately 6 m wide square. The `crowns` string stores one base-36 digit in metres per occupied cell in row-major order, then per tree, capped at 35 m. Zero is treated as unavailable and the renderer estimates the missing height from nearby trees of the same class or a local default. The renderers also limit shrub, palm and small-tree dimensions and remove plantings without a safe supporting surface. The Unity planting data is a simplified projection of these same sources.
