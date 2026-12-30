---
name: dialogue-quests
description: Roda conversa com escolhas e missões, com objetivos contados, prêmio uma vez só, diário e save no meio. Use quando o NPC repete a mesma coisa, o diálogo trava, a missão não completa ou paga duas vezes, ou quando pedirem "sistema de diálogo", "sistema de missões", "quest log" ou "Yarn Spinner".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity, fonte
---

# Dialogue and quests

Conversa e missão parecem dois sistemas e são um só: uma memória do que já aconteceu, lida por condições. Quando ela existe, a personagem reage ao que a pessoa fez antes de falar com ela, e a missão não conta errado. Esta skill é o motor e os dados. O que a personagem diz, e se vale a pena ler, é da `narrative-design`.

## Quando usar

- Conversa com escolhas, personagem que lembra, missões, diário.
- A conversa trava, a missão não fecha, o prêmio sai duas vezes ou o save volta no lugar errado.

**Não é esta skill:** escrever a história e as falas (`narrative-design`); a caixa de texto, o retrato e o diário na tela (`game-ui`); plural, fonte e texto que não cabe em outro idioma (`localization`).

## Peça assim

> Faça as conversas e missões de **[RPG em Godot]** com a `dialogue-quests`. Dados em JSON no formato da `narrative-design`, com desvio, soma, evento e id nas opções. Uma memória só, em números, guarda marcas e contadores; ouro e itens são lidos da mochila, nunca copiados. **[Lia]** precisa reagir a quem já fez **[os lobos]** antes de falar com ela. O prêmio sai pela transação do inventário, uma vez. Salve no meio da conversa e volte na mesma fala. Rode `missoes.mjs` nos dados e corrija até dar 0 erro. Não faça a tela agora.

## Escrever o seu ou usar pronto

| Use | Quando | Onde roda | Licença |
|---|---|---|---|
| O desta skill | dezenas de conversas curtas, o mesmo dado em várias engines, um agente escrevendo e testando | Godot, web, Unity | a da Forja |
| [Ink](https://github.com/inkle/ink) | muita prosa que se ramifica dentro da frase, com quem escreve em arquivo de texto | Unity, pelo pacote da inkle; web, por [inkjs](https://github.com/y-lohse/inkjs) 2.4.1; Godot com C#, por [godot-ink](https://github.com/paulloz/godot-ink) | MIT |
| [Yarn Spinner](https://github.com/YarnSpinnerTool/YarnSpinner-Unity) | muita conversa entre personagens, com tradução por linha | Unity 2022.3 ou mais nova. O [do Godot em C#](https://github.com/YarnSpinnerTool/YarnSpinner-Godot) se diz em construção e sem suporte oficial | MIT |
| [Dialogic 2](https://github.com/dialogic-godot/dialogic) | visual novel no Godot, com retratos e linha do tempo no editor | Godot 4.5 ou mais novo; ainda sai como alpha (2.0-Alpha-21) | MIT |
| [Dialogue Manager 4](https://github.com/nathanhoad/godot_dialogue_manager) | conversa no Godot escrita como roteiro, com tradução pelo `tr()` | Godot 4.6 ou mais novo | MIT |
| [Twine](https://github.com/klembot/twinejs) | rascunho jogável da ramificação, antes de ter jogo | navegador; exporta HTML | editor GPL-3.0; o formato da história tem a própria (SugarCube é BSD) |

Licenças, versões e requisitos lidos no repositório de cada um, abertos em 30/12/2026. O README e os dois manuais do Ink não falam de tradução: se o jogo vai ter mais de um idioma, resolva isso antes de escolher. Com qualquer um deles, a memória e as missões daqui continuam valendo: ligue as variáveis da ferramenta em `Memoria` e use os eventos dela no lugar de `evento`.

## Como fazer

1. **Tenha uma memória só, em números.** Marca vale 0 ou 1, amizade é um número, e tudo o que acontece soma em um contador: `matou:lobo`, `falou:oficina`. O contador nunca zera.
2. **Leia o que mora em outro lugar, não copie.** Ouro, itens e estado das missões entram na memória por função. Uma marca `tem_peca` continua ligada depois que a pessoa vende a peça.
3. **Comece cada conversa por um desvio,** do estado mais avançado para o menos: entregue, pronta, ativa, já fez algo que ela elogiaria, primeira vez. É isso que evita a mesma fala repetida.
4. **Execute o evento antes de escolher a próxima fala.** "Aqui está" tenta entregar na hora, e a fala seguinte já sabe se a mochila estava cheia.
5. **Nunca prenda o jogador.** Fala que não existe, escolhas que sumiram todas e desvios em círculo terminam a conversa, registram o defeito e devolvem o controle.
6. **Dê id fixo às opções.** A escolha e a tradução usam o id, e não a posição: basta uma opção escondida ou nova para a posição mudar. Traduza primeiro e troque `{engrenagem}` pelo número depois.
7. **Conte os objetivos por diferença.** No aceite, guarde quanto o contador já marcava. Progresso é o de agora menos isso; com `"antes": true`, vale desde o começo do jogo.
8. **Pague uma vez.** Marque como entregue *antes* de pagar, e volte atrás se o inventário recusar. O que a missão leva e o que ela dá saem na mesma transação (`inventory-items`).
9. **Salve junto:** memória, missões, inventário e, no meio da conversa, a cena e a fala. Ao voltar, não repita os efeitos dela.
10. **Jogue todos os caminhos no CI,** com o script abaixo.

## O formato

É o JSON da `narrative-design`, e o motor toca o exemplo dela sem mudar nada. Dê só um `id` à cena: sem ele, `falou:` não conta, o texto não se traduz e o save não acha a conversa. Os outros campos novos são opcionais:

| Campo | Em | Faz |
|---|---|---|
| `se` | opção | além de `marca` e `!marca`: `amizade>=3`, `peca.pronta`, `matou:lobo>=3 e !elogiou`. Não há "ou": use duas opções |
| `marca`, `soma`, `evento` | fala ou opção | liga a marca; `{ "amizade": 1 }`; manda o jogo fazer `aceitar:peca`, `entregar:peca`, `cobrar:5` ou `abrir:loja` |
| `desvio` | fala | não aparece: segue a primeira opção que vale. Deixe a última sem `se`, e os textos vazios |
| `id` | opção e cena | a chave de tradução e do save. `--numerar` preenche os que faltam |

```json
"chegada": { "desvio": true, "texto": "", "opcoes": [
  { "texto": "", "se": "peca.entregue", "vai": "amiga" },
  { "texto": "", "se": "peca.pronta", "vai": "trouxe" },
  { "texto": "", "se": "peca.ativa", "vai": "cobra" },
  { "texto": "", "se": "matou:lobo>=3 e !elogiou", "vai": "fama" },
  { "texto": "", "vai": "pedido" } ] },
"trouxe": { "quem": "Lia", "texto": "São essas mesmo.", "opcoes": [
  { "id": "o3", "texto": "São suas.", "evento": "entregar:peca", "vai": "pago" },
  { "id": "o4", "texto": "Ainda não.", "vai": "fim" } ] }
```

A cena completa está em [demo/oficina.json](demo/oficina.json), e as missões, em [demo/missoes.json](demo/missoes.json):

```json
{ "id": "peca", "titulo": "Engrenagens para Lia", "se": "!morreu:lia", "falha": "morreu:lia",
  "premio": { "leva": { "engrenagem": 3 }, "da": { "lanterna": 1 }, "moedas": 50 },
  "etapas": [ { "id": "achar", "texto": "Procure no ferro-velho", "objetivos": [
    { "id": "engrenagens", "texto": "Engrenagens", "conta": "engrenagem", "n": 3, "antes": true } ] } ] }
```

```text
bloqueada → disponivel → ativa ⇄ pronta → entregue
                            └───────┴──→ falhou        "repete": true volta para disponivel
```

`pronta` é calculada, e não gravada: quem vende uma engrenagem volta para `ativa`. Cada estado e o nome da etapa atual valem em qualquer condição: `peca.pronta`, `estrada.avisar`, `caca.vezes>=3`. Na missão que repete, `entregue` continua valendo até o próximo aceite, junto com `disponivel`: no desvio do começo, teste `disponivel` antes.

| Objetivo | `conta` | `antes` |
|---|---|---|
| matar 5 lobos a partir de agora | `matou:lobo` | |
| acender 2 fogueiras, valendo as que já estão acesas | `acendeu:fogueira` | `true` |
| ter 3 engrenagens na mochila | `engrenagem` | `true` |
| levar um recado a Lia, no meio da missão | `falou:oficina`, que a própria conversa soma ao terminar | |
| matar ou convencer o chefe | `resolveu:chefe`, que os dois caminhos registram | |

- **Quem paga não pede `falou:`.** Ele só soma quando a conversa acaba. Se a última etapa pede para falar com Lia, e é Lia quem entrega o prêmio, ele só sai na segunda conversa. Deixe a missão ficar pronta quando a tarefa acaba, e a conversa entrega. `falou:` serve para etapa do meio e para missão entregue pelo código, como a `estrada` do exemplo.
- **Quem oferece testa antes.** A opção que aceita leva `"se": "peca.disponivel"`. Sem isso, a personagem agradece por uma missão bloqueada, e nada entra no diário.
- **Cobrar é evento, e não `soma`.** `"soma": { "ouro": -5 }` grava na memória um número que a mochila esconde, e a pessoa passa de graça para sempre. Use `"se": "ouro>=5", "evento": "cobrar:5"`, que sai pela mesma transação do prêmio.
- **Duas missões que se excluem:** em cada uma, `"se": "!outra.entregue", "falha": "outra.entregue"`. Entregar uma fecha a outra, mesmo aceita.
- **Missão sem ninguém para receber:** chame `entregar` quando `novas` disser `pronta`, e de novo quando a mochila mudar. Se estava cheia, a missão continua pronta, e `novas` não repete o aviso.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Navegador ou Node | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

## Confira os dados

```bash
node scripts/missoes.mjs missoes.json oficina.json taverna.json --itens itens.json --de-fora ouro
node scripts/conversa.mjs oficina.json --numerar                       # id fixo nas opções novas
node scripts/missoes.mjs missoes.json oficina.json --textos > tudo.csv  # o CSV para traduzir
```

[scripts/missoes.mjs](scripts/missoes.mjs) confere as missões e joga cada cena com o motor de [scripts/conversa.mjs](scripts/conversa.mjs): todas as escolhas, todas as combinações do que vem de fora, e de novo depois do fim. Ele acusa conversa sem saída, escolhas que somem todas, fala que ninguém alcança, nome que ninguém grava (quase sempre erro de digitação), missão que depende dela mesma ou que é oferecida sem estar disponível, missão que fica impossível se algo acontecer antes do aceite, prêmio com item que não existe e entrega que leva mais do que a missão pede. `--itens` recebe o catálogo da `inventory-items`, `--de-fora` lista o resto que o jogo responde por função, e `--do-codigo`, o que o código também soma na memória. Cena com muitas marcas independentes passa do limite de 100 mil situações, e o aviso diz que a busca foi parcial.

No fim ele lista os contadores que o jogo precisa registrar, os eventos que precisa atender e as missões que nenhuma conversa aceita ou entrega. Procure cada um no código: `matou:lobos` lá e `matou:lobo` aqui é uma missão que nunca anda, sem erro nenhum.

O `dialogo.py` da `narrative-design` continua útil para fala longa e escolha falsa. Ele entende as condições novas; passe em `--marcas` o que vem de outra conversa.

## Verifique

- `node scripts/missoes.mjs` com os seus dados dá 0 erro. Apague uma letra de uma condição e veja o erro aparecer.
- Cumpra o objetivo antes de falar com a personagem, e depois fale: ela reage, e a missão começa contando certo.
- Entregue com a mochila cheia, abra espaço e entregue de novo. Toque duas vezes no botão de entregar: um prêmio só.
- Salve no meio da conversa, feche o jogo e volte: a mesma fala, e a amizade não subiu de novo. Com a caixa aberta, carregue um save sem conversa: ela fecha.
- Troque o idioma no meio da conversa e com uma opção escondida: cada opção mostra o próprio texto.
- `node scripts/conversa.mjs --teste` e `node scripts/missoes.mjs --teste` passam.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs dialogue-quests`, `node bancada/godot.mjs dialogue-quests` e `node bancada/csharp.mjs dialogue-quests`.

## Armadilhas

- **Contador dentro da missão.** Ele não sabe do que veio antes do aceite, e duas missões de lobo somam em dobro ou só em uma. O contador é do mundo.
- **Escolha pela posição na lista.** A opção 0 da tela não é a opção 0 do arquivo quando a primeira está escondida.
- **Etapa salva por número.** Uma etapa nova no meio, e todos os saves andam para trás. Salve o id.
- **Personagem que morre antes de pedir ajuda.** A missão abre e nunca fecha. Ponha a falha também no `se`: `!morreu:lia`.
- **Item de missão que dá para vender ou jogar fora.** Bloqueie no inventário, ou deixe o objetivo voltar atrás, como aqui.
- **Missão que pede item único.** O inventário só solta o exemplar que alguém escolheu, e a entrega pela conversa é recusada sempre. Dê ao item da missão um id só dele, como `espada_do_pai`, sem `unico`. Se escolher faz parte do jogo, abra a tela com um evento seu e entregue pelo código, passando o `uid` ao premiar.
- **Prêmio pago e save perdido.** Missão e inventário em arquivos separados pagam duas vezes para quem fecha o jogo na hora certa.
- **Mesma marca em duas conversas.** A memória é uma só, e `mentiu` para Lia vale também para o ferreiro. Use `lia_mentiu`.
- **Copiar e colar uma opção com o id junto.** As duas passam a dividir a tradução. O script acusa.
- **Diário em ordem de dicionário.** O JSON do Godot sai em ordem alfabética, e a ordem do aceite se perde. Ela é gravada em `ordem`.

## Skills vizinhas

`narrative-design` escreve. `inventory-items` cobra e paga. `game-ui` mostra a fala, as escolhas e o diário. `localization` cuida do CSV, que traz também o nome de quem fala. `save-system` grava. `level-design` põe a personagem no caminho.
