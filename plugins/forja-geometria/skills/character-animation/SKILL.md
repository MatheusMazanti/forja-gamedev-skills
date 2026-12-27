---
name: character-animation
description: Faz personagens se moverem com peso, com máquina de estados, transições, pés que não patinam, IK em rampa e animação procedural quando não há clipes. Use quando o personagem desliza, troca de pose com tranco, o pé atravessa o chão, ou quando pedirem "animação", "rig", "blend tree", "IK", "Mixamo" ou "root motion".
metadata:
  forja-origem: complementar
  forja-verificacao: script
---

# Character animation

O jogador perdoa modelo simples com movimento bom, e não o contrário. Três coisas concentram o resultado: transição sem tranco, pé preso ao chão e resposta imediata ao comando.

## Quando usar

- Qualquer personagem com corpo articulado.
- As animações existem, mas o conjunto parece robótico.

**Não é esta skill:** a física do movimento (`character-controller`); o momento do dano no golpe (`combat-system`); squash, stretch e tremor (`game-feel`).

## Peça assim

> Monte a animação de **[herói]** com os clipes **[parado, andar 1,5 m/s, correr 4 m/s, pular, cair, pousar]**. Locomoção em blend por velocidade real, com a passada ajustada para o pé não patinar. Transições de **[0,12 s]**. Ataque interrompe a corrida em até 1 quadro. IK de pés em rampa de até 30°. Mostre uma captura do pé apoiado em 3 momentos.

## Como fazer

1. **Consiga um rig padrão.** Esqueleto humanoide permite reaproveitar clipes de bibliotecas. Leia a licença de cada uma.
2. **Escreva os estados e quem interrompe quem** antes de abrir o editor.
3. **Misture a locomoção pela velocidade real do corpo**, não pela tecla apertada.
4. **Ajuste a passada:** velocidade de reprodução = velocidade real ÷ velocidade do clipe, entre 0,6 e 1,6. Fora disso, troque de clipe.
5. **Use transições curtas:** 0,08 a 0,15 s em ação; 0,2 a 0,3 s em locomoção.
6. **Priorize a resposta.** O comando age já; a animação acompanha. Antecipação longa só em ataque pesado ou inimigo.
7. **Prenda os pés com IK** depois de tudo, limitando a correção a uns 30 cm.
8. **Sem clipes?** Para robô, aranha ou criatura estilizada, passos procedurais com IK funcionam muito bem.

## Código

[scripts/ik.mjs](scripts/ik.mjs) traz as três funções testadas: `doisOssos` (IK com limite para o joelho não estalar), `passada` e `suavizar` (mistura que não depende do FPS).

```js
const p = doisOssos(quadril, peNoChao, 0.45, 0.42, 1);  // p.angulos gira coxa e canela
acao.setEffectiveTimeScale(passada(velocidade, 1.5));   // three.js: AnimationAction
mistura = suavizar(mistura, alvo, 0.08, dt);
```

- **three.js:** `AnimationMixer`, `acao.crossFadeTo(outra, 0.12)`, e `mixer.update(dt)` todo quadro.
- **Godot:** `AnimationTree` com `AnimationNodeStateMachine` e `BlendSpace1D`; eventos por trilha de método.
- **Unity:** `Animator` com Blend Tree, Animation Rigging para IK, *Animation Events* para passos.
- **Unreal:** Motion Matching ou State Machine, Control Rig e *Anim Notify*.

Os nomes acima são da documentação de cada engine; o script é o que foi executado.

## Root motion ou código?

| Use código | Use root motion |
|---|---|
| plataforma, ação rápida, multiplayer | agarrão, escalada, cinemática |
| resposta imediata | trajetória exata do ator |

## Verifique

- Veja em câmera lenta (0,2×): o pé apoiado não anda no chão.
- Alterne comandos rapidamente por 10 s. Nenhuma pose T, nenhum estado preso.
- Meça da tecla ao primeiro quadro de resposta: até 2 quadros em jogo de ação.
- A 30 e a 144 FPS, as transições duram o mesmo tempo.

## Armadilhas

- **Transição da corrida para o ataque esperando o fim do passo:** parece atraso de controle.
- **Evento de som no clipe** some quando a mistura está abaixo de um peso mínimo. Teste andando devagar.
- **`lerp(a, b, 0.1)` por quadro** muda com o FPS. Use a meia-vida.
- **Joelho invertido:** o lado do IK está trocado.

## Skills vizinhas

`character-controller` fornece a velocidade. `combat-system` usa os quadros do golpe. `asset-pipeline-3d` valida o modelo antes.
