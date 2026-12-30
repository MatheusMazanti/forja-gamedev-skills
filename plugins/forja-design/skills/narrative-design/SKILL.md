---
name: narrative-design
description: Conta história pelo que o jogador faz, com premissa curta, diálogo enxuto e ramificação que cabe no orçamento, e traz um validador de diálogos. Use quando pedirem "história", "lore", "diálogo", "quest", "escolhas" ou "personagem", quando ninguém lê os textos, ou quando a ramificação fugiu do controle.
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Narrative design

Em jogo, a história mais forte é a que o jogador conta depois: "fiquei sem munição e voltei para buscar o cachorro". Texto serve a isso. A IA escreve páginas de lore em segundos, e esse é o risco: volume sem intenção, que ninguém lê.

## Quando usar

- Há personagem, mundo ou objetivo a comunicar.
- Diálogos ramificados precisam ser escritos ou conferidos.

**Não é esta skill:** ensinar controles (`onboarding-tutorial`); lugar e ritmo (`level-design`); o motor que roda a conversa, as missões e o diário (`dialogue-quests`).

## Peça assim

> Escreva a conversa de **[Lia, mecânica cansada que não pede ajuda]** ao receber a peça roubada. Objetivo da cena: o jogador entender que ela sabe do roubo. Até **[8]** falas de no máximo **[90]** caracteres, 2 escolhas que mudam **[o preço ou a confiança]**, sem explicar o mundo. Entregue no JSON do `scripts/dialogo.py` e rode o validador. Depois corte um terço.

## Como fazer

1. **Escreva a premissa em uma frase** com quem, o que quer e o que impede.
2. **Alinhe história e mecânica.** Se o herói é pacifista e o jogo é tiro, o jogador percebe.
3. **Mostre antes de contar.** Mesa posta para dois, um prato intocado.
4. **Dê a cada personagem uma vontade, um segredo e um jeito de falar.** Tape os nomes: dá para saber quem fala?
5. **Corte.** Fala curta, uma ideia por caixa. Leia em voz alta.
6. **Ramifique com volta.** Três escolhas em três níveis já são 27 cenas. Abra, dê consequência e reúna; guarde a escolha como marca e cite-a depois.
7. **Toda escolha precisa ser entendida antes e lembrada depois.**

## Script

```bash
python3 scripts/dialogo.py cena.json --max 90
```

```json
{ "inicio": "a", "nos": {
  "a": { "quem": "Lia", "texto": "Essa peça tem dono.", "opcoes": [
    { "texto": "Comprei.", "vai": "b", "marca": "mentiu" },
    { "texto": "Você quer ou não?", "vai": "c" } ] },
  "b": { "quem": "Lia", "texto": "Claro que comprou.", "vai": "d" },
  "c": { "quem": "Lia", "texto": "Quero. Fecha a porta.", "vai": "d" },
  "d": { "quem": "Lia", "texto": "Mais alguma coisa?", "opcoes": [
    { "texto": "Eu menti. Não comprei.", "vai": "e", "se": "mentiu" },
    { "texto": "Não. Até amanhã.", "vai": "fim" } ] },
  "e": { "quem": "Lia", "texto": "Eu sei. Obrigada por dizer.", "vai": "fim" } } }
```

A escolha do começo liga a marca `mentiu`, os caminhos se reúnem em `d`, e a marca abre uma opção lá. `"se": "!mentiu"` pede a marca desligada.

- **ERRO:** beco sem saída, fala inalcançável, laço sem fim, condição que ninguém ativa antes daquela fala e cena em que todas as opções podem sumir. Um par oposto (`chave` e `!chave`) está certo: sempre sobra uma.
- **AVISO:** texto longo, marca que ninguém lê depois de gravada e escolha falsa, com duas opções que dão no mesmo.

Marca que vem do jogo, ou de uma conversa anterior, entra em `--marcas tem_chave`. Marca do diálogo que só o jogo lê, como a que muda o preço da loja, entra em `--lidas mentiu`.

## Escrever com IA

- Peça **três versões com intenções diferentes** e misture. A primeira resposta é a mais comum.
- Proíba o que ela repete: "um arrepio percorre", antíteses, frases de efeito no fim de cada fala.
- Dê limite de caracteres, contexto da cena e o que o personagem **não** diz.
- A decisão do que a história é continua sua.

## Verifique

- O validador passa com 0 erro e 0 aviso.
- Peça a alguém que resuma a história depois de jogar, sem ler nada extra.
- Pule todos os diálogos: o jogo ainda se entende?
- Cada escolha aparece de novo pelo menos uma vez. O validador confere se cada marca é lida em uma fala que vem depois; o tom da resposta, só você.

## Armadilhas

- **Lore em cartas pelo chão** no lugar de história.
- **Escolha falsa,** com o mesmo resultado. Uma vez passa; na segunda, a pessoa para de escolher.
- **Texto dentro do código.** Use tabela com chave desde o início, para traduzir.
- **Concatenar pedaços** ("você achou " + n + " chave(s)") quebra em outros idiomas.

## Skills vizinhas

`level-design` conta com o espaço. `hud-ux` mostra as falas. `asset-licensing` se houver voz ou texto de IA a declarar. `localization` prepara as falas para outros idiomas.
