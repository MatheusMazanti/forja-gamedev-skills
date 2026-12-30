#!/usr/bin/env python3
"""Diz se uma escolha do jogo é decisão ou tarefa: compara repetir sempre a mesma opção com escolher conforme a situação.

Uso:
  python3 dominancia.py escolhas.json       (sai com 1 se uma opção vence sempre)
  python3 dominancia.py --exemplo > escolhas.json
  python3 dominancia.py --teste

escolhas.json: { "situacoes": {"carro inteiro": 3, "suspensão gasta": 1},
                 "opcoes": { "cortar": {"carro inteiro": 2, "suspensão gasta": -2}, "contornar": {"carro inteiro": 0, "suspensão gasta": 0} } }
  situacoes: quantas vezes cada uma aparece na partida.
  opcoes: quanto cada escolha rende ali, na mesma unidade (segundos, moedas, vida), já descontado o que ela custa depois.
"""
import argparse
import json
import sys
from pathlib import Path

EXEMPLO = {"situacoes": {"carro inteiro": 3, "suspensão gasta": 1}, "opcoes": {
    "cortar pela pedra": {"carro inteiro": 2, "suspensão gasta": -2},
    "contornar": {"carro inteiro": 0, "suspensão gasta": 0}}}


def comparar(e):
    """Devolve (total de cada opção repetida sempre, total de quem escolhe a melhor em cada situação)."""
    sit, op = e["situacoes"], e["opcoes"]
    for nome, rende in op.items():
        if set(rende) != set(sit):
            raise SystemExit(f"'{nome}' precisa de um valor para cada situação: {', '.join(sit)}")
    fixas = {nome: sum(peso * rende[s] for s, peso in sit.items()) for nome, rende in op.items()}
    return fixas, sum(peso * max(rende[s] for rende in op.values()) for s, peso in sit.items())


def avisos(e):
    fixas, decidindo = comparar(e)
    a, op = [], e["opcoes"]
    melhor = {s: max(rende[s] for rende in op.values()) for s in e["situacoes"]}
    sempre = [n for n, rende in op.items() if all(rende[s] == melhor[s] for s in melhor)]
    if sempre:
        a.append(f"tarefa, não decisão: '{sempre[0]}' é a melhor em toda situação")
    for n, rende in op.items():
        if n not in sempre and not any(rende[s] == melhor[s] for s in melhor):
            a.append(f"'{n}' nunca é a melhor: corte ou crie a situação em que ela vence")
    return a, fixas, decidindo


def testar():
    a, fixas, decidindo = avisos(EXEMPLO)
    assert not a, a
    assert fixas == {"cortar pela pedra": 4, "contornar": 0} and decidindo == 6, (fixas, decidindo)
    visual = json.loads(json.dumps(EXEMPLO))
    visual["opcoes"]["cortar pela pedra"] = {"carro inteiro": 3, "suspensão gasta": 3}  # dano só visual: a pedra não custa nada
    a, fixas, decidindo = avisos(visual)
    assert any("tarefa, não decisão: 'cortar pela pedra'" in x for x in a), "opção que vence em toda situação passou por decisão"
    assert decidindo == max(fixas.values()), "com uma opção dominante, pensar não pode render mais"
    sobra = json.loads(json.dumps(EXEMPLO))
    sobra["opcoes"]["parar"] = {"carro inteiro": -5, "suspensão gasta": -1}
    assert any("'parar' nunca é a melhor" in x for x in avisos(sobra)[0]), "opção inútil passou sem aviso"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--exemplo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if a.exemplo:
        return print(json.dumps(EXEMPLO, indent=1, ensure_ascii=False))
    if not a.arquivo:
        p.error("informe escolhas.json (veja --exemplo)")
    avs, fixas, decidindo = avisos(json.loads(Path(a.arquivo).read_text(encoding="utf-8")))
    for n, total in sorted(fixas.items(), key=lambda x: -x[1]):
        print(f"sempre '{n}': {total:g}")
    print(f"escolhendo conforme a situação: {decidindo:g}  (decidir vale {decidindo - max(fixas.values()):g})")
    for x in avs:
        print("!", x)
    return 1 if any(x.startswith("tarefa") for x in avs) else 0


if __name__ == "__main__":
    sys.exit(main())
