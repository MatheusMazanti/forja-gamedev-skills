#!/usr/bin/env python3
"""Levanta o que o jogo tem e devolve o que preparar para o questionário de idade, os riscos e as perguntas para o advogado.

Uso:
  python3 levantamento.py --perguntas                    lista as perguntas, uma por linha
  python3 levantamento.py --modelo > jogo.json           cria o arquivo de respostas, tudo em aberto
  python3 levantamento.py jogo.json [--saida RELATORIO.md]
  python3 levantamento.py jogo.json --anterior v1.json   mostra o que mudou desde a última resposta à loja
  python3 levantamento.py --teste

Respostas: "sim", "nao" ou "?". Depois do sim, descreva a cena mais forte: "sim: espada, inimigo some, sem sangue".
Não invente resposta: "?" fica no relatório como pendência. Sai com código 1 se houver pendência ou risco alto.

Ele NÃO diz a nota: quem dá é o questionário da loja ou o Ministério da Justiça. Não substitui advogado.
As regras vieram de busca e de prática da área, em 30/12/2026, sem abrir as páginas oficiais: confira antes de decidir.
"""
import argparse
import contextlib
import io
import json
import re
import sys
import tempfile
from pathlib import Path

AVISO = "Este levantamento não dá a nota e não substitui advogado. As regras vieram de busca e de prática da área, em 30/12/2026: confira na página oficial."
PUBLICOS = ("crianca", "adolescente", "adulto")  # até 11, de 12 a 17, 18 ou mais
LOJAS = ("google", "apple", "steam", "itch", "fisica", "outra")

# (grupo, chave, pergunta, o que preparar quando a resposta é sim)
PERGUNTAS = [
    ("Público", "atrai_menor", "Visual, personagem, tema ou divulgação atrai criança ou adolescente, mesmo que o alvo seja adulto?", "a lista do que atrai menores e por que o alvo é outro"),
    ("Conteúdo", "violencia", "Alguém é ferido, morto ou ameaçado, mesmo em desenho?", "vídeo do golpe mais forte: contra quem, com que realismo, com que frequência, se é premiado"),
    ("Conteúdo", "sangue", "Aparece sangue, ferimento, corpo ou desmembramento?", "captura do pior caso, com a opção de desligar, se houver"),
    ("Conteúdo", "medo", "Há susto, terror ou cena angustiante?", "vídeo da cena mais assustadora"),
    ("Conteúdo", "sexo_nudez", "Há nudez, roupa sensual em destaque, insinuação ou ato sexual?", "todas as cenas, inclusive arte de loja, skin e texto"),
    ("Conteúdo", "linguagem", "Há palavrão, ofensa ou humor de banheiro, em texto, voz, música ou qualquer idioma?", "a lista de palavras por idioma, com a frequência"),
    ("Conteúdo", "drogas", "Aparece álcool, cigarro, vape ou droga, mesmo inventada, mesmo como item que cura?", "onde aparece, quem usa e que efeito dá"),
    ("Conteúdo", "tema_sensivel", "Trata de suicídio, automutilação, violência sexual, tortura, preconceito ou crime como tema?", "a cena, o texto e o contexto, com aviso de conteúdo"),
    ("Aposta e sorte", "aposta_simulada", "Tem cassino, caça-níquel, pôquer, bingo ou roleta com moeda do jogo?", "a tela, a moeda usada e a prova de que nada vira dinheiro"),
    ("Aposta e sorte", "aposta_dinheiro", "Dá para apostar ou ganhar dinheiro de verdade?", "a licença, e nada mais antes de falar com o advogado"),
    ("Aposta e sorte", "item_aleatorio_pago", "Vende item sorteado (loot box, gacha, pacote de cartas, roleta), direto ou por moeda comprada?", "a lista de sorteios, o preço, as chances e onde elas aparecem antes da compra"),
    ("Aposta e sorte", "item_vendavel", "O item ganho pode ser vendido ou trocado por dinheiro, dentro ou fora do jogo?", "onde a troca acontece e como você a impede"),
    ("Dinheiro", "compra", "Tem compra dentro do jogo?", "a lista de itens, o preço e a tela de confirmação"),
    ("Dinheiro", "oferta_com_prazo", "Tem oferta com contagem regressiva, passe com prazo ou perda por não entrar no dia?", "a tela e o que a pessoa perde"),
    ("Dinheiro", "publicidade", "Mostra anúncio?", "o SDK, os formatos e o filtro de idade ligado"),
    ("Dinheiro", "anuncio_personalizado", "O anúncio usa perfil, interesse ou identificador de publicidade?", "o ajuste do SDK que desliga isso, por idade e por país"),
    ("Dinheiro", "nft", "Usa NFT ou blockchain?", "o papel no jogo e se é obrigatório"),
    ("Interação", "chat", "Jogadores conversam por texto, voz, desenho ou figurinha livre?", "quem fala com quem, o padrão para menores, filtro, denúncia e bloqueio"),
    ("Interação", "conteudo_usuario", "Jogadores publicam fase, nome, imagem ou texto que outros veem?", "a regra de uso, a moderação e o prazo para tirar do ar"),
    ("Interação", "moderacao", "Existe denunciar, bloquear e alguém que responde?", "a tela, quem responde e em quanto tempo"),
    ("Interação", "supervisao", "O responsável consegue limitar tempo, gasto e conversa?", "a tela e o caminho para chegar nela"),
    ("Interação", "localizacao", "Mostra a localização real de alguém para outra pessoa?", "a precisão, quem vê e como desligar"),
    ("Interação", "ia_generativa", "Uma IA conversa ou cria conteúdo durante o jogo?", "os limites, os testes com pedido impróprio e o que acontece quando ela erra"),
    ("Interação", "relacionamento", "Serve para conhecer pessoas ou namorar, inclusive personagem que conversa de forma romântica?", "a cena mais forte e o bloqueio por idade"),
    ("Interação", "link_externo", "Leva para site, rede social ou navegador aberto?", "a lista de links e a barreira para criança"),
    ("Conta e dados", "conta", "A pessoa cria conta ou entra com uma?", "os campos pedidos, a exclusão e o vínculo com o responsável"),
    ("Conta e dados", "coleta_dados", "Sai do aparelho algum dado, inclusive por SDK, telemetria ou identificador?", "a tabela de dado, motivo, destino e prazo"),
    ("Conta e dados", "pergunta_idade", "O jogo pergunta a idade?", "a tela, que precisa ser neutra, sem dizer qual idade libera"),
    ("Conta e dados", "verifica_idade", "A idade é conferida por algo além da palavra da pessoa?", "o método, quem fornece e o que é guardado"),
    ("Brasil", "versao_sem_caixa", "No Brasil, o sorteio pago vem desligado, ou há versão sem ele?", "vídeo da loja do jogo com conta brasileira"),
]
CHAVES = {p[1]: p for p in PERGUNTAS}
# Resposta que só faz sentido junto de outra: (se esta é sim, aquela também precisa ser)
JUNTAS = [("item_aleatorio_pago", "compra"), ("anuncio_personalizado", "publicidade"), ("publicidade", "coleta_dados"), ("conta", "coleta_dados")]


def ler(caminho):
    """Lê e confere o arquivo. Devolve {chave: (resposta, descrição)}, público, países e lojas."""
    dados = json.loads(Path(caminho).read_text(encoding="utf-8-sig"))
    if not isinstance(dados, dict):
        raise ValueError("o arquivo precisa ser um objeto JSON, como o de --modelo")
    extras = {"_ajuda", "nome", "publico", "paises", "lojas"}
    if estranhas := sorted(set(dados) - set(CHAVES) - extras):
        raise ValueError(f"não conheço {', '.join(estranhas)}; veja --perguntas")
    r = {}
    for chave in CHAVES:
        cru = dados.get(chave, "?")
        cru = {True: "sim", False: "nao", None: "?"}.get(cru, cru) if isinstance(cru, (bool, type(None))) else str(cru)
        valor, _, descricao = cru.partition(":")
        valor = valor.strip().lower().replace("ã", "a") or "?"
        if valor not in ("sim", "nao", "?"):
            raise ValueError(f"{chave}: resposta '{cru}'; use sim, nao ou ?")
        r[chave] = (valor, descricao.strip())
    listas = []
    for nome, validos in (("publico", PUBLICOS), ("paises", None), ("lojas", LOJAS)):
        itens = dados.get(nome, [])
        itens = [str(x).strip().lower() for x in ([itens] if isinstance(itens, str) else itens) if str(x).strip() not in ("", "?")]
        if ruins := [x for x in itens if validos and x not in validos]:
            raise ValueError(f"{nome}: {', '.join(ruins)}; use {', '.join(validos)}")
        listas.append(itens)
    return r, *listas


def avaliar(r, publico, paises, lojas):
    """Devolve (pendências, contradições, riscos [(nível, texto)], perguntas para o advogado)."""
    sim = {k for k, (v, _) in r.items() if v == "sim"}
    pendencias = [f"{k}: {CHAVES[k][2]}" for k, (v, _) in r.items() if v == "?"]
    for nome, itens, ajuda in (("publico", publico, ", ".join(PUBLICOS)), ("paises", paises, "BR, US, DE..."), ("lojas", lojas, ", ".join(LOJAS))):
        if not itens:
            pendencias.insert(0, f"{nome}: diga quais ({ajuda})")
    pendencias += [f"{k}: respondeu sim sem descrever; escreva a cena mais forte" for k in CHAVES if k in sim and not r[k][1]]
    contradicoes = [f"{a} é sim e {b} é nao" for a, b in JUNTAS if a in sim and r[b][0] == "nao"]
    brasil = "br" in paises
    menor = "atrai_menor" in sim or bool({"crianca", "adolescente"} & set(publico))
    crianca = "crianca" in publico
    riscos, advogado = [], []

    def risco(nivel, texto, pergunta=None):
        riscos.append((nivel, texto))
        if pergunta:
            advogado.append(pergunta)

    if "aposta_dinheiro" in sim:
        risco("ALTO", "aposta com dinheiro tem lei, licença e regra de loja próprias; pare aqui até ter resposta jurídica", "O jogo é aposta de quota fixa, promoção comercial ou outra coisa, em cada país?")
    if "item_aleatorio_pago" in sim:
        protegido = "versao_sem_caixa" in sim or "verifica_idade" in sim
        if brasil and not protegido:
            risco("ALTO", "sorteio pago no Brasil: o ECA Digital proíbe em jogo dirigido a menores ou de acesso provável por eles, e só subir a classificação não resolve. "
                  "Os caminhos vistos no decreto são verificar a idade e bloquear, ter versão sem sorteio, ou deixar desligado no Brasil")
        elif brasil:
            risco("MÉDIO", "sorteio pago no Brasil: guarde a prova de que uma conta de menor não chega nele")
        if brasil:
            advogado.append("O nosso sorteio cabe na definição de caixa de recompensa da Lei 15.211/2025? E quando a moeda é comprada, e o sorteio é pago com ela?")
        risco("MÉDIO", "sorteio pago: a loja pede as chances antes da compra, e há país que proíbe ou restringe", "Em quais países de venda o sorteio pago é proibido, restrito ou precisa de aviso?")
        if "item_vendavel" in sim:
            risco("ALTO", "item sorteado que vira dinheiro se aproxima de jogo de azar", "O mercado de itens faz o sorteio virar jogo de azar?")
    if "aposta_simulada" in sim:
        risco("MÉDIO", "cassino com moeda do jogo costuma subir a classificação em vários países, mesmo sem dinheiro")
    if brasil and "pergunta_idade" in sim and "verifica_idade" not in sim and sim & {"item_aleatorio_pago", "aposta_dinheiro", "sexo_nudez", "relacionamento"}:
        risco("ALTO", "a idade é só declarada pela pessoa; no Brasil isso não basta para liberar o que é proibido a menores", "Qual método de conferir idade é proporcional ao nosso risco, e o que podemos guardar?")
    if "chat" in sim or "conteudo_usuario" in sim:
        faltam = [n for n, k in (("moderação", "moderacao"), ("supervisão do responsável", "supervisao")) if k not in sim]
        if menor and faltam:
            risco("ALTO", f"menores conversam ou publicam, e falta {' e '.join(faltam)}")
        elif menor:
            risco("MÉDIO", "menores conversam ou publicam: confira o padrão de fábrica, que precisa ser o mais fechado")
        elif "moderacao" not in sim:
            risco("MÉDIO", "conversa ou conteúdo de usuário sem denúncia e bloqueio é motivo de recusa nas lojas")
        advogado.append("O que precisamos guardar e em quanto tempo precisamos agir quando há denúncia que envolve menor?")
    if menor and "anuncio_personalizado" in sim:
        risco("ALTO", "anúncio por perfil com menores no público: desligue para todos ou até ter certeza da idade", "Nosso SDK de anúncio, com a personalização desligada, ainda faz perfil de menor?")
    elif menor and "publicidade" in sim:
        risco("MÉDIO", "anúncio para menores: use só SDK e categoria aceitos na regra de família da loja, e separe o anúncio do jogo")
    if menor and "coleta_dados" in sim:
        risco("ALTO" if crianca else "MÉDIO", "dado de menor sai do aparelho: corte o que não for necessário para o jogo funcionar",
              "Qual é a base legal de cada dado de criança e de adolescente? Onde o consentimento do responsável é exigido, e como provamos?")
    if menor and "conta" in sim:
        risco("MÉDIO", "menor com conta: no Brasil a lei fala em vincular a conta de até 16 anos à do responsável", "O vínculo com a conta do responsável vale para o nosso jogo ou só para rede social?")
    if menor and "compra" in sim and "supervisao" not in sim:
        risco("MÉDIO", "menor compra sem controle do responsável: ponha confirmação de adulto e limite de gasto")
    if "atrai_menor" in sim and publico == ["adulto"]:
        risco("ALTO", "o jogo se diz adulto e atrai menores: o que conta é o acesso provável, e não a declaração", "O nosso jogo é de acesso provável por menores? O que documentar para sustentar a resposta?")
    if "oferta_com_prazo" in sim and menor:
        risco("MÉDIO", "contagem regressiva e perda por ausência, com menores no público, entram na avaliação de interatividade")
    for chave, texto in (("localizacao", "localização real mostrada a outra pessoa tem pergunta própria na Apple e sobe a classificação no Brasil"),
                         ("relacionamento", "relacionamento tem pergunta própria na Apple, e inclui personagem que conversa de forma romântica"),
                         ("ia_generativa", "IA que conversa ou cria na hora: o conteúdo possível conta, e não só o esperado"),
                         ("nft", "NFT ou blockchain muda a classificação e a regra da loja em vários lugares"),
                         ("link_externo", "link para fora sem barreira para criança")):
        if chave in sim and (chave != "link_externo" or crianca):
            risco("MÉDIO", texto)
    if "fisica" in lojas and brasil:
        risco("MÉDIO", "cópia física no Brasil passa por análise do Ministério da Justiça; a autoclassificação das lojas digitais não serve")
    if {"us", "eua"} & set(paises) and crianca:
        advogado.append("O jogo é dirigido a menores de 13 anos nos Estados Unidos (COPPA)? Que consentimento verificável vamos usar?")
    if not brasil and paises and menor:
        advogado.append("Qual é a idade de consentimento digital em cada país de venda?")
    return pendencias, contradicoes, riscos, advogado


def comparar(antes, agora):
    """O que mudou de resposta. Mudou: o questionário da loja precisa ser respondido de novo."""
    return [f"{k}: {antes[k][0]} -> {agora[k][0]}" for k in CHAVES if antes[k][0] != agora[k][0]]


def relatorio(nome, dados, anterior=None):
    r, publico, paises, lojas = dados
    pendencias, contradicoes, riscos, advogado = avaliar(*dados)
    t = [f"# Levantamento de classificação: {nome}", "", f"> {AVISO}", "",
         f"Público: {', '.join(publico) or '?'}. Países: {', '.join(p.upper() for p in paises) or '?'}. Lojas: {', '.join(lojas) or '?'}."]

    def secao(titulo, itens, vazio):
        t.extend(["", f"## {titulo}", "", *([f"- {i}" for i in itens] or [vazio])])
    if anterior:
        mudou = comparar(anterior[0], r)
        secao("Mudou desde a última resposta", mudou, "Nada mudou.")
        if mudou:
            t.append("\nResponda de novo o questionário de cada loja antes de enviar esta versão.")
    secao("Falta responder", pendencias, "Nada.")
    secao("Respostas que se contradizem", contradicoes, "Nenhuma.")
    secao("Riscos", [f"**{n}**: {x}" for n, x in sorted(riscos, key=lambda x: x[0] != "ALTO")], "Nenhum ponto da lista. Isso não quer dizer que está liberado.")
    secao("Prepare para o questionário", [f"**{k}** ({r[k][1] or 'sem descrição'}): {CHAVES[k][3]}" for k in CHAVES if r[k][0] == "sim"], "Nada marcado como sim.")
    secao("Leve ao advogado", list(dict.fromkeys(advogado)), "Confirme com ele que nenhuma regra de menores se aplica.")
    t += ["", f"> {AVISO}", ""]
    return "\n".join(t), bool(pendencias or contradicoes or any(n == "ALTO" for n, _ in riscos))


def modelo():
    ajuda = "Responda sim, nao ou ?. Depois do sim, descreva a cena mais forte: 'sim: espada, inimigo some, sem sangue'. As perguntas: --perguntas"
    return {"_ajuda": ajuda, "nome": "", "publico": ["?"], "paises": ["BR"], "lojas": ["?"], **{k: "?" for k in CHAVES}}


def testar():
    def jogo(publico=("adulto",), paises=("BR",), lojas=("google", "apple"), **sim):
        return {"nome": "Teste", "publico": list(publico), "paises": list(paises), "lojas": list(lojas), **{k: "nao" for k in CHAVES}, **{k: v if isinstance(v, str) else "sim: descrita" for k, v in sim.items()}}

    with tempfile.TemporaryDirectory() as d:
        d = Path(d)

        def rodar(dados, *args):
            (d / "j.json").write_text(json.dumps(dados, ensure_ascii=False), encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = main([str(d / "j.json"), *map(str, args)])
            return codigo, s.getvalue()

        def achados(**campos):
            pendencias, contradicoes, riscos, advogado = avaliar(*ler_dados(jogo(**campos)))
            return [x for n, x in riscos if n == "ALTO"], [x for n, x in riscos if n != "ALTO"], advogado, contradicoes, pendencias

        def ler_dados(dados):
            (d / "l.json").write_text(json.dumps(dados), encoding="utf-8")
            return ler(d / "l.json")

        def tem(lista, trecho):
            return any(trecho in x for x in lista)

        codigo, saida = rodar(jogo(violencia="sim: espada, sem sangue"))
        assert codigo == 0 and "espada, sem sangue" in saida, f"jogo simples foi reprovado: {saida}"
        assert saida.count(AVISO) == 2, "o aviso de que não substitui advogado precisa abrir e fechar o relatório"
        assert not re.search(r"(?i)\b(?:nota|classifica\w+|faixa)\b[^.\n]{0,30}(?:\blivre\b|\b(?:6|10|12|14|16|18)\b)", saida), "o relatório inventou uma nota"

        codigo, saida = rodar(json.loads(json.dumps(modelo())))
        assert codigo == 1 and saida.count("\n- ") >= len(CHAVES), "modelo em branco passou sem pendência"
        assert tem(achados(violencia="sim")[4], "violencia: respondeu sim sem descrever"), "sim sem descrição passou"
        assert tem(achados(violencia="?")[4], "violencia: Alguém"), "pergunta em aberto não apareceu"

        # Sorteio pago no Brasil: nem público adulto nem idade declarada resolvem; bloqueio, versão sem sorteio, sim.
        caixa = {"item_aleatorio_pago": 1, "compra": 1}
        assert tem(achados(**caixa)[0], "sorteio pago no Brasil"), "sorteio pago no Brasil não virou risco alto"
        assert tem(achados(**caixa, pergunta_idade=1)[0], "só declarada"), "idade declarada foi aceita para liberar sorteio"
        for saida_legal in ({"versao_sem_caixa": 1}, {"verifica_idade": 1, "pergunta_idade": 1}):
            altos, medios, juridico, *_ = achados(**caixa, **saida_legal)
            assert not altos and tem(medios, "guarde a prova") and tem(juridico, "caixa de recompensa"), f"sorteio protegido continuou alto: {altos}"
        altos, medios, juridico, *_ = achados(paises=("DE",), **caixa)
        assert not altos and tem(juridico, "Em quais países"), f"cobrou a lei do Brasil fora do Brasil: {altos}"
        assert tem(achados(paises=("DE",), item_vendavel=1, **caixa)[0], "vira dinheiro"), "sorteio revendável não virou risco alto"
        assert tem(achados(item_aleatorio_pago=1)[3], "compra é nao"), "contradição entre sorteio pago e compra passou"
        assert tem(achados(publicidade=1)[3], "coleta_dados é nao"), "disse que mostra anúncio e não coleta dado, e passou"
        assert tem(achados(aposta_dinheiro=1)[0], "aposta com dinheiro"), "aposta com dinheiro passou"

        # Menores: por alvo ou por acesso provável.
        assert tem(achados(chat=1, publico=("adolescente",))[0], "falta moderação e supervisão"), "chat de menores sem proteção passou"
        assert not achados(chat=1, moderacao=1, supervisao=1, publico=("adolescente",))[0], "chat com as duas proteções continuou alto"
        assert not achados(chat=1)[0] and tem(achados(chat=1)[1], "denúncia e bloqueio"), "chat de adultos foi tratado como de menores"
        assert tem(achados(atrai_menor=1)[0], "acesso provável"), "jogo adulto que atrai menores passou"
        assert tem(achados(anuncio_personalizado=1, publicidade=1, atrai_menor=1)[0], "anúncio por perfil"), "anúncio por perfil para menores passou"
        assert tem(achados(coleta_dados=1, publico=("crianca",))[0], "dado de menor") and not achados(coleta_dados=1)[0], "dado de criança não virou risco alto"
        assert tem(achados(conta=1, publico=("crianca",))[2], "vínculo com a conta"), "conta de menor sem pergunta ao advogado"
        assert tem(achados(publico=("crianca",), paises=("US",))[2], "COPPA"), "jogo de criança nos Estados Unidos sem COPPA"
        assert tem(achados(lojas=("fisica",))[1], "cópia física"), "cópia física no Brasil passou calada"

        # Atualização: a resposta mudou, e o questionário precisa ser refeito.
        (d / "v1.json").write_text(json.dumps(jogo()), encoding="utf-8")
        _, saida = rodar(jogo(chat=1, moderacao=1), "--anterior", d / "v1.json")
        assert "chat: nao -> sim" in saida and "Responda de novo" in saida, "mudança entre versões passou calada"
        assert "Nada mudou" in rodar(jogo(), "--anterior", d / "v1.json")[1], "acusou mudança onde não houve"

        for ruim, trecho in ((jogo(violencia="talvez"), "use sim, nao ou ?"), ({**jogo(), "lootbox": "sim"}, "não conheço lootbox"), (jogo(publico=("todos",)), "publico: todos")):
            try:
                ler_dados(ruim)
                raise AssertionError(f"aceitou arquivo com erro: {trecho}")
            except ValueError as erro:
                assert trecho in str(erro), erro
        assert ler_dados({**jogo(), "violencia": True, "chat": None, "sangue": "NÃO"})[0]["violencia"][0] == "sim", "não aceitou true como sim"
        skill = Path(__file__).resolve().parent.parent / "SKILL.md"
        if skill.exists():
            conferir_texto(skill.read_text(encoding="utf-8"), ler_dados)
    print("ok")


def conferir_texto(skill, ler_dados):
    """O exemplo do SKILL.md precisa dar o que o texto diz."""
    assert f"São {len(CHAVES)} perguntas" in skill, f"o SKILL.md erra a conta: são {len(CHAVES)} perguntas"
    exemplo = json.loads(re.search(r"```json\n(.+?)```", skill, re.S)[1])
    ditos = re.search(r"sai com (\d+) riscos altos e (\d+) perguntas para o advogado", skill)
    _, _, riscos, advogado = avaliar(*ler_dados({**{k: "nao" for k in CHAVES}, **exemplo}))
    contas = (sum(n == "ALTO" for n, _ in riscos), len(dict.fromkeys(advogado)))
    assert ditos and contas == (int(ditos[1]), int(ditos[2])), f"o exemplo do SKILL.md dá {contas}, e não o que está escrito"


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("arquivo", nargs="?")
    p.add_argument("--anterior", help="respostas da versão que já está na loja")
    p.add_argument("--saida", help="grava o relatório neste arquivo")
    p.add_argument("--perguntas", action="store_true")
    p.add_argument("--modelo", action="store_true")
    p.add_argument("--teste", action="store_true")
    a = p.parse_args(argv)
    if a.teste:
        return testar()
    if a.perguntas:
        print("\n".join(f"{grupo}. {chave}: {texto}" for grupo, chave, texto, _ in PERGUNTAS))
        return 0
    if a.modelo:
        print(json.dumps(modelo(), ensure_ascii=False, indent=2))
        return 0
    if not a.arquivo:
        p.error("informe o arquivo de respostas; comece com --modelo")
    try:
        texto, pendente = relatorio(json.loads(Path(a.arquivo).read_text(encoding="utf-8-sig")).get("nome") or Path(a.arquivo).stem, ler(a.arquivo), a.anterior and ler(a.anterior))
    except (OSError, ValueError, AttributeError) as erro:
        p.error(f"{a.arquivo}: {erro}")
    if a.saida:
        Path(a.saida).write_text(texto, encoding="utf-8")
    print(texto)
    return 1 if pendente else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # no Windows, a saída lida por outro programa viria com os acentos estragados
    sys.exit(main())
