---
name: game-feel
description: Dá peso às ações com pausa no golpe, tremor de câmera controlado, mola de escala, som e partículas no mesmo quadro, na dose certa. Use quando bater, atirar, pular ou coletar parece fraco, "sem peso", "sem graça", ou quando pedirem "juice", "game feel", "hit stop", "screen shake" ou "impacto".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, unity, unreal
---

# Game feel

O mesmo dano parece um tapa ou uma marretada, dependendo do que acontece nos 100 ms seguintes. O efeito vem da soma no mesmo instante: o alvo reage, o tempo segura, o som ataca. Dose importa: se tudo treme, nada tem peso.

## Quando usar

- A mecânica funciona, e apertar o botão não dá prazer.

**Não é esta skill:** o controle atrasa (`input-handling`, `character-controller`: conserte antes, porque efeito não esconde atraso); o golpe não é justo (`combat-system`).

## Peça assim

> Dê peso a **[acertar o inimigo]** em **[jogo]**. Um evento só, `impacto(nivel, posicao, direcao)`, com 3 níveis. No nível médio: alvo pisca por 2 quadros e recua, pausa de **[0,06 s]**, som em 2 camadas com variação de altura, 8 partículas na direção do golpe, tremor de **[0,3]** de trauma. Opção de tremor de 0 a 100% e de reduzir flashes. Tudo no mesmo quadro do acerto.

## Como fazer

1. **Arrume a resposta primeiro:** reação visível em até 2 quadros do botão.
2. **Comece pelo alvo.** Piscar e recuar comunicam mais que qualquer efeito na tela.
3. **Some nesta ordem:** reação, som, pausa, partícula, tremor. Pare quando estiver bom.
4. **Use três níveis** e distribua:

| Nível | Pausa | Trauma | Partículas | Exemplos |
|---|---|---|---|---|
| leve | – | 0,1 | 3 | passo, moeda, tiro fraco |
| médio | 0,05 a 0,07 s | 0,3 | 8 | golpe, pouso alto, dano |
| forte | 0,1 a 0,15 s | 0,7 | 25 | morte de chefe, explosão, defesa perfeita |

5. **Tremor pelo quadrado do trauma,** com ruído contínuo, e nunca por sorteio a cada quadro.
6. **Mola em vez de animação fixa:** responde a golpes seguidos e não depende do FPS.
7. **Prepare e termine.** 2 a 4 quadros de encolher antes do salto; mola assentando depois.
8. **Aprove sem som e depois sem imagem.** Cada canal precisa funcionar sozinho.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (Canvas 2D em pixels, three.js) | [references/web.md](references/web.md), com [scripts/impacto.mjs](scripts/impacto.mjs) | executado |
| Godot 2D, com câmera ou só com interface | [references/godot.md](references/godot.md) | executado: tremor, lascas, relógio e volta ao lugar |
| Unity, com e sem Cinemachine | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |
| Outra | porte as três classes de [scripts/impacto.mjs](scripts/impacto.mjs): são cerca de 20 linhas de conta pura | a conta, executada; a ligação com a engine, não executada aqui |

Em qualquer uma, a conta é a mesma:

```text
tremor:  trauma = mínimo(1, trauma + golpe) e perde 1,6 por segundo;  deslocamento = máximo × trauma² × onda contínua
         máximo = 3,5% da altura que a tela mostra, na unidade do jogo;  giro = 0,04 radiano × trauma² × outra onda
pausa:   o jogo anda a 5% do tempo durante o prazo;  golpes seguidos usam o maior prazo, e não a soma, até 0,2 s
mola:    v += (−320 × (y − 1) − 16 × v) × dt;  y += v × dt;  lados = 1 ÷ √y
```

### O que esperar

Um golpe de cada nível, medido com os valores padrão a 60 FPS. O tremor é uma parte da altura da tela, e por isso vale em metro e em pixel:

| Nível | Maior tremor | Em 540 px | Em 10 m | O jogo segura | O alvo achata até |
|---|---|---|---|---|---|
| leve | 0,01% da altura | 0,1 px | 0,001 m | 0 | 94% da altura |
| médio | 0,2% | 1 px | 0,02 m | 0,06 s | 85% |
| forte | 1,2% | 6 px | 0,12 m | 0,13 s | 73% |

O golpe leve sozinho não treme nada que se veja; ele só aparece quando vários se somam.

O teste confere esses números, e também que golpes seguidos não somam pausas, que o tempo volta a 1, que a mola dá o mesmo resultado a 30 e 144 FPS e que a câmera volta exatamente para a base, em posição e giro, depois de 20 golpes.

## Verifique

- Grave antes e depois e mostre a alguém sem contexto: "qual bate mais forte?".
- Jogue 10 minutos seguidos. O que era bom ainda é, ou cansou?
- Com tremor em 0% e flashes reduzidos, o acerto ainda se entende.
- `node scripts/impacto.mjs --teste` confere a tabela medida e a volta da câmera para a base.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs game-feel`, `node bancada/godot.mjs game-feel`, `node bancada/csharp.mjs game-feel` e `node bancada/cpp.mjs game-feel`.

## Armadilhas

- **Máximo de tremor sem unidade.** 0,35 é forte em um jogo de 10 metros de tela e invisível em um de 540 px. Calcule 3,5% da altura visível.
- **Tremor somado na própria posição** (`camera.position.x += t.x`). Em câmera fixa ou em nó filho, cada golpe deixa um resto: depois de 20 golpes fortes, a câmera parou a 0,30 unidade do lugar. Atribua `base + tremor` a cada quadro.
- **Escala de tempo com dois donos** (pausa do menu e pausa do golpe) deixa o jogo congelado. Um lugar só controla.
- **Escalar a forma de colisão** junto com o desenho. Escale só o visual.
- **Pausa em multiplayer** desincroniza. Congele a animação local, não a simulação.
- **Flash branco em tela cheia** repetido mais de 3 vezes por segundo é risco de convulsão.

## Skills vizinhas

`particles`, `audio-synthesis` e `camera-systems` executam cada parte. `accessibility` define as opções. `combat-system` emite o evento.
