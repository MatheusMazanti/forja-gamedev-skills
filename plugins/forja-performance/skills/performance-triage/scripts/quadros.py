#!/usr/bin/env python3
"""Lê tempos de quadro e diz se o problema é lentidão constante, parte dos quadros, engasgo ou queda gradual.

Uso:
  python3 quadros.py tempos.csv --alvo 60     (um tempo em ms por linha, ou a primeira coluna numérica do CSV)
  python3 quadros.py --teste
"""
import argparse
import contextlib
import io
import re
import sys
import tempfile
from pathlib import Path

# Monitor de 59 ou 59,94 Hz e navegador que arredonda o relógio para 1 ms passam do orçamento sem perder quadro.
TOLERANCIA_MS = 0.5
# Com VSync, cada quadro oscila em volta da batida do monitor. Em 895 quadros do Chromium a 60 Hz, o p99 ficou 2,4 ms acima dela.
OSCILACAO_MS = 3.5
# 3,5 ms são 21% do orçamento de 60 FPS. Acima de 60 FPS vale a mesma fatia: 3,5 ms fixos seriam 42% do quadro de 120 FPS e esconderiam trabalho a mais.
OSCILACAO_FATIA = 0.21


def ler(caminho):
    valores = []
    for linha in Path(caminho).read_text(encoding="utf-8").splitlines():
        for campo in re.split(r"[,;\t]", linha):
            try:
                valores.append(float(campo))
                break
            except ValueError:
                continue
    return valores


def percentil(ordenado, p):
    return ordenado[min(len(ordenado) - 1, int(p / 100 * len(ordenado)))]


def analisar(ms, alvo=60):
    orc = 1000 / alvo
    o = sorted(ms)
    p50, p95, p99 = (percentil(o, p) for p in (50, 95, 99))
    # 1,8 e não 2: com VSync, perder um quadro dá exatamente o dobro da mediana, ou um arredondamento a menos.
    engasgos = [i for i, x in enumerate(ms) if x > max(1.8 * p50, orc * 1.5)]
    quarto = max(1, len(ms) // 4)
    inicio, fim = sorted(ms[:quarto])[quarto // 2], sorted(ms[-quarto:])[quarto // 2]
    colada = abs(p50 - orc) <= TOLERANCIA_MS
    # Na oscilação, um quadro atrasado é seguido de um adiantado e a média (sem os quadros perdidos) fica na batida. Média acima dela é trabalho a mais.
    inteiros = [x for x in ms if x <= orc * 1.5] or [p50]
    oscila = colada and sum(inteiros) / len(inteiros) - max(p50, orc) <= 0.1
    limite = orc + (min(OSCILACAO_MS, OSCILACAO_FATIA * orc) if oscila else TOLERANCIA_MS)
    acima = sum(x > limite for x in ms) / len(ms)
    r = dict(quadros=len(ms), orcamento=orc, p50=p50, p95=p95, p99=p99, acima=acima, engasgos=len(engasgos), deriva=fim / inicio)
    d = r["diagnostico"] = []
    if fim > inicio * 1.25:
        d.append("piora com o tempo: vazamento, objetos que não somem ou aquecimento do aparelho")
    if p50 > orc + TOLERANCIA_MS:
        d.append(f"lento o tempo todo: falta cortar {p50 - orc:.1f} ms por quadro (separe CPU e GPU)")
    elif p95 > limite:
        d.append(f"lento em parte do tempo: {acima:.0%} dos quadros passam do orçamento e o p95 é {p95:.1f} ms; ache a cena ou a ação em que isso acontece")
    elif p99 > limite:
        d.append(f"picos: {acima:.1%} dos quadros passam do orçamento e o p99 é {p99:.1f} ms")
    if engasgos:
        dist = [b - a for a, b in zip(engasgos, engasgos[1:])]
        ritmo = len(dist) >= 3 and max(dist) - min(dist) <= 0.2 * (sum(dist) / len(dist))
        d.append("engasgos em intervalo regular: coleta de lixo ou tarefa periódica" if ritmo else "engasgos irregulares: carregamento, compilação de shader ou criação de objetos")
    if not d:
        d.append("dentro do orçamento")
    if colada:
        d.append("mediana colada no orçamento: VSync ligado ou nenhuma folga; estes tempos não dizem qual, meça sem VSync ou no profiler")
    return r


def testar():
    import random
    r = random.Random(1)
    base = [r.uniform(12, 14) for _ in range(1200)]
    diz = lambda ms, alvo=60: " | ".join(analisar(ms, alvo)["diagnostico"])
    assert diz(base) == "dentro do orçamento"
    gc = diz([x + (30 if i % 120 == 60 else 0) for i, x in enumerate(base)])
    assert "engasgos em intervalo regular" in gc, f"engasgos em intervalo regular sai como tarefa periódica: {gc}"
    solto = diz([x + (40 if i in (50, 77, 600, 1100) else 0) for i, x in enumerate(base)])
    assert "engasgos irregulares" in solto, f"engasgos sem ritmo saem como irregulares: {solto}"
    assert "lento o tempo todo" in diz([x * 2 for x in base])
    pior = diz([x * (1 + i / 1200) for i, x in enumerate(base)])
    assert "piora" in pior, f"tempo que cresce até o fim sai como piora: {pior}"

    # Tempos reais com VSync: o instante de cada quadro oscila em volta da batida do monitor.
    def vsync(hz, tremor=0.0, casas=2):
        t = [round(i * 1000 / hz + r.gauss(0, tremor), casas) for i in range(1801)]
        return [b - a for a, b in zip(t, t[1:])]
    for hz, alvo, tremor, casas in ((60, 60, 0, 2), (59.94, 60, 0.5, 2), (60, 60, 0.3, 0), (120, 120, 0, 0), (30, 30, 0.5, 2), (120, 120, 0.3, 2), (144, 144, 0, 0)):
        saida = diz(vsync(hz, tremor, casas), alvo)
        assert saida.startswith("dentro do orçamento") and "VSync" in saida, f"{alvo} FPS cravados com VSync não é lentidão: {saida}"
    assert "lento o tempo todo: falta cortar 16.7" in diz(vsync(30)), "30 FPS travados com alvo 60 é lentidão"

    # A mediana está boa em todos os casos; quem denuncia é a cauda.
    for nome, ms, espera in (
        ("8% dos quadros a 24 ms", [24 if i % 25 < 2 else x for i, x in enumerate(base)], "lento em parte do tempo: 8%"),
        ("2% dos quadros a 24 ms", [24 if i % 50 == 7 else x for i, x in enumerate(base)], "picos: 2.0%"),
        ("40% dos quadros a 20 ms, sem VSync", [20 if i % 5 < 2 else 16.4 for i in range(1200)], "lento em parte do tempo: 40%"),
        ("10% perdem o VSync", [33.33 if i % 10 == 7 else 16.67 for i in range(1200)], "lento em parte do tempo: 10%"),
        ("2% perdem o VSync", [33.33 if i % 50 == 7 else 16.67 for i in range(1200)], "picos: 2.0%"),
    ):
        assert espera in diz(ms), f"p95 e p99 acima do orçamento entram no diagnóstico: {nome} deu {diz(ms)}"
    # Jogo limitado a 60 ou 30 FPS que passa do orçamento sem chegar a perder um quadro inteiro.
    for uma_em, lento, alvo, espera in ((16, 24, 60, "lento em parte do tempo: 6%"), (12, 22, 60, "lento em parte do tempo: 8%"), (10, 20, 60, "lento em parte do tempo: 10%"),
                                        (5, 18.5, 60, "lento em parte do tempo: 20%"), (60, 24, 60, "picos: 1.7%"), (25, 45, 30, "picos: 4.0%")):
        saida = diz([lento if i % uma_em == 3 else round(1000 / alvo, 2) for i in range(1200)], alvo)
        assert espera in saida, f"cauda lenta com a mediana colada no orçamento: 1 em {uma_em} a {lento} ms com alvo {alvo} deu {saida}"
    # Limitador de FPS: o quadro depois do lento sai mais curto e a média fica na batida, como na oscilação do VSync. Só o tamanho do atraso separa os dois.
    for alvo, lento in ((90, 14), (120, 11.5), (144, 10)):
        batida = 1000 / alvo
        saida = diz([lento if i % 10 == 3 else 2 * batida - lento if i % 10 == 4 else batida for i in range(1200)], alvo)
        assert "lento em parte do tempo: 10%" in saida, f"cauda lenta com alvo acima de 60 FPS: 1 em 10 a {lento} ms com alvo {alvo} deu {saida}"
    assert "engasgos em intervalo regular" in diz([33.33 if i % 200 == 7 else 16.67 for i in range(1200)]), "um quadro perdido no VSync é engasgo"

    # O comando inteiro, com os três formatos de arquivo: um tempo por linha, como o baixar() do gravar.mjs; planilha com cabeçalho; e o que o gravador
    # da Unity escreve (demo/unity/AnelDeQuadrosTestes.cs confere o mesmo texto), com o aparelho na primeira linha e colunas vazias.
    unity = "# iPhone14.2 | Metal | 1170x2532\nms,total_ms,principal_ms,render_ms,gpu_ms,espera_ms,chamadas,setpass,gc_bytes,memoria_mb\n"
    with tempfile.TemporaryDirectory() as d:
        arq = Path(d) / "tempos.csv"
        for formato, texto in (("um tempo por linha", "\n".join(["25.00"] * 300)), ("com cabeçalho", "cena,ms,chamadas\n" + "rua,25.00,120\n" * 300),
                               ("da Unity", unity + "25.00,33.31,8.10,6.00,24.30,12.00,310,88,,512.00\n" * 150 + "25.00,,,,,,,,,\n" * 150)):
            arq.write_text(texto, encoding="utf-8")
            for alvo, espera in (("60", "lento o tempo todo: falta cortar 8.3 ms"), ("30", "dentro do orçamento")):
                with contextlib.redirect_stdout(io.StringIO()) as saida:
                    main([str(arq), "--alvo", alvo])
                assert "300 quadros" in saida.getvalue() and "p50 25.0 ms" in saida.getvalue(), f"o arquivo {formato} foi lido errado: {saida.getvalue()}"
                assert espera in saida.getvalue(), f"o --alvo {alvo} não valeu: {saida.getvalue()}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--alvo", type=float, default=60, help="FPS desejado")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.arquivo:
        p.error("informe o arquivo de tempos")
    ms = ler(a.arquivo)
    if len(ms) < 100:
        sys.exit(f"só {len(ms)} quadros; grave pelo menos 100 (o ideal são 30 s de jogo)")
    r = analisar(ms, a.alvo)
    print(f"{r['quadros']} quadros, orçamento de {r['orcamento']:.1f} ms")
    print(f"p50 {r['p50']:.1f} ms | p95 {r['p95']:.1f} ms | p99 {r['p99']:.1f} ms | acima do orçamento {r['acima']:.1%} | engasgos {r['engasgos']} | fim/início {r['deriva']:.2f}x")
    for d in r["diagnostico"]:
        print(f"- {d}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
