#!/usr/bin/env python3
"""Confere um diálogo ramificado: beco sem saída, fala inalcançável, laço sem fim, condição que ninguém ativa, texto longo.

Uso:
  python3 dialogo.py dialogo.json [--max 140]
  python3 dialogo.py --teste

dialogo.json: { "inicio": "a", "nos": { "a": {"quem":"Lia","texto":"Oi.","opcoes":[{"texto":"Tchau","vai":"fim","se":"tem_chave","marca":"saiu"}]},
                                          "b": {"quem":"Lia","texto":"...","vai":"fim"} } }      ("fim" encerra)
"""
import argparse
import json
import sys
from pathlib import Path


def conferir(d, maximo=140, marcas_externas=()):
    nos, erros, avisos = d["nos"], [], []
    saidas = {n: ([o for o in x["opcoes"]] if x.get("opcoes") else [x] if "vai" in x else []) for n, x in nos.items()}
    for n, ss in saidas.items():
        if not ss:
            erros.append(f"{n}: beco sem saída (use vai: fim)")
        for s in ss:
            if s.get("vai") != "fim" and s.get("vai") not in nos:
                erros.append(f"{n}: aponta para '{s.get('vai')}', que não existe")
        if nos[n].get("opcoes") and all("se" in o for o in nos[n]["opcoes"]):
            erros.append(f"{n}: todas as opções têm condição; o jogador pode ficar sem nenhuma")
        if len(nos[n]["texto"]) > maximo:
            avisos.append(f"{n}: {len(nos[n]['texto'])} caracteres (máximo {maximo})")
        for o in nos[n].get("opcoes", []):
            if len(o["texto"]) > 60:
                avisos.append(f"{n}: opção longa demais para ler de relance")
    vistos, pilha = set(), [d["inicio"]]
    while pilha:
        n = pilha.pop()
        if n in vistos or n not in nos:
            continue
        vistos.add(n)
        pilha += [s.get("vai") for s in saidas[n]]
    erros += [f"{n}: inalcançável" for n in nos if n not in vistos]
    chega = {n for n in nos if any(s.get("vai") == "fim" for s in saidas[n])}
    while True:
        novos = {n for n in nos if n not in chega and any(s.get("vai") in chega for s in saidas[n])}
        if not novos:
            break
        chega |= novos
    erros += [f"{n}: não há caminho até o fim" for n in vistos - chega if saidas[n]]
    todas = [s for ss in saidas.values() for s in ss]
    marcas = {s["marca"] for s in todas if "marca" in s} | set(marcas_externas)
    erros += [f"condição '{c}' nunca é ativada" for c in sorted({s["se"].lstrip("!") for s in todas if "se" in s} - marcas)]
    return erros, avisos


def testar():
    ok = {"inicio": "a", "nos": {"a": {"quem": "L", "texto": "Oi.", "opcoes": [{"texto": "Vamos", "vai": "b", "marca": "foi"}, {"texto": "Não", "vai": "fim"}]}, "b": {"quem": "L", "texto": "Boa.", "vai": "fim"}}}
    assert conferir(ok) == ([], []), conferir(ok)
    casos = [(lambda d: d["nos"]["b"].pop("vai"), "beco"), (lambda d: d["nos"]["b"].update(vai="x"), "não existe"), (lambda d: d["nos"].update(z={"quem": "L", "texto": "?", "vai": "fim"}), "inalcançável"),
             (lambda d: d["nos"].update(b={"quem": "L", "texto": "?", "vai": "c"}, c={"quem": "L", "texto": "?", "vai": "b"}), "caminho até o fim"),
             (lambda d: [o.update(se="chave") for o in d["nos"]["a"]["opcoes"]], "sem nenhuma"), (lambda d: d["nos"]["a"]["opcoes"][0].update(se="chave"), "nunca é ativada")]
    for quebrar, esperado in casos:
        d = json.loads(json.dumps(ok))
        quebrar(d)
        assert any(esperado in e for e in conferir(d)[0]), f"não acusou: {esperado}"
    print("ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--max", type=int, default=140)
    p.add_argument("--marcas", default="", help="marcas ativadas fora do diálogo, separadas por vírgula")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args()
    if a.teste:
        return testar()
    if not a.arquivo:
        p.error("informe dialogo.json")
    erros, avisos = conferir(json.loads(Path(a.arquivo).read_text(encoding="utf-8")), a.max, [m for m in a.marcas.split(",") if m])
    for e in erros:
        print("ERRO ", e)
    for e in avisos:
        print("AVISO", e)
    print(f"{len(erros)} erro(s), {len(avisos)} aviso(s)")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.exit(main())
