"""Dibuja las skins de Knokim: la tecla del logo de cabeza y varios conjuntos de ropa. Uso: python herramientas/skin.py

El launcher y la web cambian los cuatro amarillos por el color elegido, así que no se usan para otra cosa.
"""
from collections.abc import Callable
from pathlib import Path

from PIL import Image

AMARILLO, LUZ, BASE, SOMBRA = "#ffd60a", "#ffe45c", "#a68a10", "#7d680d"
NEGRO, BLANCO, GRIS, GRIS_OSCURO = "#141414", "#f3f0e6", "#c9c5b6", "#98958a"
CARBON = ("#2f2e28", "#3d3b33", "#232219")
JEAN = ("#3b5573", "#4a6788", "#2c4059")
NIEVE = (BLANCO, "#ffffff", GRIS)
TRAJE = ("#23252e", "#32353f", "#181a21")
BEIGE = ("#b89a6b", "#c9ad80", "#97794d")
ROJO = ("#b8372c", "#cc4a3d", "#8f271f")

Tela = tuple[str, str, str]
# Cada parte del cuerpo son cuatro caras de costado, en este orden: derecha, frente, izquierda y espalda.
CUERPO = ((16, 4), (20, 8), (28, 4), (32, 8))


class Skin:
    def __init__(self) -> None:
        self.img = Image.new("RGBA", (64, 64))

    def punto(self, x: int, y: int, color: str) -> None:
        self.img.putpixel((x, y), (*bytes.fromhex(color[1:]), 255))

    def dibujo(self, x: int, y: int, filas: list[str], colores: dict[str, str]) -> None:
        for j, fila in enumerate(filas):
            for i, c in enumerate(fila):
                if c in colores:
                    self.punto(x + i, y + j, colores[c])

    def tela(self, x: int, y: int, w: int, h: int, t: Tela) -> None:
        """Luz arriba, sombra en los bordes y algún píxel suelto, para que no quede liso."""
        medio, claro, oscuro = t
        for j in range(h):
            for i in range(w):
                c = claro if j == 0 or (i * 5 + j * 3) % 13 == 0 else oscuro if i in (0, w - 1) or j == h - 1 else medio
                self.punto(x + i, y + j, c)

    def cabeza(self) -> None:
        self.tela(8, 0, 8, 8, (AMARILLO, LUZ, AMARILLO))
        self.tela(16, 0, 8, 8, (SOMBRA, SOMBRA, SOMBRA))
        for x in (0, 8, 16, 24):
            self.dibujo(x, 8, ["A" * 8] * 7 + ["B" * 8], {"A": AMARILLO, "B": BASE})
        self.dibujo(9, 9, ["##..##", "##.##.", "####..", "##.##.", "##..##"], {"#": NEGRO})

    def torso(self, t: Tela, abajo: Tela) -> None:
        for x, w in CUERPO:
            self.tela(x, 20, w, 12, t)
        self.tela(20, 16, 8, 4, t)
        self.tela(28, 16, 8, 4, abajo)

    def brazos(self, t: Tela, mano: str = BLANCO, dedos: str = GRIS) -> None:
        for x, y in ((40, 16), (32, 48)):
            for i in range(4):
                self.tela(x + i * 4, y + 4, 4, 12, t)
                self.dibujo(x + i * 4, y + 14, ["mmmm", "mdmd"], {"m": mano, "d": dedos})
            self.tela(x + 4, y, 4, 4, t)
            self.tela(x + 8, y, 4, 4, (dedos, dedos, dedos))

    def piernas(self, t: Tela, zapato: str, suela: str, punta: str) -> None:
        for x, y in ((0, 16), (16, 48)):
            for i in range(4):
                self.tela(x + i * 4, y + 4, 4, 12, t)
                self.dibujo(x + i * 4, y + 13, ["zzzz", "zppz" if i == 1 else "zzzz", "ssss"], {"z": zapato, "p": punta, "s": suela})
            self.tela(x + 4, y, 4, 4, t)
            self.tela(x + 8, y, 4, 4, (suela, suela, suela))

    def banda(self, y: int, color: str, brazos: bool = False) -> None:
        """Una franja que da toda la vuelta."""
        for x, w in CUERPO:
            self.dibujo(x, 20 + y, ["#" * w], {"#": color})
        if brazos:
            self.manga(y, color)

    def manga(self, y: int, color: str) -> None:
        for x, arriba in ((40, 16), (32, 48)):
            self.dibujo(x, arriba + 4 + y, ["#" * 16], {"#": color})


def buzo(s: Skin) -> None:
    s.torso(CARBON, JEAN)
    s.brazos(CARBON)
    s.piernas(JEAN, BLANCO, NEGRO, AMARILLO)
    s.dibujo(20, 20, ["oo.ww.oo", "..YwwY..", "..Y..Y..", "..y..Y..", ".....y..", "........", ".oooooo.", ".occcco.", ".occcco.", "oooooooo"],
             {"o": CARBON[2], ".": CARBON[0], "c": CARBON[1], "w": BLANCO, "Y": AMARILLO, "y": BASE})
    s.dibujo(34, 23, ["A..A", "A.A.", "AA..", "A.A.", "A..A"], {"A": AMARILLO})
    s.banda(11, AMARILLO)
    s.manga(3, AMARILLO)


def astronauta(s: Skin) -> None:
    s.torso(NIEVE, NIEVE)
    s.brazos(NIEVE, GRIS_OSCURO, "#6e6b62")
    s.piernas(NIEVE, GRIS_OSCURO, "#4b4942", GRIS)
    s.dibujo(20, 20, ["gggggggg", "........", ".nnnnnn.", ".nYngrn.", ".nnnnnn.", ".nbbbbn.", ".nnnnnn."], {"g": GRIS_OSCURO, "n": "#3a3d45", "Y": AMARILLO, "r": ROJO[1], "b": "#6fb7e8"})
    s.dibujo(33, 21, ["gggggg", "gnnnng", "gnggng", "gnnnng", "gnggng", "gnnnng", "gggggg"], {"g": GRIS_OSCURO, "n": "#5b5951"})
    s.banda(10, GRIS_OSCURO)
    s.manga(1, AMARILLO)
    s.manga(8, GRIS_OSCURO)
    for x, y in ((0, 16), (16, 48)):
        s.dibujo(x, y + 8, ["#" * 16], {"#": AMARILLO})


def traje(s: Skin) -> None:
    s.torso(TRAJE, TRAJE)
    s.brazos(TRAJE)
    s.piernas(TRAJE, NEGRO, "#050505", "#3a3a3a")
    s.dibujo(20, 20, ["lwwYYwwl", "llwYYwll", ".lwYYwl.", ".llyYll.", "..lYYl..", "..lyyl..", "...ll...", "...n....", "........", "...n...."],
             {"l": TRAJE[2], "w": BLANCO, "Y": AMARILLO, "y": BASE, "n": GRIS})
    s.dibujo(25, 23, ["#"], {"#": AMARILLO})
    s.manga(9, BLANCO)


def verano(s: Skin) -> None:
    s.torso(NIEVE, BEIGE)
    s.brazos(NIEVE, AMARILLO, BASE)
    s.piernas(BEIGE, BLANCO, NEGRO, ROJO[0])
    for y in (1, 4, 7):
        s.banda(y, ROJO[0], brazos=y < 4)
    for y in range(4, 10):
        s.manga(y, AMARILLO)
    for x, y in ((0, 16), (16, 48)):
        for j in range(5, 9):
            s.dibujo(x, y + 4 + j, ["#" * 16], {"#": AMARILLO})
    s.banda(11, BEIGE[2])


ROPA: dict[str, Callable[[Skin], None]] = {"knokim": buzo, "astronauta": astronauta, "traje": traje, "verano": verano}
destino = Path(__file__).parent.parent / "interfaz/public/skins"
destino.mkdir(exist_ok=True)
for nombre, vestir in ROPA.items():
    skin = Skin()
    skin.cabeza()
    vestir(skin)
    skin.img.save(destino / f"{nombre}.png", optimize=True)
