---
name: sprite-animation-2d
description: Anima sprites com âncora no pé, golpe no quadro certo e troca de estados, e desenha personagem e cenário 2D por código, sem imagem. Use quando o golpe falha com FPS baixo, o personagem treme ao virar, o jogo 2D está feio e sem arte, ou quando pedirem "Aseprite", "AnimatedSprite2D" ou "animação 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: demo, script, godot, unity
---

# Sprite animation 2D

Trocar de imagem é fácil. O que quebra é o resto: o golpe que não acerta porque a tela atrasou, o corpo que pula para o lado quando a espada sai, a corrida mais lenta em um monitor do que em outro. Três peças resolvem: uma âncora no pé, um relógio que guarda a sobra e duas camadas de estado.

## Quando usar

- Personagem, inimigo ou efeito feito de quadros desenhados, em folha ou exportado do Aseprite.
- A animação existe e o personagem treme, desliza ao virar, trava em uma pose ou perde o golpe.
- Não há arte nenhuma, e o jogo precisa ficar bonito mesmo assim: vá direto para [references/desenho-por-codigo.md](references/desenho-por-codigo.md).

**Não é esta skill:** quadros em pixel art e pixel do mesmo tamanho (`pixel-art`); esqueleto, IK e modelo 3D (`character-animation`); a física do pulo (`character-controller`); dano e quadros de vantagem (`combat-system`).

## Peça assim

> Anime **[o herói]** com a folha **[heroi.png]** e o JSON do Aseprite. Estados: parado, correr, pular e cair vêm do corpo; golpe, dano e morte são ações com prioridade 1, 2 e 3; as duas primeiras voltam sozinhas, e a morte segura o último quadro. Âncora no pé, em **[16, 24]**. O golpe acerta ao entrar no quadro **[2]**, também com a tela a 5 FPS, e o alcance desliga quando o golpe termina ou é cortado. Rode `folha.mjs` antes. Prove com uma marca no chão: o pé não sai dela ao virar nem ao golpear.

## Como fazer

1. **Escolha a âncora antes de animar.** É um ponto do quadro inteiro, quase sempre entre os pés, igual em todos os quadros. Posição, espelho e achatamento partem dela.
2. **Exporte com espaço e com os dados.** Do Aseprite (opções lidas na [documentação da linha de comando](https://github.com/aseprite/docs/blob/main/cli.md) e no [exportador](https://github.com/aseprite/aseprite/blob/main/src/app/doc_exporter.cpp), abertos em 30/12/2026; o Aseprite não foi executado aqui):

   ```bash
   aseprite -b heroi.aseprite --trim --extrude --shape-padding 2 --sheet-type packed \
     --list-tags --list-layers --list-slices --format json-array --data heroi.json --sheet heroi.png
   ```

   Cada tag vira uma animação. O nome do evento vai no *User Data* do cel, e anda junto quando alguém insere um quadro. A âncora é uma slice `pe` com pivô. No campo *Repeat* da tag, 1 toca uma vez, e o vaivém com 1 só vai, sem voltar.

   Cel ligado (*linked*), que segura a pose, leva o mesmo texto a todos os quadros dele, e o golpe acertaria duas vezes. Os leitores desta skill ficam com o primeiro da sequência. Em outro importador, desligue o cel do evento (*Unlink*).
3. **Confira a folha antes de escrever código** com [scripts/folha.mjs](scripts/folha.mjs). Ele acha quadro vazio e JSON de outra exportação. Na folha em grade, acha também corte errado e quadro colado no vizinho, e mostra onde está o pé em cada linha:

   ```bash
   node scripts/folha.mjs heroi.png --aseprite heroi.json
   node scripts/folha.mjs comprada.png --quadro 32x24 --margem 2 --espaco 2
   node scripts/folha.mjs colada.png --quadro 32x24 --extrudar nova.png
   ```

4. **Guarde a sobra do relógio.** Ao trocar de quadro, subtraia a duração dele; não zere o cronômetro.
5. **Percorra todos os quadros do intervalo** e avise cada um. Comparar o quadro atual com o do golpe perde o golpe quando a tela atrasa.
6. **Separe base de ação.** A base (parado, correr, pular, cair) sai do corpo, a cada passo. A ação (golpe, dano, morte) toca uma vez por cima, só cede a uma de prioridade maior e volta para a base de agora, não para a de quando começou.
7. **Desligue no fim, e não só no quadro.** O dano corta o golpe entre o "liga" e o "desliga". Quem acende a hitbox apaga no aviso de fim, que sai nos dois casos.
8. **Acerte no próprio aviso.** Com a tela lenta, "liga" e "desliga" chegam no mesmo quadro. Pergunte à física quem está no alcance nessa hora, em vez de ligar uma área e esperar.
9. **Ponha o relógio no lugar certo.** Se o quadro decide dano, ele anda no passo fixo da simulação (`fixed-timestep`). Se é só desenho, anda com a tela.
10. **Case a corrida com o chão:** FPS da animação = velocidade ÷ quantos pixels o pé apoiado recua por quadro. A 96 px/s, com 8 px por quadro, são 12 FPS.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado: tempo, física e pixels |
| Navegador (Canvas, e a lógica para Phaser, Pixi ou three.js) | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

Sem imagem pronta, [references/desenho-por-codigo.md](references/desenho-por-codigo.md) traz paleta por hora do dia, fundo em camadas e personagem de peças em Canvas 2D, e [references/desenho-no-godot.md](references/desenho-no-godot.md), o mesmo no Godot (os dois executados). O personagem de peças usa a mesma âncora no pé e as mesmas duas camadas de estado; troca o relógio de quadros pela distância andada.

A conta que mais falta é a da âncora, igual nas três:

```text
borda na tela = x do pé ± (borda no quadro inteiro − âncora) × escala      − quando está virado
borda no quadro inteiro = deslocamento do recorte (spriteSourceSize) + borda do recorte
```

Em pixel art, a borda precisa cair em um pixel inteiro do jogo. A versão web arredonda na conta. No Godot e na Unity, quem faz isso é desenhar em baixa resolução e ampliar: *Stretch Mode* em `viewport`, ou a *Pixel Perfect Camera* com *Upscale Render Texture* (`pixel-art`; não executado aqui).

## O que esperar

![O mesmo golpe, com o recorte centralizado e pela âncora](demo/antes-depois.jpg)

Medido nos testes desta skill:

| Situação | Jeito comum | Com as três peças |
|---|---|---|
| Golpe de 4 quadros recortados, virando para os dois lados | o pé sai até 11 px do lugar, em um quadro de 60 px | 0 px |
| Quadros de 80 ms a 30, 60 e 144 Hz, zerando o cronômetro | 80%, 96% e 96% da velocidade | 100% de 10 a 240 Hz |
| Golpe inteiro dentro de uma travada, no Godot | olhar o quadro: 0 acerto; ligar `Area2D`: 0 | 1 acerto |
| Quadro colado no vizinho, filtro linear e zoom quebrado | risco da cor do vizinho | nenhum pixel |

## Valores de partida

Pontos de partida, com pixel art de 24 a 48 px de altura. Duração desigual vale mais que quadro extra.

| Animação | Quadros | Duração de cada um | Camada |
|---|---|---|---|
| parado | 4 | 200 ms | base, repete |
| andar | 6 | 120 ms | base, repete; passo em 2 quadros |
| correr | 6 | 80 ms | base, repete; passo em 2 quadros |
| pular | 2 | 60 ms | base, segura o último |
| cair | 2 | 100 ms | base, repete |
| golpe leve | 4 a 6 | preparo 100, ativo 50, recuperação 150 ms | ação, 1 |
| dano | 1 ou 2 | 150 ms no total | ação, 2 |
| morte | 5 ou 6 | 100 ms | ação, 3, segura o último |

- Tabela de golpes em quadros de 60 FPS, como a de `combat-system`: multiplique por 16,7 ms.
- Achatar no pouso: 1,2 de largura por 0,8 de altura, voltando em 80 ms.

## Verifique

- Ponha uma marca no chão, embaixo do pé. Vire, golpeie e achate: o pé não sai dela. Tire uma captura de cada quadro.
- Golpeie com um inimigo de cada lado e o chão por perto: só o da frente apanha, e o herói não perde vida.
- Trave a tela de propósito (espere 300 ms no meio do golpe) e golpeie 10 vezes: 10 acertos, nem 9 nem 11.
- Conte os passos em 10 s de corrida a 30 e a 144 FPS: a mesma quantidade.
- Leve dano no meio do golpe: o alcance desliga.
- Dê zoom de 1,37×: nenhum risco de cor na borda do personagem.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs sprite-animation-2d`, `node bancada/scripts.mjs sprite-animation-2d`, `node bancada/godot.mjs sprite-animation-2d` e `node bancada/csharp.mjs sprite-animation-2d`.

## Armadilhas

- **`--trim` sem ler `spriteSourceSize`.** Cada recorte tem um tamanho, e centralizar todos faz o corpo tremer. Some o deslocamento, ou exporte sem `--trim`.
- **Pedir a animação a cada quadro.** Se o pedido recomeça, ela congela no quadro 0. Só recomece quando o nome mudar.
- **Ação que repete.** Tag sem *Repeat* vem em laço, o fim nunca chega e o personagem trava no golpe. Trate toda ação como "uma vez".
- **Evento por número no código.** O artista insere um quadro, e o golpe passa a acertar no preparo, sem erro nenhum. Guarde o evento no arquivo de arte.
- **"Cair" piscando em escada e rampa.** O corpo sai do chão por um passo. Só troque depois de 0,08 s no ar.
- **Largura ímpar.** O pé fica no meio de um pixel: use âncora terminada em ,5, ou o personagem anda 1 px ao virar.
- **`json-hash` com nomes repetidos.** Um `--filename-format` sem `{frame}` dá a mesma chave a vários quadros, e só o último sobra. Prefira `json-array`.

## Skills vizinhas

`pixel-art` prepara os quadros. `character-controller` diz se o corpo está no chão e a que velocidade. `combat-system` define os quadros do golpe. `game-feel` dá peso ao acerto, e a pausa dele reduz o tempo que entra no relógio. `tilemaps` tem o mesmo risco entre peças. `lighting-2d` acende a cena desenhada, e `particles` põe a poeira do passo. `fixed-timestep` é onde o relógio anda.
