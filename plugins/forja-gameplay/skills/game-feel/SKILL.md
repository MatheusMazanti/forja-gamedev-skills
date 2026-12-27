---
name: game-feel
description: Dá peso às ações com pausa no golpe, tremor de câmera controlado, mola de escala, som e partículas no mesmo quadro, na dose certa. Use quando bater, atirar, pular ou coletar parece fraco, "sem peso", "sem graça", ou quando pedirem "juice", "game feel", "hit stop", "screen shake" ou "impacto".
metadata:
  forja-origem: complementar
  forja-verificacao: script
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

## Script

[scripts/impacto.mjs](scripts/impacto.mjs) traz `Tremor`, `Pausa` e `Mola`, testadas:

```js
function impacto(nivel, alvo) {
  tremor.bater([0.1, 0.3, 0.7][nivel]); pausa.bater([0, 0.06, 0.12][nivel]);
  alvo.mola.chute([-2, -5, -9][nivel]);
}
// todo quadro, com o tempo real
const escala = pausa.escala(dtReal), t = tremor.passo(dtReal), m = alvo.mola.passo(dtReal);
simular(dtReal * escala);
camera.position.x += t.x; camera.rotation.z = t.giro;  // some sobre a posição do seguimento
alvo.scale.set(m.xz, m.y, m.xz);                       // conserva o volume
```

O teste confere que golpes seguidos não somam pausas, que o tempo volta a 1 e que a mola dá o mesmo resultado a 30 e 144 FPS.

## Verifique

- Grave antes e depois e mostre a alguém sem contexto: "qual bate mais forte?".
- Jogue 10 minutos seguidos. O que era bom ainda é, ou cansou?
- Com tremor em 0% e flashes reduzidos, o acerto ainda se entende.
- `node scripts/impacto.mjs --teste` passa.

## Armadilhas

- **Escala de tempo com dois donos** (pausa do menu e pausa do golpe) deixa o jogo congelado. Um lugar só controla.
- **Escalar a forma de colisão** junto com o desenho. Escale só o visual.
- **Pausa em multiplayer** desincroniza. Congele a animação local, não a simulação.
- **Flash branco em tela cheia** repetido mais de 3 vezes por segundo é risco de convulsão.

## Skills vizinhas

`particles`, `audio-synthesis` e `camera-systems` executam cada parte. `accessibility` define as opções. `combat-system` emite o evento.
