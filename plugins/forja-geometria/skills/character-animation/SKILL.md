---
name: character-animation
description: Faz personagens se moverem com peso, com máquina de estados, transições, pés que não patinam, IK em rampa e animação procedural quando não há clipes. Use quando o personagem desliza, troca de pose com tranco, o pé atravessa o chão, ou quando pedirem "animação", "rig", "blend tree", "IK", "Mixamo" ou "root motion".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, unity
---

# Character animation

O jogador perdoa modelo simples com movimento bom, e não o contrário. Três coisas concentram o resultado: transição sem tranco, pé preso ao chão e resposta imediata ao comando.

## Quando usar

- Qualquer personagem com corpo articulado.
- As animações existem, mas o conjunto parece robótico.

**Não é esta skill:** a física do movimento (`character-controller`); o momento do dano no golpe (`combat-system`); squash, stretch e tremor (`game-feel`); personagem 2D quadro a quadro (`sprite-animation-2d`).

## Peça assim

> Monte a animação de **[herói]** com os clipes **[parado, andar 1,5 m/s, correr 4 m/s, pular, cair, pousar]**. Locomoção em blend por velocidade real, com a passada ajustada para o pé não patinar. Transições de **[0,12 s]**. Ataque interrompe a corrida e aparece em até 2 quadros. IK de pés em rampa de até 30°. Mostre uma captura do pé apoiado em 3 momentos.

## Como fazer

1. **Consiga um rig padrão.** Esqueleto humanoide permite reaproveitar clipes de bibliotecas. Leia a licença de cada uma.
2. **Escreva os estados e quem interrompe quem** antes de abrir o editor.
3. **Misture a locomoção pela velocidade real do corpo**, não pela tecla apertada. Nos clipes misturados, o mesmo pé encosta no mesmo ponto do ciclo, senão ele patina com qualquer passada.
4. **Ajuste a passada:** velocidade de reprodução = velocidade real ÷ velocidade do clipe, entre 0,6 e 1,6. Fora disso, troque de clipe.
5. **Use transições curtas:** 0,08 a 0,15 s em ação; 0,2 a 0,3 s em locomoção.
6. **Priorize a resposta.** O comando age já; a animação acompanha. Antecipação longa só em ataque pesado ou inimigo.
7. **Prenda os pés com IK** depois de tudo, no ponto em que cada um encostou, e baixe o quadril para a perna alcançar. Limite a correção a uns 30 cm.
8. **Sem clipes?** Para robô, aranha ou criatura estilizada, passos procedurais com IK funcionam muito bem.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Navegador (three.js) | [references/web.md](references/web.md) | as contas, executadas; a cena, não executada aqui |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal | sem arquivo: comece por Motion Matching ou State Machine, Control Rig e *Anim Notify* | não executado aqui; confirme na sua versão |

As contas são as mesmas em qualquer uma. Estão prontas em [scripts/ik.mjs](scripts/ik.mjs), com teste:

```text
passada  = velocidade do corpo ÷ velocidade do clipe, entre 0,6 e 1,6
suavizar = alvo + (atual − alvo) × 2^(−dt ÷ meia-vida)
joelho:  cos do ângulo da coxa com a reta quadril-pé = (coxa² + d² − canela²) ÷ (2 × coxa × d), com d até 99,95% de coxa + canela
```

A velocidade é a do **seu** clipe: em um clipe que não sai do lugar, quantos metros o pé apoiado recua dividido pelo tempo de apoio.

## O que esperar

Medido no Godot, com um boneco de teste (coxa de 45 cm, canela de 42 cm, clipe feito a 1,5 m/s):

| Situação | Pé apoiado desliza | Pé longe do chão |
|---|---|---|
| Plano a 1 m/s, clipe na velocidade original | 13,3 cm por passo | 0,1 cm |
| Plano a 1 m/s, com a passada certa | 0,0 cm | 0,1 cm |
| Subida de 25°, só com a passada | 7,4 cm | 12,0 cm |
| Subida e descida de 25°, com os pés presos | 0,0 cm | 0,0 cm |

Prender o pé não pode criar outro defeito. Nas mesmas rampas, a 60 passos de física por segundo, nenhum osso gira mais de 11° em um quadro e o quadril se move até 2,2 cm. Com o quadril descendo atrasado (meia-vida de 50 ms no lugar de 15), a perna estica até o fim na descida e o joelho gira 29° em um quadro. Sem suavizar nada, quem salta é o corpo.

O ataque aparece na pose em até 2 quadros. Da ida à volta, nenhum osso gira mais de 19° em um quadro, e isso é do próprio golpe. Com transição zero na ida, são 96°; com zero na volta, 34°. Isso é o tranco.

## Root motion ou código?

| Use código | Use root motion |
|---|---|
| plataforma, ação rápida, multiplayer | agarrão, escalada, cinemática |
| resposta imediata | trajetória exata do ator |

## Verifique

- No seu personagem, grave a posição do osso do pé enquanto ele está apoiado, já com o IK do quadro: mais de 1 cm por passo é pé patinando. O arquivo da sua engine diz onde ler.
- Veja em câmera lenta (0,2×): o pé apoiado não anda no chão.
- Alterne comandos rapidamente por 10 s. Nenhuma pose T, nenhum estado preso.
- Meça da tecla ao primeiro quadro de resposta: até 2 quadros em jogo de ação.
- A 30 e a 144 FPS, as transições duram o mesmo tempo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs character-animation` mede a passada, os pés presos em rampa sem estalo no joelho, a transição de ida e volta, a resposta do ataque e um som por passo na mistura.

## Armadilhas

- **Transição da corrida para o ataque esperando o fim do passo:** parece atraso de controle.
- **Passo com som em dobro:** clipes misturados disparam o evento juntos. No Godot 4.8, uma mistura de 5% já tocou os dois. Na Unreal, o *Min Trigger Weight* padrão do *Anim Notify* é [0,00001](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifies-in-unreal-engine) (documentação da 5.9, aberta em 29/12/2026; não executado aqui, confirme na sua versão), quase o mesmo que não filtrar. Filtre por tempo (0,15 s por pé) ou por peso. Com peso mínimo acima de 0,5, o passo some no meio da mistura.
- **`lerp(a, b, 0.1)` por quadro** muda com o FPS. Use a meia-vida.
- **Joelho invertido:** o lado do IK está trocado, ou o ponto que guia o joelho está atrás dele.
- **Pé de baixo não chega ao chão na rampa:** faltou baixar o quadril. Sem isso, o pé do teste ficou a até 3,3 cm do piso.
- **Joelho estala a cada passo na descida:** o quadril desce, mas chega tarde. Encurte a suavização dele para uns 15 ms de meia-vida.
- **Medir o pé antes do IK** mostra a pose do clipe, e não a que aparece na tela.

## Skills vizinhas

`character-controller` fornece a velocidade. `combat-system` usa os quadros do golpe. `asset-pipeline-3d` valida o modelo antes.
