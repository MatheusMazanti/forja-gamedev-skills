#!/usr/bin/env python3
"""Gera efeitos sonoros e um loop musical em WAV, só com matemática.

Uso:
  python3 gerar_som.py --lista
  python3 gerar_som.py pulo moeda explosao -o sons/            (um WAV por nome)
  python3 gerar_som.py pulo --variacoes 5 -o sons/             (pulo_1.wav ... pulo_5.wav)
  python3 gerar_som.py musica --bpm 132 --semente 7 -o sons/   (loop de 8 compassos)
  python3 gerar_som.py --teste
"""
import argparse
import array
import math
import random
import sys
import wave
from pathlib import Path

TAXA = 44100
TAU = 2 * math.pi


def envelope(t, dur, ataque=0.005, queda=4.0):
    """Sobe em 'ataque' segundos, decai em exponencial e termina em zero, para não estalar."""
    return min(1.0, t / ataque) * math.exp(-queda * t / dur) * min(1.0, (dur - t) / 0.01)


def onda(tipo, fase):
    x = fase % 1.0
    if tipo == "seno":
        return math.sin(TAU * x)
    if tipo == "quadrada":
        return 1.0 if x < 0.5 else -1.0
    if tipo == "triangular":
        return 4 * abs(x - 0.5) - 1
    return 2 * x - 1  # serra


def varrer(dur, f0, f1, tipo="quadrada", queda=3.0, curva=1.0, vibrato=0.0):
    """Tom que desliza de f0 a f1. A fase é acumulada: calcular sin(2*pi*f(t)*t) desafina."""
    saida, fase = [], 0.0
    for i in range(int(dur * TAXA)):
        t = i / TAXA
        f = f0 * (f1 / f0) ** ((t / dur) ** curva) * (1 + vibrato * math.sin(TAU * 18 * t))
        fase += f / TAXA
        saida.append(onda(tipo, fase) * envelope(t, dur, queda=queda))
    return saida


def ruido(dur, corte0, corte1, r, queda=4.0):
    """Ruído branco com filtro passa-baixa de um polo, cujo corte desliza."""
    saida, y = [], 0.0
    for i in range(int(dur * TAXA)):
        t = i / TAXA
        fc = corte0 * (corte1 / corte0) ** (t / dur)
        y += (1 - math.exp(-TAU * fc / TAXA)) * (r.uniform(-1, 1) - y)
        saida.append(y * envelope(t, dur, 0.002, queda))
    return saida


def somar(*camadas):
    """Mistura (sinal, volume, atraso em segundos)."""
    n = max(len(s) + int(a * TAXA) for s, _, a in camadas)
    saida = [0.0] * n
    for s, v, a in camadas:
        d = int(a * TAXA)
        for i, x in enumerate(s):
            saida[d + i] += x * v
    return saida


def normalizar(s, pico=0.8):
    m = max(1e-9, max(abs(x) for x in s))
    return [x * pico / m for x in s]


def nota(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


# Cada efeito recebe um Random e sorteia um pouco de altura: sons repetidos idênticos cansam.
EFEITOS = {
    "pulo": lambda r: varrer(0.22, 240 * r.uniform(0.95, 1.05), 620, "quadrada", 3),
    "pouso": lambda r: somar((ruido(0.14, 900, 120, r, 6), 1, 0), (varrer(0.12, 130, 55, "seno", 5), 0.9, 0)),
    "moeda": lambda r: somar((varrer(0.08, nota(83), nota(83), "quadrada", 1), 0.6, 0), (varrer(0.38, nota(88), nota(88), "quadrada", 5), 0.6, 0.07)),
    "tiro": lambda r: somar((varrer(0.16, 1500 * r.uniform(0.9, 1.1), 140, "serra", 5, 0.5), 0.7, 0), (ruido(0.1, 7000, 800, r, 7), 0.6, 0)),
    "impacto": lambda r: somar((ruido(0.18, 3500, 200, r, 8), 0.8, 0), (varrer(0.2, 190, 45, "seno", 6), 1, 0)),
    "explosao": lambda r: somar((ruido(1.3, 2600, 70, r, 5), 1, 0), (varrer(0.9, 95, 28, "seno", 4), 0.9, 0), (ruido(0.05, 9000, 3000, r, 3), 0.5, 0)),
    "dano": lambda r: varrer(0.28, 420, 110, "serra", 4, 1, 0.12),
    "powerup": lambda r: somar(*[(varrer(0.13, nota(n), nota(n), "quadrada", 2), 0.5, i * 0.07) for i, n in enumerate((60, 64, 67, 72, 76))]),
    "clique": lambda r: varrer(0.045, 1100, 800, "triangular", 4),
    "passo": lambda r: ruido(0.09, 1400 * r.uniform(0.7, 1.3), 250, r, 8),
}


def musica(semente=7, bpm=132, compassos=8):
    """Bateria, baixo e arpejo em lá menor. As caudas dão a volta no fim, então o loop não estala."""
    r = random.Random(semente)
    passo = 60 / bpm / 4
    total = int(compassos * 16 * passo * TAXA)
    mix = [0.0] * total

    def por(sinal, vol, n):
        ini = int(n * passo * TAXA)
        for i, x in enumerate(sinal):
            mix[(ini + i) % total] += x * vol

    bumbo = varrer(0.22, 150, 42, "seno", 5)
    caixa = somar((ruido(0.17, 6500, 1800, r, 6), 0.9, 0), (varrer(0.1, 220, 140, "triangular", 5), 0.5, 0))
    chimbal = ruido(0.045, 13000, 9000, r, 5)
    acordes = r.sample([(57, 60, 64), (53, 57, 60), (60, 64, 67), (55, 59, 62), (62, 65, 69)], 3)
    acordes = [(57, 60, 64)] + acordes
    for c in range(compassos):
        ac = acordes[c % 4]
        for p in range(16):
            n = c * 16 + p
            if p in (0, 8) or (p == 10 and c % 2):
                por(bumbo, 0.95, n)
            if p in (4, 12):
                por(caixa, 0.5, n)
            if p % 2 == 0:
                por(chimbal, 0.16 if p % 4 else 0.09, n)
            if p % 2 == 0:
                por(varrer(passo * 1.8, nota(ac[0] - 24), nota(ac[0] - 24), "serra", 2.5), 0.32, n)
            if r.random() < 0.8:
                m = ac[p % 3] + 12 * (1 + (p // 6) % 2)
                por(varrer(passo * 1.6, nota(m), nota(m), "quadrada", 4), 0.1, n)
    return mix


def gravar(caminho, sinal):
    dados = array.array("h", (int(max(-1, min(1, x)) * 32767) for x in normalizar(sinal)))
    if sys.byteorder == "big":
        dados.byteswap()
    with wave.open(str(caminho), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes(dados.tobytes())
    return Path(caminho).stat().st_size


def testar():
    for nome, f in EFEITOS.items():
        s = normalizar(f(random.Random(1)))
        assert 0.03 < len(s) / TAXA < 2, f"{nome}: duração estranha"
        assert abs(max(map(abs, s)) - 0.8) < 1e-6, f"{nome}: pico errado"
        assert abs(s[0]) < 0.05 and abs(s[-1]) < 0.02, f"{nome}: estala no começo ou no fim"
        assert f(random.Random(3)) == f(random.Random(3)), f"{nome}: não é determinístico"
    a = EFEITOS["pulo"](random.Random(1)), EFEITOS["pulo"](random.Random(2))
    assert a[0] != a[1], "as variações saíram iguais"
    # Confere a afinação contando cruzamentos por zero em 1 s de lá 440.
    s = varrer(1.0, 440, 440, "seno", 0)
    zeros = sum(1 for x, y in zip(s, s[1:]) if x < 0 <= y)
    assert abs(zeros - 440) <= 2, f"desafinado: {zeros} Hz"
    m = normalizar(musica(7, 160, 2))
    salto = abs(m[0] - m[-1])
    tipico = max(abs(x - y) for x, y in zip(m, m[1:]))
    assert salto <= tipico, "o loop estala na emenda"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("nomes", nargs="*")
    p.add_argument("-o", "--pasta", default=".")
    p.add_argument("--variacoes", type=int, default=1)
    p.add_argument("--semente", type=int, default=7)
    p.add_argument("--bpm", type=float, default=132)
    p.add_argument("--lista", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.lista or not a.nomes:
        print("musica", *EFEITOS)
        return
    pasta = Path(a.pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    for nome in a.nomes:
        if nome != "musica" and nome not in EFEITOS:
            p.error(f"som desconhecido: {nome}. Use --lista.")
        for v in range(1, a.variacoes + 1):
            sinal = musica(a.semente + v - 1, a.bpm) if nome == "musica" else EFEITOS[nome](random.Random(a.semente + v))
            arq = pasta / (f"{nome}.wav" if a.variacoes == 1 else f"{nome}_{v}.wav")
            print(f"{arq}  {gravar(arq, sinal) / 1024:.0f} KB  {len(sinal) / TAXA:.2f} s")


if __name__ == "__main__":
    sys.exit(main())
