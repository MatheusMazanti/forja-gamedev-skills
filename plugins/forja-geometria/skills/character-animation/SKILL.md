---
name: character-animation
description: Faz personagens se moverem com peso, com máquina de estados, transições, pés que não patinam, IK em rampa e animação procedural quando não há clipes. Use quando o personagem desliza, troca de pose com tranco, o pé atravessa o chão, ou quando pedirem "animação", "rig", "blend tree", "IK", "Mixamo" ou "root motion".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot
---

# Character animation

O jogador perdoa modelo simples com movimento bom, e não o contrário. Três coisas concentram o resultado: transição sem tranco, pé preso ao chão e resposta imediata ao comando.

## Quando usar

- Qualquer personagem com corpo articulado.
- As animações existem, mas o conjunto parece robótico.

**Não é esta skill:** a física do movimento (`character-controller`); o momento do dano no golpe (`combat-system`); squash, stretch e tremor (`game-feel`).

## Peça assim

> Monte a animação de **[herói]** com os clipes **[parado, andar 1,5 m/s, correr 4 m/s, pular, cair, pousar]**. Locomoção em blend por velocidade real, com a passada ajustada para o pé não patinar. Transições de **[0,12 s]**. Ataque interrompe a corrida e aparece em até 2 quadros. IK de pés em rampa de até 30°. Mostre uma captura do pé apoiado em 3 momentos.

## Como fazer

1. **Consiga um rig padrão.** Esqueleto humanoide permite reaproveitar clipes de bibliotecas. Leia a licença de cada uma.
2. **Escreva os estados e quem interrompe quem** antes de abrir o editor.
3. **Misture a locomoção pela velocidade real do corpo**, não pela tecla apertada.
4. **Ajuste a passada:** velocidade de reprodução = velocidade real ÷ velocidade do clipe, entre 0,6 e 1,6. Fora disso, troque de clipe.
5. **Use transições curtas:** 0,08 a 0,15 s em ação; 0,2 a 0,3 s em locomoção.
6. **Priorize a resposta.** O comando age já; a animação acompanha. Antecipação longa só em ataque pesado ou inimigo.
7. **Prenda os pés com IK** depois de tudo, no ponto em que cada um encostou, e baixe o quadril para a perna alcançar. Limite a correção a uns 30 cm.
8. **Sem clipes?** Para robô, aranha ou criatura estilizada, passos procedurais com IK funcionam muito bem.

## Código

### Contas prontas, para qualquer engine (testadas em `scripts/ik.mjs`)

[scripts/ik.mjs](scripts/ik.mjs) traz três funções: `doisOssos` (IK em um plano, com pontos `[x, y]`, que para um pouco antes da perna reta), `passada` e `suavizar` (mistura que não depende do FPS). Para chamá-las no jogo:

```js scripts/ik.mjs#uso
function atualizar(boneco, dt) { // uma vez por quadro
  const p = doisOssos(boneco.quadril, boneco.peNoChao, 0.45, 0.42, 1); // comprimento da coxa e da canela, em metros
  boneco.coxa.rotation.z = p.angulos[0];                  // 0 aponta para +x, o lado para onde o osso foi desenhado
  boneco.canela.rotation.z = p.angulos[1] - p.angulos[0]; // a canela é filha da coxa: gira só a diferença
  boneco.acao.setEffectiveTimeScale(passada(boneco.velocidade, 1.5)); // AnimationAction do three.js, clipe feito a 1,5 m/s
  boneco.mistura = suavizar(boneco.mistura, boneco.alvo, 0.08, dt);   // em 0,08 s, metade do caminho
}
```

### Godot 4.8 (testado em `demo/teste.gd`)

Estados, passada e transição, com um `AnimationTree` montado por código. O clipe `andar` precisa estar em *loop*:

```gdscript demo/teste.gd#arvore
func montar_arvore(boneco: Node, animacoes: AnimationPlayer) -> AnimationTree:
	var andar := AnimationNodeBlendTree.new()
	var clipe := AnimationNodeAnimation.new()
	clipe.animation = "andar"
	andar.add_node("clipe", clipe)
	andar.add_node("passada", AnimationNodeTimeScale.new())
	andar.connect_node("passada", 0, "clipe")
	andar.connect_node("output", 0, "passada")
	var ataque := AnimationNodeAnimation.new()
	ataque.animation = "ataque"
	var estados := AnimationNodeStateMachine.new()
	estados.add_node("andar", andar)
	estados.add_node("ataque", ataque)
	var inicio := AnimationNodeStateMachineTransition.new()
	inicio.advance_mode = AnimationNodeStateMachineTransition.ADVANCE_MODE_AUTO
	estados.add_transition("Start", "andar", inicio)
	var golpe := AnimationNodeStateMachineTransition.new()
	golpe.xfade_time = 0.12 # corta a corrida na hora, sem esperar o passo terminar
	estados.add_transition("andar", "ataque", golpe)
	var volta := AnimationNodeStateMachineTransition.new()
	volta.xfade_time = 0.2 # os últimos 0,2 s do golpe já saem misturados com a corrida
	volta.switch_mode = AnimationNodeStateMachineTransition.SWITCH_MODE_AT_END # sem isto, a volta corta o golpe
	volta.advance_mode = AnimationNodeStateMachineTransition.ADVANCE_MODE_AUTO
	estados.add_transition("ataque", "andar", volta)
	var arvore := AnimationTree.new()
	arvore.tree_root = estados
	arvore.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS # o corpo anda nesse passo
	boneco.add_child(arvore)
	arvore.anim_player = arvore.get_path_to(animacoes)
	return arvore
```

Ajuste a passada a cada passo de física. `VELOCIDADE_DO_CLIPE` é a do **seu** clipe: em um clipe que não sai do lugar, quantos metros o pé apoiado recua dividido pelo tempo de apoio. O ataque corta a corrida na hora:

```gdscript demo/teste.gd#comando
const VELOCIDADE_DO_CLIPE := 1.5 # m/s em que o clipe foi animado

func ajustar_passada(arvore: AnimationTree, velocidade: float) -> void: # chame a cada passo de física
	arvore["parameters/andar/passada/scale"] = clampf(velocidade / VELOCIDADE_DO_CLIPE, 0.6, 1.6)

func atacar(arvore: AnimationTree) -> void:
	var estados: AnimationNodeStateMachinePlayback = arvore["parameters/playback"]
	estados.travel("ataque")
```

Os pés usam dois modificadores do esqueleto, nesta ordem: [demo/pes_no_chao.gd](demo/pes_no_chao.gd) decide onde cada pé fica e baixa o quadril, e o `TwoBoneIK3D`, que já vem no Godot, dobra a perna até lá:

```gdscript demo/teste.gd#pes
func montar_pes(esqueleto: Skeleton3D, corpo: CollisionObject3D) -> void:
	var prender := PesNoChao.new()
	prender.corpo = corpo
	var ik := TwoBoneIK3D.new()
	esqueleto.add_child(prender) # a ordem dos filhos é a ordem de execução
	esqueleto.add_child(ik)
	ik.setting_count = 2
	for i in 2:
		var lado := "ed"[i]
		var alvo := Node3D.new()
		var polo := Node3D.new() # o joelho dobra na direção deste ponto
		esqueleto.add_child(alvo)
		esqueleto.add_child(polo)
		polo.position = Vector3(-0.1 if i == 0 else 0.1, 0.5, -2.0)
		prender.alvos.append(alvo)
		ik.set_root_bone_name(i, "coxa_" + lado)
		ik.set_middle_bone_name(i, "canela_" + lado)
		ik.set_end_bone_name(i, "pe_" + lado)
		ik.set_target_node(i, ik.get_path_to(alvo))
		ik.set_pole_node(i, ik.get_path_to(polo))
```

`PesNoChao` é `preload("res://pes_no_chao.gd")`: copie o arquivo inteiro. Troque os nomes dos ossos pelos do seu rig e ajuste `TORNOZELO`, a altura do osso do pé quando a sola encosta no chão. O corpo anda no passo de física, então ponha também a árvore e o `modifier_callback_mode_process` do esqueleto nesse passo. Com a árvore no quadro comum, o pé do teste voltou a patinar 1,6 cm por passo.

Medido com um boneco de teste (coxa de 45 cm, canela de 42 cm, clipe feito a 1,5 m/s):

| Situação | Pé apoiado desliza | Pé longe do chão |
|---|---|---|
| Plano a 1 m/s, clipe na velocidade original | 13,3 cm por passo | 0,1 cm |
| Plano a 1 m/s, com a passada certa | 0,0 cm | 0,1 cm |
| Subida de 25°, só com a passada | 7,4 cm | 12,0 cm |
| Subida e descida de 25°, com os pés presos | 0,0 cm | 0,0 cm |

Prender o pé não pode criar outro defeito. Nas mesmas rampas, a 60 passos de física por segundo, nenhum osso gira mais de 11° em um quadro e o quadril se move até 2,2 cm. Com o quadril descendo atrasado (meia-vida de 50 ms no lugar de 15), a perna estica até o fim na descida e o joelho gira 29° em um quadro. Sem suavizar nada, quem salta é o corpo.

O ataque aparece na pose em até 2 quadros. Da ida à volta, nenhum osso gira mais de 19° em um quadro, e isso é do próprio golpe. Com transição zero na ida, são 96°; com zero na volta, 34°. Isso é o tranco.

Evento de passo. Na mistura de andar com correr, os dois clipes chamam o evento, e o som sai em dobro. Este nó deixa passar um por apoio do pé (`demo/passos.gd`):

```gdscript demo/passos.gd#passos
extends Node
# Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
signal tocou(pe: String)
const INTERVALO := 0.15 # segundos: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
var ultimo := {}
var agora := 0.0

func _physics_process(delta: float) -> void:
	agora += delta # tempo do jogo, e não do relógio: em câmera lenta, o intervalo acompanha

func passo(pe: String) -> void: # chamado pela trilha de método dos clipes
	if agora - ultimo.get(pe, -INF) < INTERVALO:
		return
	ultimo[pe] = agora
	tocou.emit(pe)
```

### Nas outras engines (não executado aqui; confirme na sua versão)

- **three.js:** `AnimationMixer`, `acao.crossFadeTo(outra, 0.12)`, e `mixer.update(dt)` todo quadro.
- **Unity:** `Animator` com Blend Tree, Animation Rigging para IK, *Animation Events* para passos. `AnimationEvent.animatorClipInfo.weight` dá o peso do clipe que disparou.
- **Unreal:** Motion Matching ou State Machine, Control Rig e *Anim Notify*.

## Root motion ou código?

| Use código | Use root motion |
|---|---|
| plataforma, ação rápida, multiplayer | agarrão, escalada, cinemática |
| resposta imediata | trajetória exata do ator |

## Verifique

- No seu personagem, grave a posição do osso do pé enquanto ele está apoiado, no sinal `skeleton_updated`: mais de 1 cm por passo é pé patinando.
- Veja em câmera lenta (0,2×): o pé apoiado não anda no chão.
- Alterne comandos rapidamente por 10 s. Nenhuma pose T, nenhum estado preso.
- Meça da tecla ao primeiro quadro de resposta: até 2 quadros em jogo de ação.
- A 30 e a 144 FPS, as transições duram o mesmo tempo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs character-animation` mede a passada, os pés presos em rampa sem estalo no joelho, a transição de ida e volta, a resposta do ataque e um som por passo na mistura.

## Armadilhas

- **Transição da corrida para o ataque esperando o fim do passo:** parece atraso de controle.
- **Passo com som em dobro:** clipes misturados disparam o evento juntos. No Godot 4.8, uma mistura de 5% já tocou os dois. Na Unreal, o *Min Trigger Weight* padrão do *Anim Notify* é [0,00001](https://dev.epicgames.com/documentation/en-us/unreal-engine/animation-notifies-in-unreal-engine) (documentação da 5.9, aberta em 29/12/2026; não executado aqui, confirme na sua versão), quase o mesmo que não filtrar. Filtre por tempo, como em `passos.gd`, ou por peso. Com peso mínimo acima de 0,5, o passo some no meio da mistura.
- **`lerp(a, b, 0.1)` por quadro** muda com o FPS. Use a meia-vida.
- **Joelho invertido:** o lado do IK está trocado. No `TwoBoneIK3D`, o nó de polo está atrás do joelho.
- **Pé de baixo não chega ao chão na rampa:** faltou baixar o quadril. Sem isso, o pé do teste ficou a até 3,3 cm do piso.
- **Joelho estala a cada passo na descida:** o quadril desce, mas chega tarde. Encurte a suavização dele, como em `pes_no_chao.gd`.
- **Ler a pose do osso fora de `skeleton_updated`** devolve o clipe sem o IK, e a medida sai errada. No teste, o pé apareceu a 2,7 cm do lugar.

## Skills vizinhas

`character-controller` fornece a velocidade. `combat-system` usa os quadros do golpe. `asset-pipeline-3d` valida o modelo antes.
