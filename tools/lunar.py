"""Convert NASA CGI Moon Kit ldem_16_uint.tif to a signed 8 samples/degree grid.
Usage: python tools/lunar.py path/to/ldem_16_uint.tif (Pillow and numpy).
"""
import sys
from pathlib import Path
from PIL import Image
import numpy as np

with Image.open(sys.argv[1]) as image:
    assert image.size == (5760, 2880) and image.mode.startswith("I;16")
    raw = np.asarray(image, dtype=np.float32)
# Source: half-metres above 1727400 m. Store 0.1 km above 1737.4 km.
metres = raw.reshape(1440, 2, 2880, 2).mean((1, 3)) * .5 - 10000
grid = np.rint(metres / 100)
assert np.max(np.abs(grid)) <= 127
grid.astype("int8").tofile(Path(__file__).parents[1] / "site/assets/lola.bin")
print("LOLA height range (m)", metres.min(), metres.max())
