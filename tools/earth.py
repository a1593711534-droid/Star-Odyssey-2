"""Convert NASA Blue Marble gebco_08_rev_elev_5400x2700.tif.
Usage: python tools/earth.py path/to/gebco_08_rev_elev_5400x2700.tif (Pillow, numpy).
"""
import gzip
import sys
from pathlib import Path
from PIL import Image
import numpy as np

with Image.open(sys.argv[1]) as image:
    assert image.size == (5400, 2700) and image.mode == 'L'
    # Resample onto the same 8 samples/degree, 100 m grid as the lunar DEM.
    scaled = image.resize((2880, 1440), Image.Resampling.BILINEAR)
    grid = np.rint(np.asarray(scaled, dtype=np.float32) * (64 / 255))
path = Path(__file__).parents[1] / 'site/assets/earth-dem.bin'
path.write_bytes(gzip.compress(grid.astype('int8').tobytes(), mtime=0))
