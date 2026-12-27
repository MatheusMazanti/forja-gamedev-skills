extends SceneTree
# Joga sozinho: mede a altura do pulo e confere tolerância de borda, memória do botão e pulo curto.
const Controle := preload("res://demo/jogador.gd") # class_name só vale depois de importar o projeto
var j: Controle
var falhas: Array[String] = []

func _initialize() -> void:
	var chao := StaticBody2D.new()
	var f := CollisionShape2D.new()
	f.shape = RectangleShape2D.new()
	f.shape.size = Vector2(400, 20)
	chao.add_child(f)
	chao.position = Vector2(0, 10)
	root.add_child(chao)
	j = Controle.new()
	var c := CollisionShape2D.new()
	c.shape = RectangleShape2D.new()
	c.shape.size = Vector2(16, 24)
	j.add_child(c)
	root.add_child(j)
	await recomecar(0)
	j.apertar_pulo()
	var alto := await topo()
	conferir(absf(alto - 72.0) < 5.0, "pulo cheio subiu %.1f px, esperado 72" % alto)
	await recomecar(0)
	j.apertar_pulo()
	await passos(3)
	j.soltar_pulo()
	var baixo := await topo()
	conferir(baixo < 45.0 and baixo > 15.0, "pulo curto subiu %.1f px" % baixo)
	await recomecar(196) # beira da plataforma: anda para fora e pula 4 quadros depois
	j.direcao = 1.0
	while j.is_on_floor():
		await physics_frame
	await passos(4)
	j.apertar_pulo()
	await passos(2)
	conferir(j.velocity.y < 0.0, "não pulou dentro da tolerância de borda")
	await recomecar(196)
	j.direcao = 1.0
	while j.is_on_floor():
		await physics_frame
	await passos(12)
	j.apertar_pulo()
	await passos(2)
	conferir(j.velocity.y > 0.0, "pulou no ar depois da tolerância")
	await recomecar(0)
	j.position.y = -60
	await passos(2)
	while j.position.y < -26: # aperta um pouco antes de tocar o chão
		await physics_frame
	j.apertar_pulo()
	var pulou := false
	for i in 12:
		await physics_frame
		pulou = pulou or j.velocity.y < 0.0
	conferir(pulou, "esqueceu o botão apertado antes do pouso")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

func conferir(ok: bool, msg: String) -> void:
	if not ok:
		falhas.append(msg)

func passos(n: int) -> void:
	for i in n:
		await physics_frame

func recomecar(x: float) -> void:
	j.soltar_pulo()
	j.direcao = 0.0
	j.velocity = Vector2.ZERO
	j._botao = 0.0
	j.position = Vector2(x, -12.5)
	await passos(10)

func topo() -> float:
	var base := j.position.y
	var menor := base
	for i in 60:
		await physics_frame
		menor = minf(menor, j.position.y)
	return base - menor
