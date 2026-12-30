extends SceneTree
# Cinco bonecos iguais andam ao mesmo tempo, e o teste mede a pose final, em centímetros e graus:
#   0. plano, clipe na velocidade original: o pé patina (controle)
#   1. plano, só com a passada ajustada
#   2. subida de 25 graus, só com a passada: o pé flutua ou afunda (controle)
#   3. a mesma subida, com os pés presos e a velocidade mudando no meio do passo
#   4. descida de 25 graus, com os pés presos e a velocidade mudando
# Depois o boneco 1 ataca no meio da corrida: resposta em até 2 quadros e nenhum salto de pose.
# Por fim, mistura dois clipes com evento de passo e conta quantas vezes o som tocaria.

const Boneco := preload("res://demo/boneco.gd")
const PesNoChao := preload("res://demo/pes_no_chao.gd")
const Passos := preload("res://demo/passos.gd")
const RAMPA := 25.0
var falhas: Array[String] = []
var medidas: Array[Dictionary] = []
var medindo := false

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
	volta.xfade_time = 0.2
	volta.switch_mode = AnimationNodeStateMachineTransition.SWITCH_MODE_AT_END
	volta.advance_mode = AnimationNodeStateMachineTransition.ADVANCE_MODE_AUTO
	estados.add_transition("ataque", "andar", volta)
	var arvore := AnimationTree.new()
	arvore.tree_root = estados
	arvore.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS
	boneco.add_child(arvore)
	arvore.anim_player = arvore.get_path_to(animacoes)
	return arvore

const VELOCIDADE_DO_CLIPE := 1.5 # m/s em que o clipe foi animado

func ajustar_passada(arvore: AnimationTree, velocidade: float) -> void: # chame a cada passo de física
	arvore["parameters/andar/passada/scale"] = clampf(velocidade / VELOCIDADE_DO_CLIPE, 0.6, 1.6)

func atacar(arvore: AnimationTree) -> void:
	var estados: AnimationNodeStateMachinePlayback = arvore["parameters/playback"]
	estados.travel("ataque")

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

func _initialize() -> void:
	await process_frame
	bloco(Vector3(4, 1, 40), Vector3(-2, -0.5, 0), 0.0)
	bloco(Vector3(4, 1, 40), Vector3(102, -0.5 / cos(deg_to_rad(RAMPA)), 0), RAMPA)
	bloco(Vector3(4, 1, 40), Vector3(202, -0.5 / cos(deg_to_rad(RAMPA)), 0), -RAMPA)
	var bonecos: Array[Node3D] = []
	var arvores: Array[AnimationTree] = []
	for i in 5:
		var b := Boneco.new()
		b.position = Vector3([-3, -1, 101, 103, 202][i], 0.05, 0)
		root.add_child(b)
		arvores.append(montar_arvore(b, b.animacoes))
		if i >= 3:
			montar_pes(b.esqueleto, b)
		medidas.append({deslize = 0.0, folga = 0.0, tranco = 0.0, quadril = 0.0, altura = 0.0, antes = [], inicio = [null, null]})
		b.esqueleto.skeleton_updated.connect(medir_pes.bind(medidas[i], b, arvores[i])) # só aqui a pose já tem o IK
		bonecos.append(b)
	for quadro in 280:
		medindo = quadro > 40 # os primeiros quadros são a queda até o chão
		for i in 5:
			var b := bonecos[i]
			b.velocidade = 1.0 if i < 3 else 1.5 + 0.5 * sin(quadro * 0.07)
			if i > 0: # o boneco 0 fica sem ajuste, para comparar
				ajustar_passada(arvores[i], b.velocidade)
		await physics_frame
	for i in 5:
		print("boneco %d: o pé apoiado desliza até %.1f cm por passo e fica a até %.1f cm do chão; em um quadro, um osso gira até %.1f graus e o quadril desce ou sobe até %.1f cm" % [i, medidas[i].deslize * 100, medidas[i].folga * 100, medidas[i].tranco, medidas[i].quadril * 100])
	conferir(medidas[0].deslize > 0.1 and medidas[1].deslize < 0.01, "com a passada certa, o pé apoiado não patina")
	conferir(medidas[2].folga > 0.05, "sem prender os pés, a rampa mostra o defeito")
	for i in [3, 4]:
		conferir(medidas[i].folga < 0.005 and medidas[i].deslize < 0.005, "na rampa, o pé fica preso no ponto em que encostou")
		conferir(medidas[i].tranco < 20.0, "com os pés presos, o joelho não estala")
		conferir(medidas[i].quadril < 0.04, "com os pés presos, o quadril não salta")
	await conferir_ataque(bonecos[1], arvores[1])
	await conferir_passos()
	print("OK" if falhas.is_empty() else "FALHOU")
	quit(0 if falhas.is_empty() else 1)

func conferir_ataque(boneco: Node3D, arvore: AnimationTree) -> void:
	medindo = false
	var estados: AnimationNodeStateMachinePlayback = arvore["parameters/playback"]
	var antes := pose(boneco.esqueleto)
	var braco := antes[-1]
	var resposta := 0
	var salto := 0.0
	atacar(arvore)
	for quadro in range(1, 70): # a ida, de 0,12 s, o golpe de 0,5 s e a volta, de 0,2 s
		await physics_frame
		var agora := pose(boneco.esqueleto)
		salto = maxf(salto, maior_giro(antes, agora))
		if resposta == 0 and braco.angle_to(agora[-1]) > deg_to_rad(5):
			resposta = quadro
		antes = agora
	print("ataque: responde em %d quadro(s), maior giro de um osso em um quadro: %.0f graus" % [resposta, salto])
	conferir(resposta in [1, 2], "o ataque responde em até 2 quadros")
	conferir(salto < 30.0, "a transição não dá tranco")
	conferir(estados.get_current_node() == "andar", "depois do ataque, volta a andar")

func conferir_passos() -> void:
	var raiz := Node3D.new()
	var passos := Passos.new()
	passos.name = "Passos"
	raiz.add_child(passos)
	var biblioteca := AnimationLibrary.new()
	var mistura := AnimationNodeBlendSpace1D.new()
	mistura.sync = true
	for i in 2: # andar e correr, os dois com o pé esquerdo tocando no meio de um ciclo de 1 s
		var clipe := Animation.new()
		clipe.length = 1.0
		clipe.loop_mode = Animation.LOOP_LINEAR
		var trilha := clipe.add_track(Animation.TYPE_METHOD)
		clipe.track_set_path(trilha, ^"Passos")
		clipe.track_insert_key(trilha, 0.5, {method = "passo", args = ["e"]})
		clipe.track_insert_key(trilha, 0.4, {method = "add_to_group", args = ["disparou_%d" % i]}) # prova que os dois clipes dispararam
		biblioteca.add_animation(["andar", "correr"][i], clipe)
		var no := AnimationNodeAnimation.new()
		no.animation = ["andar", "correr"][i]
		mistura.add_blend_point(no, i, -1, ["andar", "correr"][i])
	var animacoes := AnimationPlayer.new()
	animacoes.add_animation_library("", biblioteca)
	raiz.add_child(animacoes)
	var arvore := AnimationTree.new()
	arvore.tree_root = mistura
	arvore.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS
	raiz.add_child(arvore)
	root.add_child(raiz)
	arvore.anim_player = arvore.get_path_to(animacoes)
	arvore["parameters/blend_position"] = 0.5
	var tocados: Array[String] = []
	passos.tocou.connect(func(pe: String) -> void: tocados.append(pe))
	for i in 180: # 3 ciclos
		await physics_frame
	print("passos: %d sons em 3 ciclos, com andar e correr misturados" % tocados.size())
	conferir(passos.is_in_group("disparou_0") and passos.is_in_group("disparou_1"), "os dois clipes misturados disparam o evento")
	conferir(tocados.size() == 3, "o passo toca uma vez por apoio na mistura de dois clipes")
	raiz.free()

func pose(esqueleto: Skeleton3D) -> Array[Quaternion]: # o braço é o último osso
	var ossos: Array[Quaternion] = []
	for i in esqueleto.get_bone_count():
		ossos.append(esqueleto.get_bone_pose_rotation(i))
	return ossos

func maior_giro(antes: Array, agora: Array) -> float: # em graus, entre dois quadros seguidos
	var giro := 0.0
	for i in agora.size():
		giro = maxf(giro, rad_to_deg(antes[i].angle_to(agora[i])))
	return giro

func medir_pes(m: Dictionary, b: CharacterBody3D, arvore: AnimationTree) -> void:
	if not medindo:
		return
	var agora := pose(b.esqueleto)
	if m.antes:
		m.tranco = maxf(m.tranco, maior_giro(m.antes, agora))
		m.quadril = maxf(m.quadril, absf(b.esqueleto.get_bone_pose_position(0).y - m.altura))
	m.antes = agora
	m.altura = b.esqueleto.get_bone_pose_position(0).y
	for lado in 2:
		# A fase vem do clipe, e não do código que prende o pé: na primeira metade do ciclo ele deve estar apoiado.
		var fase := fposmod(arvore["parameters/andar/clipe/current_position"] / Boneco.CICLO + 0.5 * lado, 1.0)
		if fase < 0.08 or fase > 0.42:
			m.inicio[lado] = null
			continue
		var esqueleto: Skeleton3D = b.esqueleto
		var pe: Vector3 = esqueleto.global_transform * esqueleto.get_bone_global_pose(esqueleto.find_bone("pe_" + "ed"[lado])).origin
		var raio := PhysicsRayQueryParameters3D.create(pe + Vector3.UP, pe + Vector3.DOWN, 0xffffffff, [b.get_rid()])
		var chao: Vector3 = b.get_world_3d().direct_space_state.intersect_ray(raio).position
		if m.inicio[lado] == null:
			m.inicio[lado] = pe
		m.deslize = maxf(m.deslize, Vector2(pe.x - m.inicio[lado].x, pe.z - m.inicio[lado].z).length())
		m.folga = maxf(m.folga, absf(pe.y - chao.y - Boneco.TORNOZELO))

func bloco(tamanho: Vector3, posicao: Vector3, graus: float) -> void:
	var corpo := StaticBody3D.new()
	var forma := CollisionShape3D.new()
	var caixa := BoxShape3D.new()
	caixa.size = tamanho
	forma.shape = caixa
	corpo.add_child(forma)
	corpo.position = posicao
	corpo.rotation_degrees.x = graus
	root.add_child(corpo)

func conferir(ok: bool, caso: String) -> void:
	if not ok:
		falhas.append(caso)
		print("FALHOU: ", caso)
