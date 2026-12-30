#!/usr/bin/env python3
"""Mede pico e volume médio dos sons do jogo e aponta o que está fora do conjunto.

Uso:
  python3 volume.py sons/*.wav musica/*.ogg
  python3 volume.py --teste

Lê WAV sozinho (8, 16, 24 e 32 bits, inteiro ou float). OGG, MP3, M4A e FLAC precisam do ffmpeg instalado.
O arquivo que não der para ler é pulado com aviso, os outros são medidos, e o programa sai com código 1.
O volume é RMS dos trechos com som, em dBFS. Serve para comparar arquivos entre si; não é LUFS.
"""
import argparse
import array
import math
import operator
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
        a.append("começa ou termina fora de zero: vai estalar")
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
        def gravar(nome, formato, bits, dados, canais=1):
            cab = struct.pack("<HHIIHH", formato, canais, 22050, 22050 * canais * bits // 8, canais * bits // 8, bits)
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
        if shutil.which("ffmpeg"):
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", lote[0], "-c:a", "libvorbis", str(ogg)], check=True)
            assert abs(medir(ogg, "ffmpeg")["rms"] - a["rms"]) < 0.5, "OGG medido errado"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivos", nargs="*")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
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
