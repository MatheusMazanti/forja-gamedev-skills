#!/usr/bin/env python3
"""Confere um diálogo ramificado: beco sem saída, fala inalcançável, laço sem fim, condição que ninguém ativa, escolha sem consequência, texto longo.

Uso:
  python3 dialogo.py dialogo.json [--max 140] [--marcas tem_chave] [--lidas mentiu]
  python3 dialogo.py --teste

dialogo.json: { "inicio": "a", "nos": { "a": {"quem":"Lia","texto":"Oi.","opcoes":[{"texto":"Tchau","vai":"fim","se":"tem_chave","marca":"saiu"}]},
                                          "b": {"quem":"Lia","texto":"...","vai":"fim"} } }      ("fim" encerra)
  marca: a escolha liga essa marca.  se: a opção só aparece com a marca ligada; "!tem_chave" pede a marca desligada.
"""
import argparse
import contextlib
import io
import itertools
import json
import re
import sys
import tempfile
from pathlib import Path


def nomes(se):
    """Os nomes que uma condição lê. "amizade>=3 e !mentiu", da skill dialogue-quests, lê amizade e mentiu."""
    return [re.split(r"[<>=]", t.strip().lstrip("!"))[0].strip() for t in (se or "").split(" e ") if t.strip()]


def efeito(o):
    """Duas opções dão no mesmo quando levam ao mesmo lugar e mudam as mesmas coisas."""
    return o.get("vai"), o.get("marca"), o.get("soma"), o.get("evento")


def sempre_sobra(opcoes):
    """Uma opção sem condição, ou um par oposto ('x' e '!x'), garante que o jogador tenha o que escolher."""
    se = {o.get("se") for o in opcoes}
    return None in se or any(f"!{c}" in se for c in se)


def conferir(d, maximo=140, marcas_externas=(), lidas_fora=()):
    nos, erros, avisos = d["nos"], [], []
    saidas = {n: ([o for o in x["opcoes"]] if x.get("opcoes") else [x] if "vai" in x else []) for n, x in nos.items()}
    for n, ss in saidas.items():
        if not ss:
            erros.append(f"{n}: beco sem saída (use vai: fim)")
        for s in ss:
            if s.get("vai") != "fim" and s.get("vai") not in nos:
                erros.append(f"{n}: aponta para '{s.get('vai')}', que não existe")
        if nos[n].get("opcoes") and not sempre_sobra(nos[n]["opcoes"]):
            erros.append(f"{n}: todas as opções têm condição; o jogador pode ficar sem nenhuma")
        if len(nos[n]["texto"]) > maximo:
            avisos.append(f"{n}: {len(nos[n]['texto'])} caracteres (máximo {maximo})")
        for o in nos[n].get("opcoes", []):
            if len(o["texto"]) > 60:
                avisos.append(f"{n}: opção longa demais para ler de relance")
        for x, y in itertools.combinations(nos[n].get("opcoes", []), 2):
            juntas = None in (x.get("se"), y.get("se")) or not sempre_sobra([x, y])  # com condições opostas, só uma aparece
            if juntas and efeito(x) == efeito(y):
                avisos.append(f"{n}: escolha falsa, '{x['texto']}' e '{y['texto']}' dão no mesmo")

    def alcance(n):
        """Falas que ainda podem aparecer quando a conversa chega em n, ela incluída."""
        vistos, pilha = set(), [n]
        while pilha:
            n = pilha.pop()
            if n in nos and n not in vistos:
                vistos.add(n)
                pilha += [s.get("vai") for s in saidas[n]]
        return vistos

    vistos = alcance(d["inicio"])
    erros += [f"{n}: inalcançável" for n in nos if n not in vistos]
    chega = {n for n in nos if any(s.get("vai") == "fim" for s in saidas[n])}
    while True:
        novos = {n for n in nos if n not in chega and any(s.get("vai") in chega for s in saidas[n])}
        if not novos:
            break
        chega |= novos
    erros += [f"{n}: não há caminho até o fim" for n in vistos - chega if saidas[n]]
    # A ordem conta: marca gravada depois da fala que a lê não muda nada nesta conversa.
    lidas = [(n, c) for n, ss in saidas.items() for s in ss for c in nomes(s.get("se"))]
    passos = [(n, s, alcance(s.get("vai"))) for n, ss in saidas.items() for s in ss] + [(n, x, alcance(n)) for n, x in nos.items() if x.get("opcoes")]
    gravadas = [(n, m, depois) for n, s, depois in passos for m in [*([s["marca"]] if "marca" in s else []), *s.get("soma", {})]]
    # Nome com ponto ou dois-pontos (peca.pronta, matou:lobo) é da missão ou do jogo, e não da conversa.
    erros += [f"{n}: condição '{c}' nunca é ativada antes desta fala" for n, c in lidas if c not in marcas_externas and not re.search(r"[.:]", c) and not any(c == m and n in depois for _, m, depois in gravadas)]
    avisos += [f"{n}: marca '{m}' é gravada e ninguém lê depois: a escolha não volta a aparecer" for n, m, depois in gravadas if m not in (*marcas_externas, *lidas_fora) and not any(c == m and x in depois for x, c in lidas)]
    return erros, avisos


def testar():
    ok = {"inicio": "a", "nos": {"a": {"quem": "L", "texto": "Oi.", "opcoes": [{"texto": "Vamos", "vai": "b", "marca": "foi"}, {"texto": "Não", "vai": "fim"}]}, "b": {"quem": "L", "texto": "Boa.", "vai": "fim"}}}
    assert conferir(ok, lidas_fora=["foi"]) == ([], []), conferir(ok)
    casos = [(lambda d: d["nos"]["b"].pop("vai"), "beco"), (lambda d: d["nos"]["b"].update(vai="x"), "não existe"), (lambda d: d["nos"].update(z={"quem": "L", "texto": "?", "vai": "fim"}), "inalcançável"),
             (lambda d: d["nos"].update(b={"quem": "L", "texto": "?", "vai": "c"}, c={"quem": "L", "texto": "?", "vai": "b"}), "caminho até o fim"),
             (lambda d: [o.update(se="chave") for o in d["nos"]["a"]["opcoes"]], "sem nenhuma"), (lambda d: d["nos"]["a"]["opcoes"][0].update(se="chave"), "nunca é ativada")]
    for quebrar, esperado in casos:
        d = json.loads(json.dumps(ok))
        quebrar(d)
        assert any(esperado in e for e in conferir(d)[0]), f"não acusou: {esperado}"
    porta = {"inicio": "a", "nos": {"a": {"quem": "L", "texto": "Trancada.", "opcoes": [{"texto": "Abrir", "vai": "b", "se": "chave"}, {"texto": "Procurar a chave", "vai": "fim", "se": "!chave"}]}, "b": {"quem": "L", "texto": "Abriu.", "vai": "fim"}}}
    assert conferir(porta, marcas_externas=["chave"]) == ([], []), f"condições opostas reprovadas, mas sempre sobra uma opção: {conferir(porta, marcas_externas=['chave'])}"
    porta["nos"]["a"]["opcoes"][1]["se"] = "!mapa"
    assert any("sem nenhuma" in e for e in conferir(porta, marcas_externas=["chave", "mapa"])[0]), "condições de marcas diferentes podem sumir juntas"
    solta = json.loads(json.dumps(ok))
    solta["nos"]["a"]["opcoes"][0]["marca"] = "mentiu"
    assert any("'mentiu' é gravada e ninguém lê" in x for x in conferir(solta)[1]), "marca que ninguém lê passou sem aviso"
    tarde = {"inicio": "a", "nos": {"a": {"quem": "L", "texto": "Oi.", "opcoes": [{"texto": "Eu menti.", "vai": "b", "se": "mentiu"}, {"texto": "A peça chegou?", "vai": "b", "marca": "perguntou"}]},
                                    "b": {"quem": "L", "texto": "E a sua?", "opcoes": [{"texto": "Comprei.", "vai": "fim", "marca": "mentiu"}, {"texto": "Achei na rua.", "vai": "fim"}]}}}
    e, a = conferir(tarde, lidas_fora=["perguntou"])
    assert any("'mentiu' é gravada e ninguém lê" in x for x in a), f"marca lida só antes da escolha passou sem aviso: {e} {a}"
    assert any("a: condição 'mentiu' nunca é ativada" in x for x in e), f"opção que pede marca gravada só depois passou sem erro: {e} {a}"
    tarde["nos"]["b"]["opcoes"][0]["vai"] = "a"
    assert conferir(tarde, lidas_fora=["perguntou"]) == ([], []), "a conversa volta para a fala que lê a marca"
    tarde["nos"]["b"]["opcoes"][0]["vai"] = "fim"
    assert conferir(tarde, marcas_externas=["mentiu"], lidas_fora=["perguntou"]) == ([], []), "marca que fica da conversa anterior não é problema"
    assert conferir(solta, lidas_fora=["mentiu"]) == ([], []), "marca lida pelo jogo não é problema do diálogo"
    falsa = json.loads(json.dumps(ok))
    falsa["nos"]["a"]["opcoes"][1]["vai"] = "b"
    del falsa["nos"]["a"]["opcoes"][0]["marca"]
    assert any("escolha falsa" in x for x in conferir(falsa)[1]), "duas opções que dão no mesmo passaram sem aviso"
    longo = json.loads(json.dumps(ok))
    longo["nos"]["b"]["texto"] = "a" * 91
    assert conferir(longo, 90, lidas_fora=["foi"])[1] == ["b: 91 caracteres (máximo 90)"], "fala longa passou sem aviso"
    longo["nos"]["a"]["opcoes"][1]["texto"] = "b" * 61
    assert any("opção longa" in x for x in conferir(longo, 140, lidas_fora=["foi"])[1]), "opção longa passou sem aviso"
    # Duas marcas: gravar uma não vale por ler a outra.
    duas = json.loads(json.dumps(ok))
    duas["nos"]["b"] = {"quem": "L", "texto": "E aí?", "opcoes": [{"texto": "Tenho o mapa.", "vai": "fim", "se": "mapa"}, {"texto": "Nada.", "vai": "a"}]}
    e, a = conferir(duas)
    assert any("condição 'mapa' nunca é ativada" in x for x in e) and any("'foi' é gravada e ninguém lê" in x for x in a), f"confundiu uma marca com a outra: {e} {a}"
    # O formato ampliado da dialogue-quests: desvio, conta, evento e condição composta.
    rica = {"inicio": "a", "nos": {"a": {"desvio": True, "texto": "", "opcoes": [{"texto": "", "se": "peca.pronta e !brigou", "vai": "b"}, {"texto": "", "vai": "c"}]},
                                   "b": {"quem": "L", "texto": "Trouxe?", "soma": {"amizade": 1}, "opcoes": [{"texto": "Sim.", "vai": "c", "evento": "entregar:peca"}, {"texto": "Não.", "vai": "c", "marca": "brigou"}]},
                                   "c": {"quem": "L", "texto": "Até.", "opcoes": [{"texto": "Fico?", "se": "amizade>=2", "vai": "fim", "evento": "dormir"}, {"texto": "Tchau.", "vai": "fim"}]}}}
    e, a = conferir(rica)
    assert e == ["a: condição 'brigou' nunca é ativada antes desta fala"] and not any("escolha falsa" in x for x in a), f"formato ampliado: {e} {a}"
    with tempfile.TemporaryDirectory() as d, contextlib.redirect_stdout(io.StringIO()) as saida:
        arq = Path(d) / "cena.json"
        arq.write_text(json.dumps(ok), encoding="utf-8")
        assert main([str(arq), "--lidas", "foi"]) == 0 and "0 erro(s), 0 aviso(s)" in saida.getvalue(), "diálogo certo saiu com erro"
        assert main([str(arq)]) == 0, "aviso não deveria reprovar"
        arq.write_text(json.dumps(duas), encoding="utf-8")
        assert main([str(arq)]) == 1, "diálogo quebrado saiu com código 0"
        assert main([str(arq), "--marcas", "mapa"]) == 0, "--marcas não valeu"
    skill = Path(__file__).resolve().parent.parent / "SKILL.md"
    if skill.exists():
        exemplo = json.loads(re.search(r"```json\n(.*?)```", skill.read_text(encoding="utf-8"), re.S).group(1))
        assert conferir(exemplo, 90) == ([], []), f"o exemplo do SKILL.md não passa no validador: {conferir(exemplo, 90)}"
    print("ok")


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--max", type=int, default=140)
    p.add_argument("--marcas", default="", help="marcas ativadas fora do diálogo, separadas por vírgula")
    p.add_argument("--lidas", default="", help="marcas do diálogo que o resto do jogo lê (preço, missão), separadas por vírgula")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if not a.arquivo:
        p.error("informe dialogo.json")
    erros, avisos = conferir(json.loads(Path(a.arquivo).read_text(encoding="utf-8")), a.max, [m for m in a.marcas.split(",") if m], [m for m in a.lidas.split(",") if m])
    for e in erros:
        print("ERRO ", e)
    for e in avisos:
        print("AVISO", e)
    print(f"{len(erros)} erro(s), {len(avisos)} aviso(s)")
    return 1 if erros else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
