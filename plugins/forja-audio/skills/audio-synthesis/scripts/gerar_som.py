#!/usr/bin/env python3
"""Gera efeitos sonoros e um loop musical em WAV, só com matemática.

Uso:
  python3 gerar_som.py --lista
  python3 gerar_som.py pulo moeda explosao -o sons/            (um WAV por nome)
  python3 gerar_som.py pulo --variacoes 5 -o sons/             (pulo_1.wav ... pulo_5.wav, cada um em outra altura)
  python3 gerar_som.py moeda --variacoes 6 -o sons/            (moeda_1.wav ... moeda_6.wav, subindo a escala da música)
  python3 gerar_som.py viola --variacoes 5 -o sons/            (corda dedilhada, também subindo a escala)
  python3 gerar_som.py musica --bpm 132 --semente 7 -o sons/   (loop de 8 compassos em lá menor; --tom 3 passa a música e a moeda para dó menor)
  python3 gerar_som.py --teste
"""
import argparse
import array
import contextlib
import io
import math
import random
import sys
import tempfile
import wave
from pathlib import Path

TAXA = 44100
TAU = 2 * math.pi
TOM = 0  # semitons acima de lá menor: muda com --tom, na música e em todo efeito que tem nota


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


def corda(hz, dur, r):
    """Corda dedilhada (Karplus-Strong): um estalo de ruído dá voltas em uma fila, e cada volta sai mais macia. A volta tem o tamanho de uma onda da nota."""
    volta = TAXA / hz - 0.5  # a média de duas amostras vizinhas atrasa meia amostra
    n = int(volta)
    resto = volta - n  # nota aguda tem volta curta: sem a parte quebrada, ela desafina
    perda = 0.001 ** (1 / (hz * dur))  # cai 60 dB em 'dur' segundos; a nota aguda, um pouco antes, porque a média também tira força dela
    s = [r.choice((-1.0, 1.0)) for _ in range(n)]
    media = sum(s) / n
    s = [0.0, 0.0] + [x - media for x in s]  # a média do sorteio não sai da fila: vira um degrau que ninguém ouve, e come o volume da nota
    for i in range(n + 2, int(dur * TAXA)):
        s.append(perda * 0.5 * ((1 - resto) * s[i - n] + s[i - n - 1] + resto * s[i - n - 2]))
    return [x * envelope(i / TAXA, dur, 0.001, 0) for i, x in enumerate(s)]


def somar(*camadas):
    """Mistura (sinal, volume, atraso em segundos)."""
    n = max(len(s) + int(a * TAXA) for s, _, a in camadas)
    saida = [0.0] * n
    for s, v, a in camadas:
        d = int(a * TAXA)
        for i, x in enumerate(s):
            saida[d + i] += x * v
    return saida


def volume(s):
    """Volume médio dos trechos com som, em dB. É a mesma conta do volume.py da skill sound-mix."""
    b = int(TAXA * 0.05)
    pot = [sum(x * x for x in s[i:i + b]) / len(s[i:i + b]) for i in range(0, len(s), b)]
    alto = [p for p in pot if p > max(pot) * 0.01] or pot
    return 10 * math.log10(max(1e-12, sum(alto) / len(alto)))


def normalizar(s, alvo=-18.0, pico=0.8):
    """Iguala pelo volume médio, porque a onda quadrada soa muito mais alta que o ruído de mesmo pico. O pico é só o teto."""
    ganho = min(10 ** ((alvo - volume(s)) / 20), pico / max(1e-9, max(abs(x) for x in s)))
    return [x * ganho for x in s]


def nota(midi):
    return 440.0 * 2 ** ((midi + TOM - 69) / 12)


# Cada efeito recebe um Random, para o ruído, e a afinação 'a', que multiplica todas as alturas.
EFEITOS = {
    "pulo": lambda r, a: varrer(0.22, 240 * a, 620 * a, "quadrada", 3),
    "pouso": lambda r, a: somar((ruido(0.14, 900 * a, 120 * a, r, 6), 1, 0), (varrer(0.12, 130 * a, 55 * a, "seno", 5), 0.9, 0)),
    "moeda": lambda r, a: somar((varrer(0.08, nota(83) * a, nota(83) * a, "quadrada", 1), 0.6, 0), (varrer(0.38, nota(88) * a, nota(88) * a, "quadrada", 5), 0.6, 0.07)),
    "tiro": lambda r, a: somar((varrer(0.16, 1500 * a, 140 * a, "serra", 5, 0.5), 0.7, 0), (ruido(0.1, 7000 * a, 800 * a, r, 7), 0.6, 0)),
    "impacto": lambda r, a: somar((ruido(0.18, 3500 * a, 200 * a, r, 8), 0.8, 0), (varrer(0.2, 190 * a, 45 * a, "seno", 6), 1, 0)),
    "explosao": lambda r, a: somar((ruido(1.3, 2600 * a, 70 * a, r, 5), 1, 0), (varrer(0.9, 95 * a, 28 * a, "seno", 4), 0.9, 0), (ruido(0.05, 9000 * a, 3000 * a, r, 3), 0.5, 0)),
    "dano": lambda r, a: varrer(0.28, 420 * a, 110 * a, "serra", 4, 1, 0.12),
    "powerup": lambda r, a: somar(*[(varrer(0.13, nota(n) * a, nota(n) * a, "quadrada", 2), 0.5, i * 0.07) for i, n in enumerate((60, 64, 67, 72, 76))]),
    "viola": lambda r, a: somar((corda(nota(69) * a, 1.2, r), 0.8, 0), (corda(nota(81) * a * 1.003, 0.9, r), 0.4, 0.012)),  # corda em par: a segunda, uma oitava acima e um fio fora
    "clique": lambda r, a: varrer(0.045, 1100 * a, 800 * a, "triangular", 4),
    "passo": lambda r, a: ruido(0.09, 1400 * a * r.uniform(0.7, 1.3), 250 * a, r, 8),
}


# Efeito com nota: quantos semitons ele pode subir inteiro sem sair do tom da música.
DEGRAUS = {"moeda": (0, 1, 3, 5, 8, 10), "powerup": (0, 5, 7), "viola": (0, 3, 5, 7, 10)}


def efeito(nome, r, v=1, n=1):
    """Variação v de n. Som sem nota vai de -5% a +5% em passos iguais: se fosse sorteado, dois poderiam sair quase iguais.
    Som com nota sobe a escala: 5% é quase um semitom, e por cima da música soa desafinado."""
    if nome in DEGRAUS:
        d = DEGRAUS[nome]
        semitons = d[(v - 1) % len(d)] + 12 * ((v - 1) // len(d))
        a = 2 ** (semitons / 12) * (1 if n > 1 else r.uniform(0.997, 1.003))
    else:
        a = 0.95 + 0.1 * (v - 1) / (n - 1) if n > 1 else r.uniform(0.95, 1.05)
    return EFEITOS[nome](r, a)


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


class SemChiado(random.Random):
    """Cala o ruído, para o teste medir só a altura da parte afinada."""

    def uniform(self, a, b):
        return 0.0 if (a, b) == (-1, 1) else super().uniform(a, b)


def altura(s):
    """Frequência média dos 5 primeiros ciclos, em Hz."""
    subidas = [i for i, (x, y) in enumerate(zip(s, s[1:])) if x <= 0 < y][:6]
    return 5 * TAXA / (subidas[5] - subidas[0])


def desvio(s, hz):
    """Quantos centésimos de semitom o som está longe de hz: compara o som com ele mesmo quatro ondas depois. Serve para corda, que passa por zero várias vezes em cada onda."""
    de, p = int(0.15 * TAXA), 4 * TAXA / hz
    atrasos = range(int(p * 0.94), int(p * 1.06) + 2)
    c = [sum(x * y for x, y in zip(s[de:de + 1500], s[de + n:])) for n in atrasos]
    k = max(range(1, len(c) - 1), key=c.__getitem__)
    return 1200 * math.log2(p / (atrasos[k] + (c[k - 1] - c[k + 1]) / (2 * (c[k - 1] - 2 * c[k] + c[k + 1]))))


def testar():
    for hz in (110, 440, 1318.5):
        s = corda(hz, 1.0, random.Random(1))
        assert abs(desvio(s, hz)) < 1, f"a corda de {hz} Hz desafinou {desvio(s, hz):.1f} centésimos de semitom"
        cai = 10 * math.log10(sum(x * x for x in s[4410:8820]) / sum(x * x for x in s[26460:30870]))
        assert 28 < cai < (40 if hz < 1000 else 65), f"a corda de {hz} Hz caiu {cai:.0f} dB em 0,5 s, e o pedido são 30, mais o que a nota aguda perde sozinha"
    for v in range(8):
        x = corda(440, 1.0, random.Random(v))[6615:6615 + 2005]  # 20 ondas inteiras
        surdo = (sum(x) / len(x)) ** 2 / (sum(y * y for y in x) / len(x))
        assert surdo < 0.01, f"a corda carrega um degrau surdo: {surdo:.0%} da força dela não se ouve"
    for nome in EFEITOS:
        s = normalizar(efeito(nome, random.Random(1)))
        assert 0.03 < len(s) / TAXA < 2, f"{nome}: duração estranha"
        assert max(map(abs, s)) < 0.8 + 1e-6, f"{nome}: pico acima do teto"
        assert abs(volume(s) + 18) < 2, f"{nome}: volume longe do conjunto, {volume(s):.1f} dB"
        assert abs(s[0]) < 0.05 and abs(s[-1]) < 0.02, f"{nome}: estala no começo ou no fim"
        assert efeito(nome, random.Random(3)) == efeito(nome, random.Random(3)), f"{nome}: não é determinístico"
        assert efeito(nome, random.Random(3)) != efeito(nome, random.Random(4)), f"{nome}: outra semente deu o mesmo som"
        if nome == "viola":
            tortos = [desvio(efeito(nome, random.Random(v), v, 5), 440 * 2 ** (d / 12)) for v, d in enumerate((0, 3, 5, 7, 10), 1)]
            assert max(map(abs, tortos)) < 5, f"viola: variação fora da escala de lá menor, em centésimos de semitom: {tortos}"
        elif nome in DEGRAUS:
            n = [69 + 12 * math.log2(altura(efeito(nome, SemChiado(v), v, 4)) / 440) for v in (1, 2, 3, 4)]
            assert all(abs(x - round(x)) < 0.2 and round(x) % 12 in (9, 11, 0, 2, 4, 5, 7) for x in n), f"{nome}: variação fora de lá menor, notas {n}"
            assert all(y - x > 0.8 for x, y in zip(n, n[1:])), f"{nome}: as variações não sobem a escala, notas {n}"
            solto = 69 + 12 * math.log2(altura(efeito(nome, random.Random(4))) / 440)
            assert abs(solto - round(solto)) < 0.2, f"{nome}: sozinho, sai desafinado, nota {solto:.2f}"
        elif nome != "passo":  # é só ruído: não tem altura para medir
            h = [altura(efeito(nome, SemChiado(v), v, 4)) for v in (1, 2, 3, 4)]
            assert all(1.02 < y / x < 1.10 for x, y in zip(h, h[1:])), f"{nome}: variações com a mesma altura, {h}"
    # Confere a afinação contando cruzamentos por zero em 1 s de lá 440.
    s = varrer(1.0, 440, 440, "seno", 0)
    zeros = sum(1 for x, y in zip(s, s[1:]) if x < 0 <= y)
    assert abs(zeros - 440) <= 2, f"desafinado: {zeros} Hz"
    # Um tom que desliza de 200 a 800 Hz em 1 s dá 600 / ln(4) = 433 voltas. Com sin(2*pi*f(t)*t), daria 800 e terminaria em 1909 Hz.
    s = varrer(1.0, 200, 800, "seno", 0)
    voltas = sum(1 for x, y in zip(s, s[1:]) if x < 0 <= y)
    assert abs(voltas - 433) <= 2, f"o tom que desliza desafinou: {voltas} voltas em 1 s"
    m = normalizar(musica(7, 160, 2))
    assert max(map(abs, m)) < 0.8 + 1e-6, "musica: pico acima do teto"
    assert len(m) == 3 * TAXA, "o loop não fecha em compassos inteiros"  # 2 compassos de 4 batidas a 160 BPM
    # Com o loop fechado, o degrau é de 0,000004. Com a cauda das notas cortada em vez de dar a volta, é de 0,006.
    assert abs(m[0] - m[-1]) < 0.0005, f"o loop estala na emenda, com degrau de {abs(m[0] - m[-1]):.4f}"
    assert abs(volume(m) + 18) < 2, f"musica: volume longe do conjunto, {volume(m):.1f} dB"
    lenta = volume(normalizar(musica(7, 60, 2)))  # sobra silêncio entre as batidas, e o pico chega ao teto antes do volume médio
    assert -21 < lenta < -17.9, f"musica lenta: volume longe do conjunto, {lenta:.1f} dB"
    with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()):  # o que a pessoa roda é o comando, e não a função
        main(["moeda", "--variacoes", "4", "-o", d])
        arquivos = sorted(Path(d).glob("*.wav"))
        assert len(arquivos) == 4 and len({a.read_bytes() for a in arquivos}) == 4, "o comando gravou variações iguais"
        def nota_da_moeda(*mais):
            main(["moeda", *mais, "-o", d])
            with wave.open(str(Path(d) / "moeda.wav")) as w:
                return 12 * math.log2(altura([x / 32768 for x in array.array("h", w.readframes(4000))]))
        assert abs(nota_da_moeda("--tom", "3") - nota_da_moeda() - 3) < 0.2, "o comando ignorou o --tom"
        loops = []
        for semente in ("7", "8"):
            main(["musica", "--bpm", "160", "--semente", semente, "-o", d])
            loops.append((Path(d) / "musica.wav").read_bytes())
        with wave.open(str(Path(d) / "musica.wav")) as w:
            assert w.getnframes() == 12 * TAXA, f"o comando ignorou o --bpm: {w.getnframes() / TAXA:.2f} s"  # 8 compassos de 4 batidas a 160 BPM
        assert loops[0] != loops[1], "o comando ignorou a --semente"
    print("ok")


def main(argv=None):
    global TOM
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("nomes", nargs="*")
    p.add_argument("-o", "--pasta", default=".")
    p.add_argument("--variacoes", type=int, default=1)
    p.add_argument("--semente", type=int, default=7)
    p.add_argument("--bpm", type=float, default=132)
    p.add_argument("--tom", type=int, default=0, help="semitons acima de lá menor, na música e nos efeitos com nota")
    p.add_argument("--lista", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    TOM = a.tom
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
            sinal = musica(a.semente + v - 1, a.bpm) if nome == "musica" else efeito(nome, random.Random(a.semente + v), v, a.variacoes)
            arq = pasta / (f"{nome}.wav" if a.variacoes == 1 else f"{nome}_{v}.wav")
            print(f"{arq}  {gravar(arq, sinal) / 1024:.0f} KB  {len(sinal) / TAXA:.2f} s")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
