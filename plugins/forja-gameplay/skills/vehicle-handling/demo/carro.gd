class_name Carro
extends CharacterBody3D
## O carro de AjusteDeCarro no mundo: anda, bate em muro e em outro carro. A frente é -Z, como em toda cena do Godot.
## Forma: uma CapsuleShape3D deitada, de 0,95 m de raio e 4,1 m de comprimento. A quina de uma caixa faz o carro rodar na batida mais forte.

const Ajuste := preload("ajuste_de_carro.gd")

signal bateu(forca: float, onde: Vector3) ## forca em m/s, para som, faísca e dano

@export var ajuste: Ajuste
@export var volta := 0.2  ## quanto quica na batida
@export var raspa := 0.2  ## atrito da lataria
var gas := 0.0
var pedal := 0.0
var direcao := 0.0
var mao := false
var estado := Ajuste.Estado.new()

# trecho: carro
func _physics_process(dt: float) -> void:
	estado.frente = velocity.dot(-global_basis.z) # a batida mexe em velocity, nos eixos do mundo: o modelo lê daqui
	estado.lado = velocity.dot(global_basis.x)
	var pedais := ajuste.comandar(estado, gas, pedal, direcao, mao)
	ajuste.passo(estado, pedais[0], pedais[1], direcao, mao, dt)
	rotate_y(-estado.giro * dt)
	var queda := velocity.y + get_gravity().y * dt
	var antes := -global_basis.z * estado.frente + global_basis.x * estado.lado
	velocity = antes + Vector3.UP * queda
	move_and_slide()
	velocity = antes + Vector3.UP * velocity.y # move_and_slide() já tirou o que ia contra o muro: a conta da batida precisa da velocidade inteira
	for i in get_slide_collision_count():
		_tocar(get_slide_collision(i))

## Uma colisão só pode trazer pontos do chão e do muro juntos: vale o meio dos que são de lado. Com um do chão na conta, o carro giraria para dentro do muro.
func _tocar(toque: KinematicCollision3D) -> void:
	var onde := Vector3.ZERO
	var n := Vector3.ZERO
	var pontos := 0
	var outro: Carro = null
	for k in toque.get_collision_count():
		if absf(toque.get_normal(k).y) < 0.5:
			onde += toque.get_position(k)
			n += toque.get_normal(k)
			pontos += 1
			outro = toque.get_collider(k) as Carro
	if pontos > 0:
		_trombar(outro, onde / pontos, Vector3(n.x, 0.0, n.z).normalized())

## O toque fora do centro gira o carro, e é isso que o põe de volta paralelo ao muro. outro: null se for muro.
func _trombar(outro: Carro, onde: Vector3, n: Vector3) -> void:
	var contra := -_separam(outro, onde, n)
	if contra <= 0.0:
		return
	var j := (1.0 + volta) * contra / _cedem(outro, onde, n)
	_empurrar(outro, onde, n, j)
	var t := n.cross(Vector3.UP) # ao longo do muro
	_empurrar(outro, onde, t, clampf(-_separam(outro, onde, t) / _cedem(outro, onde, t), -raspa * j, raspa * j))
	bateu.emit(contra, onde)

func _separam(outro: Carro, onde: Vector3, u: Vector3) -> float: # com que velocidade os dois se afastam no ponto do toque
	return (velocity.dot(u) + estado.giro * _braco(onde, u)) - (outro.velocity.dot(u) + outro.estado.giro * outro._braco(onde, u) if outro else 0.0)

func _cedem(outro: Carro, onde: Vector3, u: Vector3) -> float:
	return 1.0 / ajuste.massa + _braco(onde, u) ** 2 / ajuste.inercia + (outro._cedem(null, onde, u) if outro else 0.0)

func _empurrar(outro: Carro, onde: Vector3, u: Vector3, j: float) -> void:
	velocity += u * j / ajuste.massa
	estado.giro += j * _braco(onde, u) / ajuste.inercia
	if outro:
		outro._empurrar(null, onde, u, -j)

func _braco(onde: Vector3, u: Vector3) -> float: # positivo gira para a direita
	var r := onde - global_position
	return r.x * u.z - r.z * u.x
# fim: carro

# trecho: ler
## O jogador. Chame antes do passo de física do carro, com as ações do seu projeto. Tecla enche o volante aos poucos; analógico vai direto.
func ler_jogador(dt: float) -> void:
	gas = Input.get_action_strength("gas")
	pedal = Input.get_action_strength("freio")
	mao = Input.is_action_pressed("mao")
	var eixo := Input.get_axis("esquerda", "direita")
	if eixo != 0.0 and absf(eixo) < 1.0:
		direcao = signf(eixo) * absf(eixo) ** 1.4 # fino perto do centro
	else:
		direcao = move_toward(direcao, eixo, (4.2 if eixo * direcao > 0.0 or direcao == 0.0 else 8.0) * dt)
# fim: ler
