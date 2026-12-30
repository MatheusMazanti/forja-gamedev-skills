#!/usr/bin/env python3
"""Mede pico e volume médio dos sons do jogo e aponta o que está fora do conjunto. Mede também o jogo inteiro, em LUFS.

Uso:
  python3 volume.py sons/*.wav musica/*.ogg
  python3 volume.py --jogo partida.wav --alvo -18     (uma gravação do que o jogador ouve; diz quanto subir ou baixar)
  python3 volume.py --teste

Lê WAV sozinho (8, 16, 24 e 32 bits, inteiro ou float). OGG, MP3, M4A e FLAC precisam do ffmpeg instalado.
O arquivo que não der para ler é pulado com aviso, os outros são medidos, e o programa sai com código 1.
O volume dos arquivos é RMS dos trechos com som, em dBFS: serve para comparar um com o outro, mesmo os curtos.
O do jogo é o LUFS integrado da ITU-R BS.1770, que pesa o ouvido e ignora o silêncio. Pede pelo menos 0,4 s de som.
"""
import argparse
import array
import math
import operator
import random
import re
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path


def ler_wav(d):
    """Recebe os bytes de um WAV e devolve (taxa, canais, amostras, valor máximo)."""
    fmt = dados = None
    i = 12
    while i + 8 <= len(d) and dados is None:
        tipo, n = struct.unpack("<4sI", d[i:i + 8])
        if tipo == b"fmt ":
            fmt = d[i + 8:i + 8 + n]
        elif tipo == b"data":
            dados = d[i + 8:i + 8 + n]
        i += 8 + n + (n & 1)
    if fmt is None or len(dados or b"") < 8:
        raise ValueError("WAV vazio ou incompleto")
    formato, canais, taxa, _, _, bits = struct.unpack("<HHIIHH", fmt[:16])
    if formato == 0xFFFE:  # WAV extensível: é assim que o ffmpeg grava 24 bits
        formato = struct.unpack("<H", fmt[24:26])[0]
    if (formato, bits) == (1, 8):
        return taxa, canais, array.array("h", (b - 128 for b in dados)), 127
    if (formato, bits) == (1, 24):
        q = bytearray(len(dados) // 3 * 4)
        for k in range(3):
            q[k + 1::4] = dados[k:len(dados) // 3 * 3:3]
        dados, bits = bytes(q), 32
    tipo = {(1, 16): "h", (1, 32): "i", (3, 32): "f", (3, 64): "d"}.get((formato, bits))
    if not tipo:
        raise ValueError(f"WAV de formato {formato} com {bits} bits não é suportado")
    s = array.array(tipo)
    s.frombytes(dados[:len(dados) // s.itemsize * s.itemsize])
    if sys.byteorder == "big":
        s.byteswap()
    return taxa, canais, s, 1.0 if formato == 3 else 2 ** (bits - 1)


def ler_som(caminho, ffmpeg):
    d = Path(caminho).read_bytes()
    if d[:4] == b"RIFF" and d[8:12] == b"WAVE":
        return ler_wav(d)
    if not ffmpeg:
        raise ValueError("não é WAV, e o ffmpeg não está instalado: instale-o ou converta o arquivo para WAV")
    r = subprocess.run([ffmpeg, "-nostdin", "-v", "error", "-i", str(caminho), "-c:a", "pcm_f32le", "-f", "wav", "-"], capture_output=True)
    if r.returncode or not r.stdout:
        raise ValueError("o ffmpeg não conseguiu ler: não parece ser um arquivo de som")
    return ler_wav(r.stdout)


def lufs(s, canais, taxa, cheio=1.0):
    """LUFS integrado da ITU-R BS.1770, para mono e estéreo: filtro K, blocos de 400 ms a cada 100 ms e duas portas, que tiram o silêncio da média."""
    k, q = math.tan(math.pi * 1681.974450955533 / taxa), 0.7071752369554196  # as constantes do f_ebur128.c do FFmpeg, que servem para qualquer taxa
    vh = 10 ** (3.999843853973347 / 20)
    vb, n = vh ** 0.4996667741545416, 1 + k / q + k * k
    agudos = [(vh + vb * k / q + k * k) / n, 2 * (k * k - vh) / n, (vh - vb * k / q + k * k) / n, 2 * (k * k - 1) / n, (1 - k / q + k * k) / n]
    k, q = math.tan(math.pi * 38.13547087602444 / taxa), 0.5003270373238773
    n = 1 + k / q + k * k
    graves = [1.0, -2.0, 1.0, 2 * (k * k - 1) / n, (1 - k / q + k * k) / n]
    passo = round(taxa / 10)
    partes = [0.0] * (len(s) // canais // passo)  # energia de cada 100 ms, com os canais somados
    for c in range(canais):
        x = [v / cheio for v in s[c::canais]]
        for b0, b1, b2, a1, a2 in (agudos, graves):
            z1 = z2 = 0.0
            for i, v in enumerate(x):
                y = b0 * v + z1
                z1, z2 = b1 * v - a1 * y + z2, b2 * v - a2 * y
                x[i] = y
        for i in range(len(partes)):
            b = x[i * passo:(i + 1) * passo]
            partes[i] += sum(map(operator.mul, b, b)) / passo
    volume = lambda e: -0.691 + 10 * math.log10(max(e, 1e-12))
    media = lambda b: sum(b) / len(b) if b else 0.0
    blocos = [e for e in (sum(partes[i:i + 4]) / 4 for i in range(len(partes) - 3)) if volume(e) > -70]
    return volume(media([e for e in blocos if volume(e) > volume(media(blocos)) - 10]))


def conselho(volume, pico, alvo):
    """O que fazer com a gravação do jogo inteiro. O ganho entra ANTES do limitador."""
    falta = alvo - volume
    if volume < -70:
        return "sem som para medir: a gravação está muda, ou tem menos de 0,4 s"
    if abs(falta) <= 2:
        return "no alvo, com a folga de 2 LU"
    sobra = pico + falta + 1  # o pico precisa parar 1 dB antes do máximo
    return f"{'suba' if falta > 0 else 'baixe'} {abs(falta):.1f} dB, antes do limitador" + (f"; {sobra:.1f} dB do pico vão ficar no limitador" if falta > 0 and sobra > 0 else "") + ("; é muito: baixe antes os sons que furam" if falta > 0 and sobra > 6 else "")


def medir(caminho, ffmpeg=None):
    taxa, canais, s, cheio = ler_som(caminho, ffmpeg)
    pico = max(max(s), -min(s)) / cheio
    bloco = max(1, int(taxa * canais * 0.05))
    pot = [sum(map(operator.mul, b, b)) / len(b) / cheio ** 2 for b in (s[i:i + bloco] for i in range(0, len(s), bloco))]
    alto = [p for p in pot if p > max(pot) * 0.01] or pot  # ignora silêncio e cauda
    db = lambda v: 20 * math.log10(max(v, 1e-6))
    inicio = next((i for i, x in enumerate(s) if abs(x) > 0.01 * cheio), 0) / canais / taxa
    estouro = sum(1 for x in s if abs(x) >= 0.9999 * cheio) / len(s)
    return dict(pico=db(pico), rms=db(math.sqrt(sum(alto) / len(alto))), seg=len(s) / canais / taxa, atraso=inicio, estouro=estouro, estalo=max(abs(s[0]), abs(s[-1])) > 0.05 * cheio)


def avisos(m, mediana):
    a = []
    if m["estouro"] > 0.0005:
        a.append("distorcido: amostras no máximo")
    if abs(m["rms"] - mediana) > 6:
        a.append(f"{m['rms'] - mediana:+.0f} dB em relação à mediana")
    if m["atraso"] > 0.03:
        a.append(f"{m['atraso'] * 1000:.0f} ms de silêncio no começo: parece atraso do controle")
    if m["estalo"]:
        a.append("começa ou termina fora de zero: vai estalar, a não ser que seja um laço que emenda")
    return a


def medir_todos(arquivos, ffmpeg):
    """Um arquivo ruim no lote não pode esconder a medida dos outros."""
    medidas, pulados = {}, {}
    for f in arquivos:
        try:
            medidas[f] = medir(f, ffmpeg)
        except (struct.error, ZeroDivisionError):  # cabeçalho cortado, ou com zero canais ou zero amostras por segundo
            pulados[f] = "WAV danificado: exporte o arquivo de novo"
        except (OSError, ValueError) as e:
            pulados[f] = "arquivo não encontrado" if isinstance(e, FileNotFoundError) else str(e)
    return medidas, pulados


def testar():
    with tempfile.TemporaryDirectory() as d:
        def gravar(nome, formato, bits, dados, canais=1, taxa=22050):
            cab = struct.pack("<HHIIHH", formato, canais, taxa, taxa * canais * bits // 8, canais * bits // 8, bits)
            (Path(d) / nome).write_bytes(b"RIFF" + struct.pack("<I", 28 + len(dados)) + b"WAVEfmt " + struct.pack("<I", 16) + cab + b"data" + struct.pack("<I", len(dados)) + dados)
            return str(Path(d) / nome)

        def onda(amp, silencio=0.0):
            n = 22050
            return [0.0] * int(silencio * n) + [max(-1, min(1, amp * math.sin(i * 0.06))) * min(1, i / 200, (n - i) / 200) for i in range(n)]

        def criar(nome, amp, silencio=0.0):
            v = onda(amp, silencio)
            return medir(gravar(nome, 1, 16, struct.pack(f"<{len(v)}h", *(int(x * 32767) for x in v))))
        a = criar("a.wav", 0.5)
        assert abs(a["pico"] + 6.02) < 0.1 and abs(a["rms"] + 9.03) < 0.3, f"pico ou volume médio errado: {a}"
        assert not avisos(a, a["rms"]), f"acusou um arquivo bom: {avisos(a, a['rms'])}"
        aviso = lambda m: " ".join(avisos(m, a["rms"]))
        assert "-14 dB em relação" in aviso(criar("b.wav", 0.1)), "um arquivo 14 dB mais baixo passou sem aviso"
        longo = criar("c.wav", 0.5, 2.0)
        assert "2000 ms de silêncio" in aviso(longo), "silêncio no começo passou sem aviso"
        assert abs(longo["rms"] - a["rms"]) < 0.3, f"o silêncio entrou na conta do volume médio: {longo['rms']:.1f} dB"
        assert "distorcido" in aviso(criar("d.wav", 3)), "arquivo distorcido passou sem aviso"
        gravado = lambda nome, v: medir(gravar(nome, 1, 16, struct.pack(f"<{len(v)}h", *(int(x * 32767) for x in v))))
        for lado, nome in ((1, "cima"), (-1, "baixo")):  # onda torta: o pico está de um lado só
            torto = gravado(f"{nome}.wav", [lado * max(x, -0.1) for x in onda(0.5)])
            assert abs(torto["pico"] + 6.02) < 0.1, f"o pico para {nome} não contou: {torto['pico']:.1f} dB"
        chiado = gravado("chiado.wav", [0.002 * (-1) ** i for i in range(44100)] + onda(0.5))
        assert abs(chiado["rms"] - a["rms"]) < 0.3, f"o chiado de fundo entrou na conta do volume médio: {chiado['rms']:.1f} dB"
        assert not avisos(gravado("raspou.wav", [1.0] * 4 + onda(0.5) + [0.0]), a["rms"])[0].startswith("distorcido"), "quatro amostras no máximo não são distorção"
        cortado = medir(gravar("e.wav", 1, 16, struct.pack("<4000h", *(int(x * 32767) for x in onda(0.5)[:4000]))))
        assert "fora de zero" in aviso(cortado), "arquivo cortado no meio da onda passou sem aviso"
        # O mesmo som em outros formatos precisa dar a mesma medida.
        v = onda(0.5)
        lote = [
            str(Path(d) / "a.wav"),
            gravar("8.wav", 1, 8, bytes(int(x * 127 + 128.5) for x in v)),
            gravar("24.wav", 1, 24, b"".join(int(x * 8388607).to_bytes(3, "little", signed=True) for x in v)),
            gravar("32.wav", 1, 32, struct.pack(f"<{len(v)}i", *(int(x * 2147483647) for x in v))),
            gravar("float.wav", 3, 32, struct.pack(f"<{len(v)}f", *v)),
        ]
        m, pulados = medir_todos(lote, None)
        assert not pulados and all(abs(x["rms"] - a["rms"]) < 0.2 and abs(x["pico"] - a["pico"]) < 0.2 for x in m.values()), f"WAV de 8, 24 ou 32 bits medido errado: {pulados or m}"
        v = onda(0.5, 0.02)
        mono, dois = medir(gravar("mono.wav", 1, 16, struct.pack(f"<{len(v)}h", *(int(x * 32767) for x in v)))), medir(gravar("estereo.wav", 1, 16, struct.pack(f"<{2 * len(v)}h", *(int(x * 32767) for x in v for _ in "LR")), 2))
        assert mono["atraso"] > 0.02 and all(abs(mono[k] - dois[k]) < 0.02 * (k in ("pico", "rms")) + 1e-6 for k in mono), f"o mesmo som em estéreo deu outra medida: {mono} e {dois}"
        ogg = Path(d) / "x.ogg"
        ogg.write_bytes(b"OggS" + bytes(60))
        try:
            m, pulados = medir_todos([str(ogg), str(Path(d) / "nada.wav"), *lote], None)
        except (OSError, ValueError) as e:
            raise AssertionError(f"um arquivo ilegível derrubou o lote: {e}") from e
        assert len(m) == 5 and len(pulados) == 2 and "ffmpeg" in pulados[str(ogg)], pulados
        # Cabeçalho estragado de um jeito que o struct ou a conta não aceitam.
        cab, som = struct.pack("<HHIIHH", 1, 1, 22050, 44100, 2, 16), b"data" + struct.pack("<I", 64) + bytes(range(64))
        danificados = {"fmt cortado": cab[:12], "extensível sem a extensão": b"\xfe\xff" + cab[2:], "zero canais": cab[:2] + b"\0\0" + cab[4:], "taxa zero": cab[:4] + bytes(4) + cab[8:], "sem som": cab}
        for nome, c in danificados.items():
            ruim = Path(d) / f"{nome}.wav"
            ruim.write_bytes(b"RIFF" + bytes(4) + b"WAVEfmt " + struct.pack("<I", len(c)) + c + (som if nome != "sem som" else b"data\1\0\0\0\0"))
            try:
                m, pulados = medir_todos([str(ruim), lote[0]], None)
            except Exception as e:
                raise AssertionError(f"WAV danificado derrubou o lote: {nome}, {e!r}") from e
            assert list(m) == [lote[0]] and "WAV" in pulados[str(ruim)], f"WAV danificado derrubou o lote: {nome}, {pulados}"
        # O jogo inteiro. Pela definição da norma, um seno de 997 Hz no máximo, em um canal só, dá -3,01 LUFS. Em dois canais, 3,01 a mais.
        seno = lambda amp, seg, taxa: [amp * math.sin(math.tau * 997 * i / taxa) for i in range(int(seg * taxa))]
        for taxa in (48000, 22050):
            assert abs(lufs(seno(1, 1, taxa), 1, taxa) + 3.01) < 0.1, f"LUFS errado em {taxa} Hz: {lufs(seno(1, 1, taxa), 1, taxa):.2f}, e a norma dá -3,01"
        fala = seno(0.1, 2, 22050)
        assert abs(lufs([x for v in fala for x in (v, v)], 2, 22050) + 20) < 0.1, "LUFS errado em estéreo: os canais somam"
        assert lufs([0.1 * math.sin(math.tau * 40 * i / 22050) for i in range(44100)], 1, 22050) < -26, "LUFS sem o filtro K: o grave de 40 Hz contou inteiro"
        assert abs(lufs(fala + [0.0] * 22050 * 6 + seno(0.01, 6, 22050), 1, 22050) + 23.1) < 0.4, "LUFS sem as portas: o silêncio e o trecho baixo entraram na média"
        assert "suba 8.0 dB" in conselho(-26, -12, -18) and "do pico" not in conselho(-26, -12, -18), conselho(-26, -12, -18)
        assert "5.0 dB do pico" in conselho(-26, -4, -18) and "baixe 4.0 dB" in conselho(-14, -1, -18) and "no alvo" in conselho(-19, -3, -18) and "é muito" in conselho(-30, -4, -18) and "muda" in conselho(lufs([0.0] * 9000, 1, 22050), -120, -18), "conselho errado para o ganho do jogo"
        if shutil.which("ffmpeg"):
            r = random.Random(3)  # ruído que muda de volume, grave de um lado e agudo do outro
            v = [x for i in range(44100 * 8) for g in [0.4 if i // 22050 % 5 < 2 else 0.03] for x in (g * math.sin(i * 0.01), g * r.uniform(-1, 1))]
            partida = gravar("partida.wav", 3, 32, struct.pack(f"<{len(v)}f", *v), 2, 44100)
            fala = subprocess.run(["ffmpeg", "-nostdin", "-hide_banner", "-nostats", "-i", partida, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
            dele = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", fala)[-1])
            assert abs(lufs(v, 2, 44100) - dele) < 0.1, f"LUFS diferente do ffmpeg: {lufs(v, 2, 44100):.2f} e {dele}"
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", lote[0], "-c:a", "libvorbis", str(ogg)], check=True)
            assert abs(medir(ogg, "ffmpeg")["rms"] - a["rms"]) < 0.5, "OGG medido errado"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--jogo", metavar="GRAVACAO", help="mede em LUFS uma gravação do que o jogador ouve")
    p.add_argument("--alvo", type=float, default=-18, help="volume alvo do jogo, em LUFS (padrão: -18)")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.jogo:
        try:
            taxa, canais, s, cheio = ler_som(a.jogo, shutil.which("ffmpeg"))
        except (OSError, ValueError, struct.error) as e:
            print(f"não deu para ler {a.jogo}: {e}")
            return 1
        v, pico = lufs(s, canais, taxa, cheio), 20 * math.log10(max(max(s), -min(s), 1e-6 * cheio) / cheio)
        print(f"{Path(a.jogo).name}: {v:.1f} LUFS, pico {pico:.1f} dB, {len(s) / canais / taxa:.0f} s. Alvo {a.alvo:g}: {conselho(v, pico, a.alvo)}")
        return 0
    if not a.arquivos:
        p.error("informe os arquivos de som")
    m, pulados = medir_todos(a.arquivos, shutil.which("ffmpeg"))
    if m:
        med = sorted(x["rms"] for x in m.values())[len(m) // 2]
    for f, x in m.items():
        print(f"{Path(f).name:28} pico {x['pico']:6.1f} dB  volume {x['rms']:6.1f} dB  {x['seg']:5.2f} s")
        for v in avisos(x, med):
            print(f"  ! {v}")
    for f, motivo in pulados.items():
        print(f"{Path(f).name:28} PULADO: {motivo}")
    return 1 if pulados else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
