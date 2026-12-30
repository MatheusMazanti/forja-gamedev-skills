---
name: game-ui
description: Constrói menus que não quebram, com pilha de telas, foco por controle, escala do celular ao ultrawide, opções e lista longa, e a mão de cartas. Use quando o foco some, o jogo reage com o menu aberto, a tela corta no celular, ou pedirem "menu de pausa", "tela de opções", "arrastar carta".
metadata:
  forja-origem: complementar
  forja-verificacao: demo, godot, script, unity
---

# Game UI

O menu que funciona no seu monitor, com o seu mouse, quebra em quatro lugares: no controle, no celular em pé, no idioma mais comprido e no quadro em que fecha. Quase tudo se resolve com uma peça só, a pilha de telas, que decide quem responde, quem pausa e onde o foco está. Esta skill entrega essa peça e o que se apoia nela.

![O mesmo menu em três telas, com posição fixa e com esta skill](demo/antes-depois.jpg)

## Quando usar

- Vai criar menu principal, pausa, opções, loja, inventário ou qualquer tela com botão.
- O menu existe, e o controle se perde nele, ou o personagem age enquanto ele está aberto.
- A partida inteira se joga pela interface: mão de cartas, tabuleiro.

**Não é esta skill:** o que mostrar durante o jogo, onde e com que urgência (`hud-ux`); trocar tecla e ler o analógico (`input-handling`); contraste, daltonismo e tamanho mínimo de letra (`accessibility`); traduzir os textos (`localization`); regras de pilha, peso e equipamento (`inventory-items`).

## Peça assim

> Crie os menus de **[jogo]** em **[engine]** com uma pilha de telas: **[título, pausa, opções, inventário]**. Só a tela de cima responde a controle, teclado, mouse e toque; a pausa sai da pilha; o jogo volta só quando o botão que fechou o menu for solto. Todo menu abre com foco visível, e voltar devolve o foco. Tamanhos em unidades: 1 unidade é 1 dp no celular e cresce no monitor a partir de 1280×720. Coluna de até 560 unidades, que rola, com texto que quebra a linha. Lista de **[1.000]** itens com até 20 linhas criadas. Opções valem na hora e gravam ao sair. Teste sem mouse em 3440×1440 e em celular em pé, com textos 40% maiores.

## Como fazer

1. **Ponha uma pilha no comando.** Cada camada diz três coisas: cobre a de baixo ou flutua, fecha com B ou não, pausa ou não. O jogo está pausado se *alguma* camada pausa. Se cada tela liga e desliga a pausa por conta própria, fechar as opções despausa o jogo com o menu de pausa ainda aberto.
2. **Só a de cima responde.** Desligue foco e mouse na tela de baixo inteira. Esconder não basta: a janela de "Tem certeza?" deixa a tela de baixo à vista, e o direcional anda até ela.
3. **Trave o jogo em um lugar só**, parado e sem entrada, e solte quando o botão que fechou o menu for solto. Senão, o mesmo B fecha a pausa e faz o personagem rolar. Só conta botão apertado com o menu aberto: o do pulo, preso desde antes da pausa, é do jogo, e quem pausa no ar volta com ele preso. No outro sentido, o Esc que abriu a pausa não pode fechá-la no mesmo quadro. A leitura de entrada do jogo pergunta por essa trava antes de segurar uma tecla: se ela segurar o Espaço com o menu aberto, o botão não responde.
4. **Nunca deixe a tela sem foco.** Ela abre com foco, voltar devolve o botão de origem, e botão que sumiu passa o foco ao mais perto. Clicaram no vazio? A primeira seta traz o foco de volta, e Enter ou A não ficam sem resposta.
5. **Um destaque só.** O foco acompanha o mouse, e o anel aparece com controle e teclado. Faça o anel com uma cor clara e uma borda escura: uma das duas contrasta com qualquer cena.
6. **Repita ao segurar o direcional:** 0,4 s de espera, depois 10 por segundo. O teclado já repete sozinho; o controle, em quase toda engine, não.
7. **Meça tudo em unidades, e não em pixels.** `unidade = máximo(mínimo(lado maior ÷ 1280, lado menor ÷ 720), densidade) × opção`, onde densidade é pixels por dp no celular e 1 no monitor. Limite a opção para sobrarem ao menos 320 a 360 unidades no lado curto.
8. **Um corpo de tela para todas:** coluna no meio com largura máxima, que rola quando não cabe, dentro da área segura. A altura do botão vem do texto, com mínimo de 48.
9. **Visual em um lugar só.** Cores, tamanhos, anel e som de botão saem do tema. A tela cria botões e não escreve cor.
10. **Lista longa recicla linhas.** Altura fixa; o item `i` usa sempre a linha `i % linhas`; o foco é da lista, e o item marcado é um número. Se o foco for da linha, rolar com o mouse troca o item embaixo dele. Com zero itens, ela solta o foco e não escolhe nada. Escolha ao soltar, e não ao apertar: o dedo que encosta para rolar compraria um item. L1 e R1 andam por página: de um em um, 800 itens levam 80 s. Com várias colunas, a mesma lista é a grade da mochila: A pega o item, o direcional leva, A solta. Serve a controle, dedo e mouse, e dispensa o arrastar.
11. **O que não tem volta pergunta.** Foco em Cancelar, B cancela, o botão diz o verbo ("Apagar") e a frase diz o que se perde. Mudança de resolução cancela sozinha em 10 s: a tela pode ter ficado preta.
12. **Opções valem na hora e gravam ao sair da tela,** em arquivo separado do save. Ao ler, prenda cada valor na faixa: o arquivo pode ser de outra versão. Aplique tudo antes da primeira tela.
13. **Desligue o botão que manda pedido** (comprar, entrar na sala) até a resposta chegar. Dois toques rápidos compram duas vezes.
14. **Tela que abre sozinha espera 0,7 s antes de aceitar botão:** fim de partida, subiu de nível. A pessoa ainda martela o pulo, que é o mesmo botão que aperta "De novo", e o resultado some sem ser visto.

### Jogo jogado pela interface: mão de cartas e tabuleiro

1. **A mesa é a tela de baixo da pilha,** fixa e sem pausa. Foco, setas, repetição e controle já vêm dela, e B ou Start abrem a pausa por cima.
2. **Marcar mostra, confirmar usa.** O mouse passa por cima e clica; o controle anda e aperta A. O dedo não passa por cima de nada: o primeiro toque mostra o que a carta vai fazer, e o segundo usa. A carta que ganhou o foco sozinha não conta como mostrada.
3. **Arrastar para fora da mão usa; soltar em cima dela desiste.** Escorregar de lado passa de carta em carta: com sete cartas em pé, sobra uma faixa de 31 unidades de cada uma, mais fina que o dedo.
4. **A carta usada sai na hora, e a vizinha fica com o foco.** O que voa até o alvo é só o desenho: botão que ainda anima aceita o segundo toque, e a carta é usada duas vezes. Mão vazia? O foco vai para "Passar a vez", e a mão nova o traz de volta: se ele ficar lá, o segundo A passa a vez sem jogar.
5. **Só o desenho sobe e cresce.** Se o botão subir junto, o mouse fica embaixo dele, a carta desce, e a tela pisca.
6. **Meça a mão pela altura da tela,** até 40% dela, e deixe só a marcada no tamanho cheio. A escala do passo 7 serve para menu em coluna: a carta de 216 unidades que toma 30% de um monitor toma 55% do celular deitado.

## Código

Abra só o arquivo da sua engine:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado: menus percorridos com botões de controle, cinco telas, pixels do anel |
| Navegador, título, pausa e fim | [references/web.md](references/web.md) | executado em Chromium: teclado, mouse, toque e controle, com o jogo junto |
| Navegador, com opções, telas empilhadas ou lista longa | [references/web-completa.md](references/web-completa.md) | executado em Chromium, e em três tamanhos de tela |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Godot, mão de cartas ou tabuleiro | [references/mao-godot.md](references/mao-godot.md) | executado: jogada com dedo, mouse e controle |
| Navegador, mão de cartas ou tabuleiro | [references/mao-web.md](references/mao-web.md) | executado em Chromium: dedo, mouse, teclado e controle |

## Valores de partida

| O quê | Valor | Origem |
|---|---|---|
| Altura do botão | 48 unidades ou mais | o mesmo mínimo de toque de `input-handling` |
| Letra do menu | 22 unidades | ponto de partida |
| Largura da coluna | até 560 unidades | ponto de partida: perto de 45 letras por linha |
| Margem | 24 unidades, ou a área segura se for maior | ponto de partida |
| Repetição ao segurar | 0,4 s, depois a cada 0,1 s | ponto de partida: 8 itens no primeiro segundo |
| Para dizer que é mouse | 8 pixels andados | ponto de partida: mesa treme 1 pixel por vez |
| Prazo para manter a resolução | 10 s | ponto de partida |
| Espera da tela que abre sozinha | 0,7 s | ponto de partida: um martelar rápido dá um aperto a cada 0,15 s |
| Mão de cartas | até 40% da altura da tela, com a carta desenhada em 156×216 | ponto de partida: em 844×390, cabem sete lado a lado |
| Para dizer que é arrastar | 12 unidades (na web, 12 pixels de CSS) | ponto de partida: o dedo treme |

O que a unidade dá em telas reais, com botão de 48:

| Tela | Unidade | Sobra para a interface |
|---|---|---|
| 1280×720 | 1 | 1280 × 720 |
| 3440×1440 | 2 | 1720 × 720 |
| celular de 1170×2532, 3 pixels por dp | 3 | 390 × 844 |
| o mesmo celular com base fixa de 1280×720 | 0,91 | letra de 22 com 6,7 dp de altura, ilegível |

## Verifique

- Feche a pausa com B e segure o botão: o personagem só reage depois de soltar. Abra a pausa, entre nas opções e volte: o jogo continua parado.
- Desligue o mouse e percorra tudo com o controle. Em cada tela, diga em voz alta qual botão está marcado.
- Com uma pergunta aberta, aperte as quatro direções várias vezes: o foco não sai dela. Aperte A duas vezes rápido no botão perigoso: nada se perde.
- Abra as telas em 3440×1440 e em 390×844, com textos 40% maiores: nada corta, e todo botão com foco está inteiro na imagem.
- No celular, arraste a partir de um botão, de uma barra e de um item da lista: a tela rola, e nada é apertado.
- Conte os nós ou elementos da lista de mil itens: até 20 linhas. Abra a mesma lista vazia: o controle sai dela, e A não faz nada.
- Na tela de opções, pare em cada controle: a barra de volume também tem anel, e segurar para o lado a move sem parar.
- Mude o volume, feche o jogo, abra: o valor ficou. Escreva `volume=900` no arquivo: vira o máximo.
- Feche a pausa com o Espaço em cima de Continuar: ela fecha, e o personagem não pula.
- Pause no meio de um pulo, com o botão preso, e volte sem soltar: o pulo continua de onde estava. Clique no fundo do menu e aperte Enter: ele responde.
- Acabe a partida martelando o pulo: a tela de fim fica.
- Na mesa de cartas, no celular: um toque só mostra, dois usam, e soltar em cima da mão não usa nada. No controle, jogue a mão inteira sem perder o foco.
- Quem copiou o módulo do navegador roda, depois de mexer nele, `node scripts/menu.mjs --teste`, `node scripts/juntas.mjs --teste`, que abre o Chrome e joga com o menu e a entrada juntos, e `node scripts/mesa.mjs --teste`, que joga a mão de cartas.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs game-ui`, `node bancada/visual.mjs game-ui`, `node bancada/scripts.mjs game-ui` e `node bancada/csharp.mjs game-ui`.

## Armadilhas

- **Trocar de fase com a pausa aberta.** A cena nova nasce congelada. Feche a pilha inteira antes de carregar.
- **Direcional que pula botões.** Escolher o vizinho pelo centro faz o botão largo de baixo perder para um pequeno no canto. Meça a distância entre as bordas no eixo de lado, como no código da web.
- **Um empurrão do analógico que anda dez itens.** O eixo manda um evento a cada mudança de valor. Conte a passagem pela zona morta, e não os eventos.
- **Menu alto centralizado** perde o primeiro botão em tela baixa, e a rolagem não chega até ele. Centralize só quando couber.
- **Botão desligado sem explicação.** Deixe-o receber foco e diga o motivo ("Faltam 30 moedas").
- **Confirmar com A em um menu e com B em outro.** No controle da Nintendo as posições são trocadas: siga o da plataforma.
- **Atalho de tela dentro do botão.** Cada botão abre a tela pela pilha. Quem liga `visible` direto deixa a pausa, o foco e a trava para trás.
- **Animação de entrada que atrasa o botão.** Aceite a entrada desde o primeiro quadro e deixe a animação correr por cima.

## Skills vizinhas

`hud-ux` decide o que aparece e desenha o fluxo; o `telas.gd` de lá é a versão mínima desta pilha, só com abrir e voltar. `input-handling` troca teclas e lê o toque. `localization` testa os textos que crescem. `accessibility` revisa cor e tamanho. `game-feel` anima o botão. `save-system` guarda a partida. `inventory-items` dá as regras do que a lista mostra.
