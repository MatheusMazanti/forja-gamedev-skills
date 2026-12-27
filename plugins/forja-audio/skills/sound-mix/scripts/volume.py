#!/usr/bin/env python3
"""Mede pico e volume médio dos WAV do jogo e aponta o que está fora do conjunto.

Uso:
  python3 volume.py sons/*.wav
  python3 volume.py --teste

O volume é RMS dos trechos com som, em dBFS. Serve para comparar arquivos entre si; não é LUFS.
"""
import argparse
import array
import math
import sys
import tempfile
import wave
from pathlib import Path


def medir(caminho):
    with wave.open(str(caminho), "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("só WAV de 16 bits")
        taxa, canais = w.getframerate(), w.getnchannels()
        s = array.array("h", w.readframes(w.getnframes()))
    if sys.byteorder == "big":
        s.byteswap()
    if not s:
        raise ValueError("arquivo vazio")
    pico = max(abs(x) for x in s) / 32768
    bloco = max(1, int(taxa * canais * 0.05))
    pot = [sum(x * x for x in s[i:i + bloco]) / len(s[i:i + bloco]) / 32768 ** 2 for i in range(0, len(s), bloco)]
    alto = [p for p in pot if p > max(pot) * 0.01] or pot  # ignora silêncio e cauda
    db = lambda v: 20 * math.log10(max(v, 1e-6))
    inicio = next((i for i, x in enumerate(s) if abs(x) > 330), 0) / canais / taxa
    estouro = sum(1 for x in s if abs(x) >= 32766) / len(s)
    return dict(pico=db(pico), rms=db(math.sqrt(sum(alto) / len(alto))), seg=len(s) / canais / taxa, atraso=inicio, estouro=estouro, estalo=abs(s[0]) > 1600 or abs(s[-1]) > 1600)


def avisos(m, mediana):
    a = []
    if m["estouro"] > 0.0005:
        a.append("distorcido: amostras no máximo")
    if abs(m["rms"] - mediana) > 6:
        a.append(f"{m['rms'] - mediana:+.0f} dB em relação à mediana")
    if m["atraso"] > 0.03:
        a.append(f"{m['atraso'] * 1000:.0f} ms de silêncio no começo: parece atraso do controle")
    if m["estalo"]:
        a.append("começa ou termina fora de zero: vai estalar")
    return a


def testar():
    with tempfile.TemporaryDirectory() as d:
        def criar(nome, amp, silencio=0.0, corta=False):
            n = 22050
            v = [0] * int(silencio * n) + [int(max(-1, min(1, amp * math.sin(i * 0.06))) * 32767 * (1 if corta else min(1, i / 200, (n - i) / 200))) for i in range(n)]
            with wave.open(str(Path(d) / nome), "wb") as w:
                w.setparams((1, 2, n, 0, "NONE", ""))
                w.writeframes(array.array("h", v).tobytes())
            return medir(Path(d) / nome)
        a = criar("a.wav", 0.5)
        assert abs(a["pico"] + 6.02) < 0.1 and abs(a["rms"] + 9.03) < 0.3 and not avisos(a, a["rms"]), a
        assert "dB em relação" in avisos(criar("b.wav", 0.1), a["rms"])[0]
        assert "silêncio" in avisos(criar("c.wav", 0.5, 0.1), a["rms"])[0]
        assert "distorcido" in avisos(criar("d.wav", 3), a["rms"])[0]
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.arquivos:
        p.error("informe os WAV")
    m = {f: medir(f) for f in a.arquivos}
    med = sorted(x["rms"] for x in m.values())[len(m) // 2]
    for f, x in m.items():
        print(f"{Path(f).name:28} pico {x['pico']:6.1f} dB  volume {x['rms']:6.1f} dB  {x['seg']:5.2f} s")
        for v in avisos(x, med):
            print(f"  ! {v}")


if __name__ == "__main__":
    sys.exit(main())
