#!/usr/bin/env python3
"""Transforma os números do pulo em medidas de fase: vão máximo, confortável e difícil, por diferença de altura.

Uso:
  python3 alcance.py --velocidade 220 --altura 72 --subida 0.36 --queda 0.28 [--borda 0.10] [--bloco 16]
  python3 alcance.py --teste
"""
import argparse
import math
import sys


def vao(velocidade, altura, t_sobe, t_desce, desnivel=0.0):
    """Distância horizontal até pousar em uma plataforma 'desnivel' acima (+) ou abaixo (-). None se não alcança."""
    if desnivel > altura:
        return None
    g = 2 * altura / t_desce ** 2
    return velocidade * (t_sobe + math.sqrt(2 * (altura - desnivel) / g))


def testar():
    assert abs(vao(220, 72, 0.36, 0.28) - 220 * 0.64) < 1e-9
    assert vao(220, 72, 0.36, 0.28, 73) is None
    assert vao(220, 72, 0.36, 0.28, -100) > vao(220, 72, 0.36, 0.28) > vao(220, 72, 0.36, 0.28, 40)
    # Confere a fórmula contra uma simulação passo a passo.
    v, h, ts, td = 220, 72, 0.36, 0.28
    vy, y, x, dt = 2 * h / ts, 0.0, 0.0, 1 / 20000
    while True:
        vy -= (2 * h / ts ** 2 if vy > 0 else 2 * h / td ** 2) * dt
        y += vy * dt
        x += v * dt
        if vy < 0 and y <= 30:
            break
    assert abs(x - vao(v, h, ts, td, 30)) < 0.5
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--velocidade", type=float, default=220)
    p.add_argument("--altura", type=float, default=72)
    p.add_argument("--subida", type=float, default=0.36)
    p.add_argument("--queda", type=float, default=0.28)
    p.add_argument("--borda", type=float, default=0.10, help="tolerância de borda, em segundos")
    p.add_argument("--bloco", type=float, default=16, help="tamanho do bloco da grade")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    print(f"{'desnível':>10}{'ensino 50%':>12}{'normal 70%':>12}{'difícil 90%':>13}{'limite':>9}{'com borda':>11}   (em blocos de {a.bloco:g})")
    n = int(a.altura // a.bloco)
    for k in range(n, -5, -1):
        d = vao(a.velocidade, a.altura, a.subida, a.queda, k * a.bloco)
        if d is None:
            continue
        b = d / a.bloco
        print(f"{k:+10d}{b * .5:12.1f}{b * .7:12.1f}{b * .9:13.1f}{b:9.1f}{(d + a.velocidade * a.borda) / a.bloco:11.1f}")


if __name__ == "__main__":
    sys.exit(main())
