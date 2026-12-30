---
name: turn-based-systems
description: Monta jogo por turnos, tático em grade ou de cartas com a regra separada da animação, intenção do inimigo à vista, desfazer, reação e prévia. Use quando a vez trava, desfazer estraga a partida, a prévia mente, ou quando pedirem "por turnos", "tático", "hexágono", "iniciativa" ou "deckbuilder".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity
---

# Turn-based systems

Em jogo de turnos, a regra decide em um instante e a tela leva segundos para contar. Quando as duas se misturam, o dano some se a pessoa acelera a animação, desfazer devolve meia jogada e a prévia promete o que o golpe não cumpre. Esta skill separa as duas e traz o motor pronto, o mesmo para tático, RPG e cartas, em três engines. Ela não diz se o jogo é bom: isso é das fichas de `genre-recipes`.

## Quando usar

- Vai começar um tático, um RPG por turnos ou um jogo de cartas.
- A vez trava quando alguém morre no contra-ataque, ou a máquina joga por cima da animação.
- O inimigo precisa mostrar o que vai fazer, e o número do ícone tem de bater com o golpe.
- Precisa de desfazer, replay, partida por turnos em rede ou um bot que jogue mil partidas.

**Não é esta skill:** o que entra na primeira versão e os números do gênero (`genre-recipes`, nas fichas de tático, RPG por turnos e cartas); quanto dano cada golpe dá (`combat-system`, `difficulty-balance`); inimigo em tempo real (`enemy-ai`); separar regra e tela em jogo de ação (`game-architecture`).

## Peça assim

> Monte as regras do meu **[tático em hexágonos, 4 contra 4]** com a `turn-based-systems`, sem tela primeiro. Iniciativa por **[linha do tempo]**, reações de **[aparar e vigiar]**, prévia com chance e dano, e desfazer o movimento enquanto nada foi revelado. Unidades, ações e reações em dados. Prove sem tela: 400 comandos sorteados, em que desfazer tudo devolve cada estado e a mesma semente repete a partida, e 100 partidas da máquina contra ela mesma. Só depois ligue a cena, tocando a lista de fatos.

## Como fazer

```text
clique, máquina ou rede → comando → MESA (confere, aplica, resolve a pilha) → fatos → fila da tela → animação
```

1. **O estado é dado puro:** números, textos e listas, com o gerador de sorte dentro. Nada de nó, `GameObject` ou relógio. O da partida de exemplo, com 6 bonecos, tem 1,5 KB.
2. **Tudo entra por um comando:** `{ tipo: 'agir', quem: 'a1', acao: 'espada', alvo: 'b1' }`. `validar` devolve o motivo da recusa, e `comandos()` lista tudo o que vale agora. A tela, a máquina, a rede e o teste usam a mesma porta.
3. **Escreva no estado em um lugar só.** `mudar()` guarda o valor antigo em um diário. Desfazer é ler o diário de trás para frente, então efeito novo já nasce com desfazer. Escrever o inverso de cada comando à mão falha na primeira reação em cadeia. Copiar o estado inteiro antes de cada comando também serve: aqui custou o mesmo.
4. **A tela consome fatos, e nunca o contrário.** A mesa termina a jogada inteira e devolve a lista: andou, errou, levou 4, caiu. Cada fato leva os números novos, e a tela desenha a cópia dela. Pular a animação dá o mesmo resultado.
5. **Resolva por uma pilha guardada no estado.** Efeito põe efeito em cima: em fila, a reação chegaria depois do golpe que ela interrompe. Quando a reação é escolha de alguém, a partida para com a pilha dentro do estado, até vir o comando `responder`. Se a espera fosse um `await` no meio da regra, não daria para salvar, desfazer nem jogar em rede naquele ponto.
6. **Ande casa a casa.** O tiro de quem vigia cabe no meio do caminho, e quem foi empurrado, parado ou ficou sem passos larga o resto. Por cima de aliado ninguém o para, senão os dois acabam na mesma casa.
7. **Todo acaso passa por `escolha(pesos)`.** A prévia joga o comando de verdade uma vez para cada resultado, soma as chances e desfaz. Prévia e golpe são a mesma conta. Se o alvo pode aparar ou anular, ela mostra o golpe sem resposta e avisa em `pergunta`.
8. **Desfazer do jogador tem limite:** só volta o que não sorteou, não comprou carta, não causou reação, não é resposta de ninguém e não passou a vez. Sem isso, vira espiar o futuro.
9. **Golpe, magia e carta são a mesma coisa:** uma ação em dados, com alvo, custo e uma lista de efeitos. A cópia da carta tem número próprio: baratear uma não mexe nas outras.
10. **A máquina testa e desfaz.** Ela olha duas jogadas à frente, pela média dos resultados, em uma cópia com as cartas escondidas reembaralhadas.
11. **Ou ela anuncia, e cumpre.** O inimigo com `plano` escolhe a próxima jogada no fim da vez dele e guarda no estado a ação e o alvo, nunca o número. A tela mostra o que sai de `anuncio()`, que joga a vez dele em uma cópia: fraco, bloqueio e veneno mudam o ícone na hora. Se o alvo cai, a mesma jogada vai para outro. Na vez dele, a máquina não pensa: faz o que mostrou. É o que transforma o turno em escolha entre bater e se defender.

Três jeitos de dar a vez, com a mesma função para decidir e para desenhar a barra de ordem:

| `iniciativa` | Quem age | Serve para |
|---|---|---|
| `lados` | o lado inteiro, na ordem que quiser | tático e cartas |
| `velocidade` | um por um, do mais rápido ao mais lento, e a rodada recomeça | RPG |
| `linha` | quem tem a menor espera; ação leve volta antes | RPG em que a velocidade é escolha |

## Comece pelo motor do tamanho do jogo

| O jogo | Use |
|---|---|
| cartas, um herói contra um inimigo por vez, em Godot ou na web | o `Duelo`, de 140 a 220 linhas: [references/cartas-contra-um.md](references/cartas-contra-um.md) |
| tático, RPG de grupo, vários inimigos, reação, desfazer, rede, ou cartas em outra engine | a `Mesa`, pela tabela abaixo |

Os dois guardam o estado, sorteiam e anunciam do mesmo jeito, e passar do menor para o maior muda poucas linhas dos dados.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado, com a cena animada |
| Navegador ou servidor em Node | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

As três dão a mesma partida: a mesma semente com os mesmos 300 comandos termina no mesmo estado, e a máquina escolhe as mesmas jogadas.

## Os dados

Os efeitos prontos são `golpe`, `dano`, `cura`, `soma` (em qualquer número do boneco: bloqueio, energia, veneno, sem passar de zero para baixo), `comprar`, `empurrar`, `baratear` outra carta, `anular` o golpe que a reação interrompeu e `parar` quem anda. Uma reação é uma ação com `quando`: `antes` do golpe, `depois` dele, ou a cada `passo` de um inimigo na área.

```json
{ "praga":     { "custo": 1, "alcance": 3, "visao": true,
    "faz": [{ "tipo": "golpe", "chance": 100, "dano": [1, 1], "mais": [{ "tipo": "soma", "campo": "veneno", "n": 2 }] }] },
  "investida": { "custo": 1, "alcance": 1, "encerra": true,
    "faz": [{ "tipo": "golpe", "chance": 90, "dano": [3, 5] }, { "tipo": "soma", "campo": "bloqueio", "n": 3, "em": "eu" }] } }
```

| Para | Escreva |
|---|---|
| "cause 6 e compre 1", "bate e se protege", roubo de vida | `"em": "eu"` no efeito. Sem isso, ele cai no alvo: é o adversário que compra |
| efeito só quando o golpe acerta | dentro do `mais` do golpe |
| carta que muda outra da mão | `"alvo": "carta"` na ação. O comando leva `outra`, o número da escolhida |
| bateu, acabou a vez dele | `"encerra": true` na ação |
| mato que protege | `mapa.cobertura`: por casa, quantos pontos de chance o golpe perde |
| fraco, vulnerável | `forca` e `sofre` no estado, em % do dano |
| revidar mais de uma vez por rodada | `reage` no tipo |
| inimigo que mostra o que vai fazer | `"plano": ["uivo", ["pancada", "varrer"]]` no tipo: em ordem, em roda. Uma lista dentro dele é sorteio. Só em jogo sem mapa: com mapa, mostre `ameaca()` |

Defesa fixa, altura e vantagem de arma pedem código, em um lugar só: `acerto()`, que recebe quem bate, o alvo e o golpe. Quem cai no meio da própria ação não termina o resto dela.

[scripts/turnos.mjs](scripts/turnos.mjs) confere os dados e joga a máquina contra ela mesma. Rode a cada mudança de número, mesmo que o jogo seja no Godot:

```bash
node scripts/turnos.mjs --exemplo tatico > dados.json   # ou hex, cartas, intencao: o formato completo
node scripts/turnos.mjs dados.json --partidas 100
```

```text
100 partidas, máquina contra máquina
vence:    azul 35%, rubro 65%
rodadas:  metade das partidas acaba até a 13ª
uso:      defender 27%, fogo 22%, espada 18%, curar 16%, praga 12%, arco 5%
```

O mapa é espelhado, e quem começa perde: anda primeiro e apanha primeiro. `sem fim` na linha `vence` quer dizer que ficar parado se defendendo compensa: no exemplo `hex`, com `defender` dando 4 de bloqueio contra 3,6 de dano médio da espada, nenhuma de 40 partidas acabou.

## Valores de partida

Pontos de partida, para ajustar jogando:

| | Valor |
|---|---|
| Animação | passo 0,12 s, dano 0,3 s, com botão de acelerar e de pular |
| Reações | 1 por boneco (`reage`), que volta no começo da vez dele; ninguém revida um revide |
| Duração de veneno e afins | cai em 1 no fim da vez de quem carrega, e em nenhum outro lugar |
| Intenção | plano de 3 ou 4 passos, com um de preparo antes do golpe forte, que vale o dobro do comum |
| Cartas | mão de 5, limite de 10, energia 3. A carta jogada vai para o descarte depois do efeito |
| Máquina | 2 jogadas à frente, as 6 melhores de cada, até 4 mil testes |

A máquina pensa em 0,5 ms em Node e 9 ms no Godot (mediana no exemplo tático, Xeon a 2,3 GHz), com picos de 40 a 70 ms no Godot. Por isso, lá ela roda em outra linha de execução. No tático e no hexágono, venceu 160 de 160 partidas contra quem joga ao acaso. É um adversário para começar, e não um forte: ela não conta com a resposta do outro lado.

## Verifique

- Jogue 400 comandos sorteados de `comandos()`, guardando o estado em texto a cada um. Desfaça todos: cada estado volta idêntico. Refaça: idem.
- Aplique só os fatos em uma cópia dos bonecos. No fim de cada comando, ela é igual ao estado. Se não for, algum efeito mudou o boneco e não avisou a tela.
- Mostre a chance da prévia e sorteie o mesmo golpe 10 mil vezes: a diferença fica abaixo de 1,5 ponto.
- Anote o número do ícone, ponha fraco no inimigo e passe a vez: o ícone cai na hora, a jogada é a mesma, e a vida que sai é a que ele prometeu.
- Salve no meio de uma pergunta de reação, feche, abra e responda.
- Mate alguém no contra-ataque, na própria vez dele. No meio do caminho, mate, empurre e pare. A partida continua, sem dois na mesma casa.
- `node scripts/turnos.mjs --teste` faz tudo isso na versão web.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs turn-based-systems` (o `turnos.mjs` e o [duelo.mjs](scripts/duelo.mjs)), `node bancada/godot.mjs turn-based-systems` e `node bancada/csharp.mjs turn-based-systems`.

## Armadilhas

- **A vez de quem morreu.** O jogo espera para sempre um comando que ninguém pode dar. Quem cai sai da lista da vez no mesmo efeito.
- **Intenção decidida na vez dele, ou número guardado junto.** No primeiro caso, a tela mostra uma jogada e ele faz outra. No segundo, o jogador enfraquece o inimigo e o ícone não muda. Calcular com os estados de agora também erra: `exposto` com 1 turno acaba antes do golpe. Jogue a vez dele em uma cópia.
- **Somar o `previsto` de dois inimigos.** Cada um conta com o bloqueio inteiro: com 6 de bloqueio contra dois golpes de 6, os dois dizem 0, e saem 6 de vida. No ícone, mostre `bruto`. Para avisar quanto sai na vez toda, some os `bruto` e tire o bloqueio uma vez só.
- **`push` em lista do estado** não passa pelo diário, e desfazer não devolve. Troque a lista por outra.
- **Criar ou apagar campo no meio da partida.** Ao voltar, ele entra no fim, e a ordem em que os efeitos rodam muda. Todo campo nasce no começo, com zero.
- **Carta de custo 0 que compra.** Com duas em um baralho fino, uma traz a outra sem fim, na mesma vez. Dê `exila` a elas.
- **Desempate por acaso.** Dois bonecos com a mesma velocidade trocam de ordem entre engines, e a repetição se perde. Sempre termine a comparação no id, comparado letra por letra e não pela ordem alfabética do idioma.
- **Faísca que sorteia com a sorte do jogo.** Um tremor de câmera a mais e a partida é outra. Enfeite usa outro gerador.
- **Repetir a partida como save.** Muda um número na atualização, e os mesmos comandos levam a outro lugar. Abra pelo estado, e guarde os comandos para replay e para achar defeito.
- **A prévia entrega o segredo.** Ela roda as regras de verdade, inclusive a armadilha que o jogador não viu. Com informação escondida, faça a prévia na cópia sem segredo, a mesma da máquina.
- **Em rede, o fato conta demais.** O cliente manda o comando, o servidor confere se `quem` é dele e aplica. Antes de devolver, tire dos fatos a mão e a ordem do baralho do outro.
- **Visão que só vale para um lado.** Uma linha que soma o erro passo a passo, a partir de quem olha, pode chegar de A a B e não de B a A. Aqui cada ponto sai da conta inteira, e o teste compara os dois sentidos em 90 mapas.

## Skills vizinhas

`genre-recipes` dá a ordem e os números do gênero. `game-architecture` traz a mesma separação para tempo real. `automated-playtest` joga muitas partidas e guarda a semente da que quebrou. `save-system` grava o arquivo. `game-ui` faz o menu de comando, e `game-feel`, o peso de cada fato. `core-loop` acha a ação que nunca vale a pena. `difficulty-balance` diz se a corrida está fácil ou impossível.
