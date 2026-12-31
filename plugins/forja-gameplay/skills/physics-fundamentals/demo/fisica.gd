# trecho: camadas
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
# fim: camadas

# trecho: acordar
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
# fim: acordar

# trecho: explodir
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
# fim: explodir

# trecho: empurrar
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
# fim: empurrar
