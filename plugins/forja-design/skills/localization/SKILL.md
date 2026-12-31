---
name: localization
description: Prepara o jogo para vários idiomas desde o primeiro dia, com chave no lugar do texto, plural certo, fonte com todas as letras e um script que confere as traduções. Use quando o texto traduzido corta, vira quadrado, sai "1 moedas", ou pedirem "traduzir o jogo", "i18n" ou "árabe".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity, fonte
---

# Localization

Traduzir é trabalho de quem traduz. O seu é entregar um jogo em que qualquer idioma caiba: nenhuma frase no código, nenhuma frase montada em pedaços, e caixa, fonte e plural que aguentam o que vier. No começo isso custa um arquivo e uma função. No fim, custa abrir todas as telas de novo.

## Quando usar

- Primeiro menu do projeto, mesmo com um idioma só.
- O jogo já existe, e vai ganhar outro idioma.
- A tradução chegou, e algo corta, some, vira quadrado ou não concorda.

**Não é esta skill:** construir menus e listas que crescem (`game-ui`); tamanho e contraste da letra (`accessibility`); escrever as falas (`narrative-design`); classificação e exigências de cada país (`age-rating-compliance`).

## Peça assim

> Prepare **[jogo]**, em **[engine]**, para **[português, inglês, russo, árabe e japonês]**. Troque todo texto por chave (`tela.coisa`), com variáveis com nome e a frase inteira no arquivo. Plural pela regra de cada idioma, com frase própria para zero. Números e datas no formato do idioma. Gere a pseudolocalização com 40% a mais, percorra todas as telas com ela e corrija o que cortar ou continuar em português. Fonte de reserva para cirílico, árabe e japonês, conferida pelo arquivo da fonte. Troca sem reiniciar, idioma do sistema na primeira vez. Rode `scripts/traducao.py conferir` no CI com 0 erro. Dê nota e limite de tamanho a cada chave.

## Como fazer

1. **Chave no lugar do texto,** com nome de lugar e função: `loja.comprar`. Se a chave for a própria frase, corrigir uma vírgula em português derruba todas as traduções. A mesma palavra em dois lugares são duas chaves: "Abrir" a porta e "Abrir" o arquivo nem sempre são o mesmo verbo.
2. **Frase inteira, variável com nome.** `{quem} achou {item}`, e nunca `quem + " achou " + item`: a ordem muda de um idioma para outro, e às vezes entra palavra entre os pedaços. Dois `%s` na mesma frase prendem a ordem.
3. **Plural pela regra do idioma,** e não por `n == 1`. Veja a tabela abaixo. Escreva uma frase só para zero.
4. **Fuja da concordância, ou passe o gênero.** "Item novo: {item}" não concorda com nada. Se a frase precisa concordar, o arquivo tem uma versão para cada gênero. O gênero do personagem vem do jogo; o do objeto vem da tradução, ao lado do nome, porque muda com o idioma: espada é feminina em português e neutra em alemão ("das Schwert").
5. **Número, data e moeda** saem do formato do idioma. A moeda é da loja, não do idioma: quem joga em inglês no Brasil paga em reais.
6. **Pseudolocalize já no primeiro menu.** `[Völtár áö méñü ~~~]`, no lugar de "Voltar ao menu", mostra de uma vez o texto que ficou fora do arquivo (sem acento), a caixa apertada e a fonte sem letra. O script põe 40% a mais, e 100% em texto de até 10 letras: os curtos crescem mais.
7. **Fonte principal e reservas,** uma por escrita. Confira pelo arquivo da fonte, e não olhando: no seu computador o sistema empresta a letra que falta, e em outro aparelho ela vira quadrado.
8. **Da direita para a esquerda, a tela inteira espelha,** menos o que imita o mundo: mapa, controle de toque, barra de reprodução, relógio. Seta de "avançar" vira; número não.
9. **Tire o texto das imagens.** O que sobrar (logotipo, placa) vira arquivo por idioma. **Voz e legenda são duas opções,** com a mesma chave (`falas.lia_01` no texto e no nome do áudio): dá para ouvir em inglês e ler em português. A cena espera o áudio terminar, seja qual for a duração.
10. **Troque sem reiniciar.** Texto fixo se refaz sozinho; texto montado em código escuta a troca. Na primeira vez, use o idioma do sistema; depois, o salvo. A lista mostra cada língua no nome dela ("日本語"), sem bandeira: bandeira é país.
11. **Dê contexto a quem traduz:** onde aparece, quem fala com quem, o que entra em cada `{variável}`, o limite de tamanho e uma captura da tela. Junte uma lista de termos fixos (nomes, golpes, itens).
12. **Confira em todo commit** com o script abaixo.

## Plural por idioma

| Idioma | Formas | 0 | 1 | 2 | 5 | 21 |
|---|---|---|---|---|---|---|
| português (Brasil) | one, other | one | one | other | other | other |
| inglês | one, other | other | one | other | other | other |
| russo | one, few, many | many | one | few | many | one |
| polonês | one, few, many | many | one | few | many | many |
| árabe | zero, one, two, few, many, other | zero | one | two | few | many |
| japonês | other | other | other | other | other | other |

Regras do [CLDR 48](https://github.com/unicode-org/cldr/blob/release-48/common/supplemental/plurals.xml), abertas em 30/12/2026, e conferidas com `Intl.PluralRules` no Node 22. O que surpreende:

- **Em português e francês, zero é "one".** A regra dá "0 moeda". Por isso a frase própria: "Nenhuma moeda". Sem ela, "Uma moeda" por extenso também aparece para quem tem zero.
- **Em russo, 21 é "one".** Escrever "одна монета" (uma moeda) nessa forma está errado: o número precisa aparecer.
- **Em russo e polonês, 1,5 usa uma quarta forma,** `other`. Só importa se o jogo mostra fração.
- **Português, espanhol e francês têm "many"** para milhões redondos ("1 milhão *de* moedas"). É opcional.

## Script

[scripts/traducao.py](scripts/traducao.py) lê JSON (um arquivo por idioma), CSV do Godot, CSV exportado da Unity e PO:

```bash
python3 scripts/traducao.py conferir textos/ --origem pt-BR
python3 scripts/traducao.py conferir textos/ --fonte ru=Principal.ttf --fonte ja=Principal.ttf,NotoSansJP.ttf
python3 scripts/traducao.py pseudo textos/pt-BR.json --saida textos/qps.json --mais 40
python3 scripts/traducao.py letras textos/ --idioma ja --saida letras-ja.txt
```

- **ERRO,** com código de saída 1: chave que falta ou aparece duas vezes, texto vazio, variável ou marcação trocada, plural incompleto para o idioma ou perdido na tradução, cabeçalho de plural copiado de outro PO, largura acima do limite, letra que a fonte não tem, tradução *fuzzy* no PO.
- **AVISO:** chave que sobra, texto igual ao da origem, espaço nas pontas, forma de plural que o idioma nunca usa, dois `%s` na mesma frase.
- **Limite:** `notas.json` com `{"menu.jogar": {"max": 12, "nota": "botão do menu"}}`, colunas `_max` e `_nota` no CSV, ou `#. max: 12` no PO. A largura conta 2 para letra chinesa, japonesa e coreana. A pseudolocalização pode ficar na mesma pasta: o limite não vale para ela.
- **`letras`** junta os caracteres usados em um idioma, para gerar uma fonte menor: `pyftsubset NotoSansJP.ttf --text-file=letras-ja.txt` (do pacote `fonttools`; não executado aqui). Não corte a fonte de um campo em que o jogador escreve.

## Código

Abra só o arquivo da sua engine:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado, com cinco idiomas em PO |
| Navegador | [references/web.md](references/web.md) | executado em Node, com quatro idiomas |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

## Valores de partida

| O quê | Valor |
|---|---|
| Folga da pseudolocalização | 40%; 100% em texto de até 10 letras |
| Limite de um botão | o que cabe na tela mais estreita, medido com a letra maior |
| Idiomas da primeira leva | os dos seus jogadores, pela telemetria ou pela página da loja, e não uma lista pronta |

A folga maior nos textos curtos vem da tabela da IBM que o [W3C publica](https://github.com/w3c/i18n-drafts/blob/gh-pages/articles/article-text-size.en.html), aberta em 30/12/2026: do inglês para línguas europeias, um texto de até 10 letras fica com 200 a 300% do tamanho original, e um com mais de 70 fica com 130%.

## Verifique

- `python3 scripts/traducao.py conferir` sai com 0 erro, com `--fonte` em cada idioma fora do latino.
- Ligue a pseudolocalização e percorra o jogo inteiro: nada sem colchetes, nada cortado, nenhum quadrado.
- Mostre 0, 1, 2, 5 e 21 de cada coisa contada, em cada idioma.
- Troque de idioma com a tela mais cheia aberta: tudo muda, inclusive placar, dica e nome de botão.
- Procure frase no código, com o nome das suas funções que escrevem na tela: `grep -rnE "(text|textContent|SetText|botao|perguntar)\W+[\"'][^\"']*[a-z]" .`. É só um começo: quem prova é a pseudolocalização.
- Uma pessoa que fala o idioma joga 15 minutos. O script não vê tradução ruim.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs localization`, `node bancada/scripts.mjs localization` e `node bancada/csharp.mjs localization`.

## Armadilhas

- **Quadrado só na máquina do jogador.** A fonte não tem a letra, e no seu computador o sistema a emprestou. `--fonte` mostra antes.
- **Chinês tradicional recebendo o simplificado** (ou o contrário). São duas escritas: trate como dois idiomas e não use um de reserva do outro sem decidir.
- **Só a língua, sem a região.** Cortar `zh-TW` para `zh`, ou `pt-PT` para `pt`, joga fora o que separa as duas.
- **Nome do jogador no meio do árabe** embaralha parênteses e números. Isole a variável com U+2068 e U+2069, como no código da web.
- **Nome digitado que é igual a uma chave** aparece traduzido em engine que traduz sozinha. Desligue a tradução automática nesse campo.
- **Altura presa.** Tailandês, árabe e hindi são mais altos que o latim, e o acento some em linha justa. Deixe a fonte mandar na altura.
- **Caixa alta por código** estraga ß, o i do turco e letras sem maiúscula. Se é estilo, use o da fonte.
- **Ordenar por código** põe "Água" depois de "Zebra". Use a ordenação do idioma.
- **Salvar o texto traduzido no save.** Salve a chave: quem troca de idioma vê o inventário misturado.
- **Tradução por IA sem revisão.** Serve de rascunho e para testar caixas. Na loja, declare o que ela exigir, e tenha alguém da língua lendo.

## Skills vizinhas

`game-ui` faz a caixa que cresce. `hud-ux` decide o que precisa de texto. `narrative-design` escreve a fala que será traduzida, e `dialogue-quests` a guarda por chave. `save-system` grava chaves, e não frases. `ci-builds` roda o script. `steam-release` e `mobile-release` pedem a página da loja em cada idioma.
