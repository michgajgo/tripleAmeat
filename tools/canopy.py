# /// script
# requires-python = ">=3.10"
# dependencies = ["rasterio>=1.4,<2"]
# ///
"""Sample the public WRI/Meta CHM for one circuit (offline build only).

Input: WGS84 [longitude, latitude] pairs. Output: whole metres, zero for
no reliable return. Only the local image window is read, never a full tile.
See nature/LICENSE.md for attribution and the meaning of a sample.
"""
import json
import sys

import numpy as np
import rasterio
from rasterio.windows import Window

root = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm'
lon, lat = np.radians(np.array(json.load(sys.stdin))).T
# Zoom 9 quadkeys in Web Mercator. Project all points, including across seams.
u = (lon / np.pi + 1) * 256
v = (1 - np.arcsinh(np.tan(lat)) / np.pi) * 256
tx, ty = np.floor(u).astype(int), np.floor(v).astype(int)
heights = np.zeros(len(u), dtype=np.uint8)
with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY=2,
                  GDAL_HTTP_RETRY_DELAY=1, GDAL_HTTP_TIMEOUT=60):
    for x, y in sorted(set(zip(tx, ty))):
        key = ''.join(str(((x >> i) & 1) + ((y >> i) & 1) * 2) for i in range(8, -1, -1))
        indices = np.nonzero((tx == x) & (ty == y))[0]
        with rasterio.open(f'{root}/{key}.tif') as tile:
            cols = ((u[indices] - x) * tile.width).astype(int)
            rows = ((v[indices] - y) * tile.height).astype(int)
            # The footprint is about 6 m wide on the ground, not in Mercator.
            radius = round(3 / (tile.res[0] * np.cos(lat[indices].mean())))
            width = 2 * radius + 1
            area = Window(cols.min() - radius, rows.min() - radius,
                          np.ptp(cols) + width, np.ptp(rows) + width)
            data = tile.read(1, window=area, boundless=True, fill_value=0)
            windows = np.lib.stride_tricks.sliding_window_view(data, (width, width))
            patches = windows[rows - rows.min(), cols - cols.min()].reshape(len(rows), -1)
            # The upper quintile avoids both ground between crowns and isolated
            # high pixels. Do not pass invalid values through as giant trees.
            patches[patches > 60] = 0
            k = int(patches.shape[1] * .8)
            heights[indices] = np.partition(patches, k, axis=1)[:, k]
json.dump(heights.tolist(), sys.stdout)
