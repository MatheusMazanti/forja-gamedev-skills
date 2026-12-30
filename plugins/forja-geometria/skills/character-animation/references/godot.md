# Character animation no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: passada no plano, pés presos em rampas de 25°, pés em plataforma que se move, resposta e tranco do ataque, e um som por passo na mistura de dois clipes.

## Estados, passada e pés (testado em `demo/teste.gd`)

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

Os pés usam dois modificadores do esqueleto, nesta ordem: [demo/pes_no_chao.gd](../demo/pes_no_chao.gd) decide onde cada pé fica e baixa o quadril, e o `TwoBoneIK3D`, que já vem no Godot, dobra a perna até lá:

```gdscript demo/teste.gd#pes
func montar_pes(esqueleto: Skeleton3D, corpo: CharacterBody3D) -> void:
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

## Evento de passo (testado em `demo/teste.gd`)

Na mistura de andar com correr, os dois clipes chamam o evento, e o som sai em dobro. Este nó deixa passar um por apoio do pé (`demo/passos.gd`):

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

## Conferir no seu projeto

Grave a posição do osso do pé no sinal `skeleton_updated`, enquanto ele está apoiado. Mais de 1 cm por passo é pé patinando.

## Só no Godot

- **Ler a pose do osso fora de `skeleton_updated`** devolve o clipe sem o IK, e a medida sai errada. No teste, o pé apareceu a 2,7 cm do lugar.
- **Joelho invertido no `TwoBoneIK3D`:** o nó de polo está atrás do joelho.
- **Joelho estala a cada passo na descida:** encurte a suavização do quadril em `pes_no_chao.gd`.
- **No pulo, o quadril afunda** quando quem prende os pés não sabe que o corpo saiu do chão: continua procurando o piso lá embaixo. Em um pulo de 107 cm, o quadril do teste desceu os 30 cm do limite. `pes_no_chao.gd` olha `is_on_floor()`; por isso `corpo` precisa ser um `CharacterBody3D`. Com outro tipo de corpo, informe o contato de outro jeito.
