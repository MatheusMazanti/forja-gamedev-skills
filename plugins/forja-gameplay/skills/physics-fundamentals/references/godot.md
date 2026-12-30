# Physics fundamentals no Godot 3D

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: cada número da skill, com 28 pares de camadas, 40 disparos por velocidade em 2D e 3D, sono, consulta, plataforma, gatilho e corrente. Em 3D, com Jolt.

Copie os quatro arquivos de `demo/`: [fisica.gd](../demo/fisica.gd), [projetil.gd](../demo/projetil.gd), [gatilho.gd](../demo/gatilho.gd) e [plataforma.gd](../demo/plataforma.gd). Escritos e testados no 4.8. Em jogo 2D, leia [godot-2d.md](godot-2d.md): trocar `3D` por `2D` nestes arquivos não basta.

## Camadas (testado em `demo/teste.gd`)

```gdscript demo/fisica.gd#camadas
class_name Fisica
extends RefCounted
## Um lugar só decide quem bate em quem. Serve para corpo e área, em 2D e 3D.

enum { CENARIO = 1, JOGADOR = 2, INIMIGO = 4, TIRO_DO_JOGADOR = 8, TIRO_DO_INIMIGO = 16, OBJETO = 32, GATILHO = 64 } # o valor é o bit; no Inspector são as camadas 1 a 7
const VE := {
	CENARIO: JOGADOR | INIMIGO | TIRO_DO_JOGADOR | TIRO_DO_INIMIGO | OBJETO,
	JOGADOR: CENARIO | INIMIGO | TIRO_DO_INIMIGO | OBJETO | GATILHO,
	INIMIGO: CENARIO | JOGADOR | INIMIGO | TIRO_DO_JOGADOR | OBJETO,
	TIRO_DO_JOGADOR: CENARIO | INIMIGO | OBJETO,
	TIRO_DO_INIMIGO: CENARIO | JOGADOR | OBJETO,
	OBJETO: CENARIO | JOGADOR | INIMIGO | TIRO_DO_JOGADOR | TIRO_DO_INIMIGO | OBJETO,
	GATILHO: JOGADOR,
}

static func por(corpo: Node, camada: int) -> void:
	corpo.collision_layer = camada # o que eu sou
	corpo.collision_mask = VE[camada] # em quem eu bato
```

Dê nome às sete em *Project Settings → Layer Names*, ou no `project.godot`: `3d_physics/layer_1="Cenário"`, dentro de `[layer_names]`.

**A máscara do Godot vale para um lado só.** Dois corpos que se enxergam batem. Se só `a` enxerga `b`, `a` para e `b` não sente nada, como se fosse parede. Se só `b` enxerga `a`, `b` é empurrado e `a` nem freia. Dá para usar isso de propósito, em destroço que não atrapalha o jogador, mas quase sempre é esquecimento.

## Tiro por varredura (testado em `demo/teste.gd`)

Um `Node3D` sem corpo. Testado a 5, 200 e 2.000 m/s contra uma parede de 2 cm e uma área:

```gdscript demo/projetil.gd#projetil
class_name Projetil
extends Node3D
## Tiro sem corpo. A cada passo, varre do ponto de antes até o de agora: nenhuma velocidade atravessa, e ele enxerga áreas também.

signal acertou(quem: Object, ponto: Vector3, normal: Vector3)
@export var velocidade := 200.0 # m/s, para a frente (-Z)
@export var raio := 0.05
@export var vida := 2.0 # s
@export_flags_3d_physics var mascara := 1 | 4 | 32 # Fisica.VE[Fisica.TIRO_DO_JOGADOR]
@export var ve_areas := false # hitbox em Area3D
var dono: CollisionObject3D # quem atirou não leva o próprio tiro

func _physics_process(dt: float) -> void: # as consultas só valem no passo de física
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = SphereShape3D.new()
	q.shape.radius = raio
	q.transform = global_transform
	q.collision_mask = mascara
	q.collide_with_areas = ve_areas
	if dono:
		q.exclude = [dono.get_rid()]
	var espaco := get_world_3d().direct_space_state
	var toque := espaco.get_rest_info(q) # nasceu encostado: o cano atravessou a parede. O cast_motion não enxerga isso
	if not toque:
		q.motion = -global_basis.z * velocidade * dt
		var parte := espaco.cast_motion(q)[1] # até onde ir para encostar: 1 é o caminho livre
		q.transform.origin += q.motion * parte
		q.motion = Vector3.ZERO
		if parte < 1.0:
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

Para o corpo que precisa quicar, `continuous_cd` no `RigidBody3D` segurou as 40 bolas a 200 m/s.

## Gatilho que dispara uma vez (testado em `demo/teste.gd`)

```gdscript demo/gatilho.gd#gatilho
class_name Gatilho
extends Area3D
## Avisa uma vez por entrada de verdade, e a saída só de quem entrou. Quem treme na borda, ou some por um instante, não entra de novo.

signal entrou(corpo: Node3D)
signal saiu(corpo: Node3D)
@export var uma_vez := false # moeda, porta, conversa
@export var folga := 0.2 # s do lado de fora até a saída valer
var _dentro := {} # corpo -> segundos que faltam para sair; INF para quem está dentro
var _usado := false

func _ready() -> void:
	body_entered.connect(_ao_entrar)
	body_exited.connect(_ao_sair)

func _ao_entrar(corpo: Node3D) -> void:
	var novo := not _dentro.has(corpo)
	if novo and _usado: # dois corpos no mesmo passo: o segundo chega antes de qualquer queue_free() valer. Não entrou, e por isso não sai
		return
	_dentro[corpo] = INF
	if novo:
		_usado = uma_vez
		entrou.emit(corpo)

func _ao_sair(corpo: Node3D) -> void:
	if _dentro.has(corpo):
		_dentro[corpo] = folga

func _physics_process(dt: float) -> void:
	for corpo in _dentro.keys():
		_dentro[corpo] -= dt
		if _dentro[corpo] <= 0.0:
			_dentro.erase(corpo)
			if is_instance_valid(corpo): # quem foi apagado lá dentro também sai
				saiu.emit(corpo)
```

`body_entered` já vem uma vez por corpo; quem vem uma vez por forma é `body_shape_entered`. Desligar e ligar `monitoring`, ou desativar e reativar o corpo lá dentro, conta como entrada nova.

## Plataforma (testado em `demo/teste.gd`)

```gdscript demo/plataforma.gd#plataforma
class_name Plataforma
extends AnimatableBody3D
## Vai e volta levando quem está em cima. Um StaticBody3D movido por position anda, e a pessoa fica no lugar.

@export var ate := Vector3(4, 0, 0) # m, a partir de onde ela está na cena
@export var ida := 2.0 # s
var _t := 0.0
@onready var _de := position

func _physics_process(dt: float) -> void: # nunca em _process: entre dois passos a física não vê o movimento
	_t += dt
	position = _de + ate * (0.5 - 0.5 * cos(PI * _t / ida)) # sai do tempo, e não de somas: não escorrega com as horas
```

O `CharacterBody3D` pega a velocidade dela sozinho no `move_and_slide()`, e a caixa vai pelo atrito, mesmo se dormia: o Jolt a acorda. O motor 3D antigo, não. Com um `StaticBody3D` movido por `position`, a plataforma andou 4 m e a pessoa, zero. Esteira que não sai do lugar é `StaticBody3D` com `constant_linear_velocity`.

## Personagem que empurra (testado em `demo/teste.gd`)

```gdscript demo/fisica.gd#empurrar
## O CharacterBody3D não empurra nada sozinho: para ele, a caixa é parede. Chame depois do move_and_slide(), com a velocidade de antes dele. forca em N.
static func empurrar(pessoa: CharacterBody3D, antes: Vector3, forca: float, dt: float) -> void:
	var ja := []
	for i in pessoa.get_slide_collision_count():
		var toque := pessoa.get_slide_collision(i)
		var caixa := toque.get_collider() as RigidBody3D
		if caixa == null or caixa in ja: # a mesma caixa aparece até quatro vezes no mesmo passo
			continue
		var rumo := -toque.get_normal()
		rumo.y = 0.0 # sem isto, quem pisa na caixa a enterra no chão
		if rumo.length() < 0.5:
			continue
		ja.append(caixa)
		rumo = rumo.normalized()
		var falta := (antes - caixa.linear_velocity).dot(rumo) # nunca mais rápida do que quem empurra
		caixa.apply_central_impulse(rumo * clampf(falta * caixa.mass, 0.0, forca * dt))
```

```gdscript demo/teste.gd#andar
func _physics_process(delta: float) -> void:
	velocity = Vector3(3.0, velocity.y - 9.8 * delta, 0.0) # aqui entra o seu character-controller
	var antes := velocity # o move_and_slide() zera a parte que bateu
	move_and_slide()
	Fisica.empurrar(self, antes, forca, delta)
```

## Explosão e consulta (testado em `demo/teste.gd`)

```gdscript demo/fisica.gd#explodir
## Consulta na hora, e não uma Area3D nova: ela só enxerga alguém no passo seguinte. impulso em N·s, no centro.
static func explodir(espaco: PhysicsDirectSpaceState3D, centro: Vector3, raio: float, impulso: float) -> Array[Node3D]:
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = SphereShape3D.new()
	q.shape.radius = raio
	q.transform.origin = centro
	q.collision_mask = JOGADOR | INIMIGO | OBJETO
	var atingidos: Array[Node3D] = []
	for r in espaco.intersect_shape(q, 256):
		var c: Node3D = r.collider
		if c in atingidos: # vem uma resposta por forma: o corpo de três formas levaria três explosões
			continue
		if espaco.intersect_ray(PhysicsRayQueryParameters3D.create(centro, c.global_position, CENARIO)): # atrás da parede
			continue
		atingidos.append(c)
		if c is RigidBody3D:
			var para := c.global_position - centro
			var forte := maxf(0.0, 1.0 - para.length() / raio)
			c.apply_central_impulse((para.normalized() + Vector3.UP * 0.5) * impulso * forte)
	return atingidos
```

Chame em `_physics_process`: fora dele, o espaço pode estar travado. Um corpo movido por `position` no mesmo quadro só aparece no lugar novo depois do passo, ou de `corpo.force_update_transform()`. Raio que nasce dentro de uma forma não a acerta, a não ser com `hit_from_inside`.

## Acordar (testado em `demo/teste.gd`)

```gdscript demo/fisica.gd#acordar
## Corpo que dorme não percebe que o chão sumiu, nem que a gravidade virou: fica no ar. Chame logo depois de tirar, abrir ou desligar o que ele tocava.
static func acordar(espaco: PhysicsDirectSpaceState3D, centro: Vector3, tamanho: Vector3) -> void:
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = BoxShape3D.new()
	q.shape.size = tamanho + Vector3.ONE * 0.2 # quem está encostado também conta
	q.transform.origin = centro
	q.collision_mask = OBJETO
	for r in espaco.intersect_shape(q, 256): # sem o segundo argumento, para em 32
		if r.collider is RigidBody3D:
			r.collider.sleeping = false
```

## Só no Godot

- **O motor 3D pode não ser o que você pensa.** Em `project.godot` escrito à mão, o padrão é o antigo. Com ele, passaram 16 de 40 bolas a 5 m/s, contra zero no Jolt (medido em 30/12/2026, trocando só o motor). Ligue o Jolt (`jolt-physics`).
- **Escala em corpo ou forma não é suportada** ([Troubleshooting physics issues](https://github.com/godotengine/godot-docs/blob/master/tutorials/physics/troubleshooting_physics_issues.rst), aberta em 30/12/2026). Mude `shape.size`. O recurso é dividido entre as cópias: use *Make Unique*, ou `shape.duplicate()`.
- **`apply_central_force` em `_process`** soma uma vez por quadro da tela: a 144 Hz, 2,4 vezes a força.
- **`intersect_shape` para em 32 respostas.** Passe o segundo argumento.
- **Emendas no `TileMapLayer`** já vêm juntas desde o 4.5, em blocos de 16 × 16 (*Physics Quadrant Size*), pela mesma página. No `GridMap` e em blocos soltos, é com você.
- **`Engine.time_scale` alto** não muda o passo só se você subir *Physics Ticks per Second* na mesma conta. Sozinho, ele alonga o passo, e tudo começa a atravessar.
