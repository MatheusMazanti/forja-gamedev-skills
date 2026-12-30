# Physics fundamentals no Godot 2D

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: 40 disparos por velocidade, varredura a até 200.000 px/s, empurrão, explosão, sono, gatilho e quatro plataformas.

Copie de `demo/`: [fisica.gd](../demo/fisica.gd), pelas camadas, que são as mesmas e valem com `Fisica.por()`; [fisica_2d.gd](../demo/fisica_2d.gd); [projetil_2d.gd](../demo/projetil_2d.gd); e [plataforma_2d.gd](../demo/plataforma_2d.gd). Copie os blocos daqui, e não os arquivos: `fisica_2d.gd` e `plataforma_2d.gd` têm duas linhas só da bancada. O gatilho é o [gatilho.gd](../demo/gatilho.gd) com `3D` trocado por `2D` e nada mais.

São 100 px por metro. Velocidade, aceleração, força e impulso também vão ×100, e não só a distância: 600 N viram 60.000.

## Tiro por varredura (testado em `demo/teste.gd`)

A frente é o +X do nó. Testado a 500, 20.000 e 200.000 px/s contra uma parede de 2 px e uma área:

```gdscript demo/projetil_2d.gd#projetil2d
class_name Projetil2D
extends Node2D
## Tiro sem corpo. A cada passo, varre do ponto de antes até o de agora: nenhuma velocidade atravessa, e ele enxerga áreas também.

signal acertou(quem: Object, ponto: Vector2, normal: Vector2)
@export var velocidade := 2000.0 # px/s, para a frente (+X)
@export var raio := 5.0
@export var vida := 2.0 # s
@export_flags_2d_physics var mascara := 1 | 4 | 32 # Fisica.VE[Fisica.TIRO_DO_JOGADOR]
@export var ve_areas := false # hitbox em Area2D
var dono: CollisionObject2D # quem atirou não leva o próprio tiro

func _physics_process(dt: float) -> void: # as consultas só valem no passo de física
	var q := PhysicsShapeQueryParameters2D.new()
	q.shape = CircleShape2D.new()
	q.shape.radius = raio
	q.transform = global_transform
	q.collision_mask = mascara
	q.collide_with_areas = ve_areas
	if dono:
		q.exclude = [dono.get_rid()]
	var espaco := get_world_2d().direct_space_state
	var toque := espaco.get_rest_info(q) # nasceu encostado: o cano atravessou a parede. O cast_motion não enxerga isso
	if not toque:
		q.motion = global_transform.x * velocidade * dt
		for i in 2: # em 2D, o cast_motion erra até 1/256 do caminho: a segunda vez refina só esse pedaço
			var parte := espaco.cast_motion(q) # [ainda livre, já encostado]; [1, 1] é o caminho todo livre
			q.transform.origin += q.motion * parte[0]
			q.motion *= parte[1] - parte[0]
		if q.motion:
			q.transform.origin += q.motion
			q.motion = Vector2.ZERO
			q.margin = 0.5 # px: a um fio da parede, o get_rest_info não acha nada
			toque = espaco.get_rest_info(q)
	global_position = q.transform.origin
	if toque:
		acertou.emit(instance_from_id(toque.collider_id), toque.point, toque.normal)
		queue_free()
		return
	vida -= dt
	if vida <= 0.0:
		queue_free()
```

Para o corpo redondo que quica, ponha `continuous_cd` em *Cast Ray*: segurou as 40 bolas a 20.000 px/s. **Só serve para círculo.** Da caixa de 10 px que gira a 5 rad/s, contra parede de 10 px, passaram 18 de 40 a 4.000 px/s e 31 a 10.000. Dê a ela um círculo como colisor, ou varra. *Cast Shape* parece o melhor, e no 4.8 não muda nada: passaram as mesmas 32 de 40 bolas.

## Plataforma (testado em `demo/teste.gd`)

No 2D, a caixa que dormiu não acorda quando o chão anda: a plataforma sai de baixo dela, e a do elevador fica no ar. Basta esperar 2 s antes de partir, ou andar devagar. Por isso esta acorda quem está em cima a cada passo:

```gdscript demo/plataforma_2d.gd#plataforma2d
class_name Plataforma2D
extends AnimatableBody2D
## Vai e volta levando quem está em cima.
@export var ate := Vector2(400, 0) # px, a partir de onde ela está na cena
@export var ida := 2.0 # s
var _t := 0.0
@onready var _de := position
@onready var _tamanho := shape_owner_get_shape(get_shape_owners()[0], 0).get_rect().size

func _physics_process(dt: float) -> void: # nunca em _process: entre dois passos a física não vê o movimento
	_t += dt
	position = _de + ate * (0.5 - 0.5 * cos(PI * _t / ida)) # sai do tempo, e não de somas: não escorrega com as horas
	Fisica2D.acordar(get_world_2d().direct_space_state, global_position, _tamanho) # no 2D, a caixa que dormiu fica no ar quando a plataforma parte, ou quando ela é lenta
```

Outro `AnimatableBody2D` que carrega coisas (porta, esteira que anda, alçapão) precisa da mesma última linha. O `CharacterBody2D` não dorme, e vai junto sozinho.

## Acordar, explodir e empurrar (testado em `demo/teste.gd`)

```gdscript demo/fisica_2d.gd#fisica2d
class_name Fisica2D
extends RefCounted
## As funções de Fisica em 2D, com as mesmas camadas. Tudo ×100: distância, velocidade, força e impulso, porque são 100 px por metro.
## Corpo que dorme não percebe que o chão sumiu ou andou: fica no ar. Chame logo depois de tirar, abrir ou desligar o que ele tocava.
static func acordar(espaco: PhysicsDirectSpaceState2D, centro: Vector2, tamanho: Vector2) -> void:
	var q := PhysicsShapeQueryParameters2D.new()
	q.shape = RectangleShape2D.new()
	q.shape.size = tamanho + Vector2.ONE * 20.0 # quem está encostado também conta
	q.transform.origin = centro
	q.collision_mask = Fisica.OBJETO
	for r in espaco.intersect_shape(q, 256): # sem o segundo argumento, para em 32
		if r.collider is RigidBody2D:
			r.collider.sleeping = false

## Consulta na hora, e não uma Area2D nova: ela só enxerga alguém no passo seguinte. impulso no centro.
static func explodir(espaco: PhysicsDirectSpaceState2D, centro: Vector2, raio: float, impulso: float) -> Array[Node2D]:
	var q := PhysicsShapeQueryParameters2D.new()
	q.shape = CircleShape2D.new()
	q.shape.radius = raio
	q.transform.origin = centro
	q.collision_mask = Fisica.JOGADOR | Fisica.INIMIGO | Fisica.OBJETO
	var atingidos: Array[Node2D] = []
	for r in espaco.intersect_shape(q, 256):
		var c: Node2D = r.collider
		if c in atingidos: # vem uma resposta por forma
			continue
		if espaco.intersect_ray(PhysicsRayQueryParameters2D.create(centro, c.global_position, Fisica.CENARIO)): # atrás da parede
			continue
		atingidos.append(c)
		if c is RigidBody2D:
			var para := c.global_position - centro
			var forte := maxf(0.0, 1.0 - para.length() / raio)
			c.apply_central_impulse((para.normalized() + Vector2.UP * 0.5) * impulso * forte)
	return atingidos

## Chame depois do move_and_slide(), com a velocidade de antes dele. Parta de forca = 60000: 600 N ×100.
static func empurrar(pessoa: CharacterBody2D, antes: Vector2, forca: float, dt: float) -> void:
	var ja := []
	for i in pessoa.get_slide_collision_count():
		var toque := pessoa.get_slide_collision(i)
		var caixa := toque.get_collider() as RigidBody2D
		if caixa == null or caixa in ja: # a mesma caixa aparece até quatro vezes no mesmo passo
			continue
		var rumo := -toque.get_normal()
		rumo.y = 0.0 # sem isto, quem pisa na caixa a enterra no chão. Em jogo visto de cima, tire esta linha
		if rumo.length() < 0.5:
			continue
		ja.append(caixa)
		rumo = rumo.normalized()
		var falta := (antes - caixa.linear_velocity).dot(rumo) # nunca mais rápida do que quem empurra
		caixa.apply_central_impulse(rumo * clampf(falta * caixa.mass, 0.0, forca * dt))
```

Chame `empurrar()` como no 3D: guarde `velocity` antes do `move_and_slide()` e passe-a depois.

As armadilhas do [godot.md](godot.md) valem aqui, menos a do motor: o 2D tem um só, e o Jolt não o troca.
