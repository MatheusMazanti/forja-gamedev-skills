#!/usr/bin/env python3
"""Transforma os números do pulo em medidas de fase: vão máximo, confortável e difícil, por diferença de altura.

O vão vai da beira de um chão à beira do outro. A largura do corpo soma: ele sai com o pé de trás e pousa com o da frente.
Pixels ou metros, desde que tudo esteja na mesma unidade.
"com borda" é o teto, com a tolerância de borda inteira e sem descontar a queda durante ela: vão que precisa barrar fica acima dele.

Uso:
  python3 alcance.py --velocidade 220 --altura 72 --subida 0.36 --queda 0.28 [--corpo 16] [--borda 0.10] [--bloco 16]
  python3 alcance.py --teste
"""
import argparse
import contextlib
import io
import math
import re
import sys
from pathlib import Path


def vao(velocidade, altura, t_sobe, t_desce, desnivel, corpo):
    """Maior vão até uma plataforma 'desnivel' acima (+) ou abaixo (-). corpo: a largura do personagem. None se não alcança."""
    if desnivel > altura:
        return None
    g = 2 * altura / t_desce ** 2
    return corpo + velocidade * (t_sobe + math.sqrt(2 * (altura - desnivel) / g))


def pular(v, h, ts, td, desnivel, corpo):
    """O mesmo pulo, passo a passo, como o jogo faz: x é a ponta da frente do corpo, e o pé de trás sai da beira em 0."""
    vy, y, x, dt = 2 * h / ts, 0.0, corpo, 1 / 20000
    while vy > 0 or y > desnivel:
        vy -= (2 * h / ts ** 2 if vy > 0 else 2 * h / td ** 2) * dt
        y += vy * dt
        x += v * dt
    return x


def testar():
    assert vao(220, 72, 0.36, 0.28, 73, 16) is None, "plataforma mais alta que o pulo passou por alcançável"
    for desnivel in (0, 30, 64, -100):
        conta, jogo = vao(220, 72, 0.36, 0.28, desnivel, 16), pular(220, 72, 0.36, 0.28, desnivel, 16)
        assert abs(conta - jogo) < 0.5, f"a conta do vão difere do pulo simulado: {conta:.1f} e {jogo:.1f}, com desnível {desnivel}"
    with contextlib.redirect_stdout(io.StringIO()) as saida:
        main("--velocidade 220 --altura 72 --subida 0.36 --queda 0.28 --corpo 16 --bloco 16".split())
    tabela = {int(l.split()[0]): [float(n) for n in l.split()[1:]] for l in saida.getvalue().splitlines()[1:]}
    assert list(tabela) == list(range(4, -5, -1)), f"a tabela não vai do bloco mais alto que o pulo alcança até 4 abaixo: {list(tabela)}"
    ensino, normal, dificil, limite, borda = tabela[0]
    assert abs(limite * 16 - pular(220, 72, 0.36, 0.28, 0, 16)) < 1, f"o limite da tabela não é o do pulo simulado: {limite} blocos"
    assert abs(borda - limite - 220 * 0.10 / 16) < 0.11, "a tolerância de borda não somou 0,10 s de corrida"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        texto = skill.read_text(encoding="utf-8")
        for nivel, frase in ((0, r"no mesmo nível, o limite é de"), (2, r"Para subir 2 blocos, o limite cai para")):
            dito = re.search(frase + r" ([\d,]+)\. Vão de ensino: ([\d,]+)\. Normal: ([\d,]+)\. Difícil: ([\d,]+)\.", texto)
            esperado = [tabela[nivel][k] for k in (3, 0, 1, 2)]
            assert dito and [float(n.replace(",", ".")) for n in dito.groups()] == esperado, f"o SKILL.md não traz os vãos que a tabela mostra: {tabela[nivel]}, com desnível {nivel}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--velocidade", type=float, default=220)
    p.add_argument("--altura", type=float, default=72)
    p.add_argument("--subida", type=float, default=0.36)
    p.add_argument("--queda", type=float, default=0.28)
    p.add_argument("--corpo", type=float, default=16, help="largura da colisão do personagem")
    p.add_argument("--borda", type=float, default=0.10, help="tolerância de borda, em segundos")
    p.add_argument("--bloco", type=float, default=16, help="tamanho do bloco da grade")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    print(f"{'desnível':>10}{'ensino 50%':>12}{'normal 70%':>12}{'difícil 90%':>13}{'limite':>9}{'com borda':>11}   (em blocos de {a.bloco:g})")
    for k in range(int(a.altura // a.bloco), -5, -1):  # da plataforma mais alta que o pulo alcança até 4 blocos abaixo
        b = vao(a.velocidade, a.altura, a.subida, a.queda, k * a.bloco, a.corpo) / a.bloco
        print(f"{k:+10d}{b * .5:12.1f}{b * .7:12.1f}{b * .9:13.1f}{b:9.1f}{b + a.velocidade * a.borda / a.bloco:11.1f}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
