# trecho: fisica2d
class_name Fisica2D
extends RefCounted
## As funções de Fisica em 2D, com as mesmas camadas. Tudo ×100: distância, velocidade, força e impulso, porque são 100 px por metro.
# fim: fisica2d

# Só para a bancada, que roda sem importar o projeto: no seu, o class_name já basta.
const Fisica := preload("res://demo/fisica.gd")

# trecho: fisica2d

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
# fim: fisica2d
