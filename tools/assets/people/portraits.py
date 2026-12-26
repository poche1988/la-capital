"""Crops the renders of build.py to the cards of the character selector: python portraits.py <name>..."""
import sys
from pathlib import Path

from PIL import Image

root = Path(__file__).resolve().parents[3]
for name in sys.argv[1:]:
    for tag in ('', '-bare'):
        im = Image.open(root / f'tools/worldgen/cache/people/out/{name}/portrait{tag}.png')
        im.save(root / f'client/public/people/{name}{tag}.webp', quality=84, method=6)
