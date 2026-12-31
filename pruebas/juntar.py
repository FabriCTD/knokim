"""Junta capturas de a cuatro en una sola imagen: juntar.py salida.png a.png b.png ..."""
import sys
from PIL import Image

fotos = [Image.open(f).convert("RGB") for f in sys.argv[2:]]
w, h = fotos[0].size
filas = (len(fotos) + 1) // 2
hoja = Image.new("RGB", (w * 2, h * filas))
for i, f in enumerate(fotos):
    hoja.paste(f, ((i % 2) * w, (i // 2) * h))
hoja.resize((1800, 1800 * h * filas // (w * 2))).save(sys.argv[1])
