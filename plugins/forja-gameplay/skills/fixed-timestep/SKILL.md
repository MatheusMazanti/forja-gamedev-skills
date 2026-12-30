---
name: fixed-timestep
description: Faz o jogo se comportar igual a 30, 60 ou 144 FPS, com passo de simulação fixo, interpolação no desenho e proteção contra travadas. Use quando o pulo muda de altura conforme o monitor, o jogo acelera em PC rápido, o movimento treme, ou quando pedirem "delta time", "game loop" ou "determinismo".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Fixed timestep

Multiplicar por `dt` não basta. No teste desta skill, o mesmo pulo sobe 1,47 m a 30 FPS, 1,55 m a 60 e 1,59 m a 144. Com passo fixo, sobe 1,55 m nos três. A simulação anda sempre em fatias iguais; o desenho acontece quando o monitor quiser.

## Quando usar

- Jogo com física, plataforma, tempo de reação, replay ou rede.
- Alguém com monitor de 144 Hz relata um jogo diferente.

**Não é esta skill:** o FPS está baixo (`performance-triage`); a câmera treme atrás do personagem (`camera-systems`, depois desta).

## Peça assim

> Troque o laço de **[jogo]** por passo fixo de **[60 Hz]** com acumulador e interpolação. Limite a **[5]** passos por quadro e descarte o excesso. Tempo máximo por quadro de 0,25 s. A lógica não pode ler relógio nem `requestAnimationFrame`. Prove: mesma altura de pulo a 30, 60 e 144 FPS, e mesmo estado final com a mesma entrada gravada.

## Como fazer

1. **Acumule o tempo real** e gaste em passos iguais.
2. **Limite o acúmulo.** Sem limite, um quadro lento pede mais passos, que deixam o próximo mais lento, até travar.
3. **Guarde o estado anterior** e desenhe a mistura: `anterior + (atual - anterior) * alfa`. É o que tira o tremor quando o monitor não casa com a simulação.
4. **Leia a entrada por quadro, consuma por passo.** Um toque rápido não pode se perder entre passos.
5. **Escolha a taxa:** 60 Hz serve à maioria; 120 para corrida e luta; 20 a 30 para estratégia.
6. **Câmera lenta** multiplica o tempo que entra no acumulador, nunca o `dt` do passo.

## Código

[scripts/passo_fixo.mjs](scripts/passo_fixo.mjs) traz a classe `PassoFixo`, testada:

```js
const laco = new PassoFixo((dt) => passo(estado, entrada.consumir(), dt), (alfa) => desenhar(estado, alfa), 60);
let antes = performance.now();
renderer.setAnimationLoop((agora) => { laco.quadro((agora - antes) / 1000 * escalaDoTempo); antes = agora; });
```

Nas engines (não executado aqui; confirme na sua versão):

- **Godot:** `_physics_process` já é fixo. Ative *Physics Interpolation* (`physics/common/physics_interpolation`, desligado por padrão no 4.8) e chame `reset_physics_interpolation()` ao teleportar.
- **Unity:** `FixedUpdate` (padrão de 50 Hz), com *Interpolate* no `Rigidbody`. Leia entrada em `Update`.
- **Unreal:** *Substep Physics* para física; para lógica determinística, faça o próprio acumulador.

## Verifique

- `node scripts/passo_fixo.mjs --teste` mostra as três alturas.
- Grave as entradas de uma partida e repita: o estado final é idêntico.
- Esconda a aba por 10 s e volte. O personagem não atravessa o mapa.
- Filme a 144 Hz: o movimento é uniforme.

## Armadilhas

- **Sem interpolação** a 144 Hz, o jogo treme e parece bug de câmera.
- **Interpolar teleporte** risca o personagem pela tela. Iguale o estado anterior ao atual.
- **Evento que some.** Com dois ou mais passos no quadro, o som emitido no primeiro se perde se o passo seguinte limpar a lista. Só quem desenha esvazia a fila, uma vez por quadro (`game-architecture`).
- **Temporizador com `setTimeout` ou relógio** foge do passo. Conte passos.
- **Determinismo entre máquinas** também depende de ordem de iteração, semente e contas de ponto flutuante iguais.

## Skills vizinhas

`game-architecture` separa o que entra no passo. `multiplayer-netcode` exige isto. `character-controller` depende para o pulo ser igual para todos.
