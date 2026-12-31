# trecho: efeitos2d
## Poeira, faísca e moeda em 2D. Um nó para o jogo todo: cria os emissores uma vez, e depois só os usa de novo.
extends Node2D

const VAGAS := 4 ## emissores por receita: quantos efeitos do mesmo tipo podem estar na tela juntos
## Para personagem de 32 a 48 px de altura. tam: raio em px. forca: px/s. freio e peso: px/s². abre: graus para cada lado.
const RECEITAS := {
	passo = { n = 4, figura = "bola", cores = ["efe0c4"], para = Vector2(-1, -0.45), abre = 23.0, forca = 90.0, tam = 6.0, vida = 0.4, peso = -30.0, freio = 200.0 },
	pouso = { n = 6, figura = "bola", cores = ["efe0c4", "d2b78f"], para = Vector2(1, -0.15), abre = 9.0, forca = 260.0, tam = 6.5, vida = 0.45, peso = -40.0, freio = 550.0, dois_lados = true },
	faisca = { n = 14, figura = "risco", cores = ["ffffff", "ffd23f", "ff8a1f"], para = Vector2.RIGHT, abre = 63.0, forca = 420.0, tam = 9.0, vida = 0.34, peso = 600.0, freio = 700.0 },
	moeda = { n = 8, figura = "estrela", cores = ["fff6c9", "ffd45e"], para = Vector2.RIGHT, abre = 180.0, forca = 200.0, tam = 8.0, vida = 0.45, peso = 0.0, freio = 420.0 },
}

@export var escala := 1.0
var _emissores := {}
var _vez := {}
var _andou := 0.0
var _queda := 0.0

func _ready() -> void:
	for nome in RECEITAS:
		_emissores[nome] = range(VAGAS).map(func(_i): return _criar(RECEITAS[nome]))
		_vez[nome] = 0

## para: a direção, quando a da receita não serve. quanto: de 0 a 1, a força do acontecimento.
func soltar(nome: StringName, lugar: Vector2, para := Vector2.ZERO, quanto := 1.0) -> void:
	var r: Dictionary = RECEITAS[nome]
	var direcao: Vector2 = r.para if para == Vector2.ZERO else para
	for d in [direcao, Vector2(-direcao.x, direcao.y)] if r.has("dois_lados") else [direcao]: # o cone é um só: dois jatos pedem dois emissores
		var p: CPUParticles2D = _emissores[nome][_vez[nome]]
		_vez[nome] = (_vez[nome] + 1) % VAGAS
		p.global_position = lugar # local_coords é false: o que já está no ar não vem junto
		p.direction = d
		p.initial_velocity_max = r.forca * escala * lerpf(0.4, 1.0, quanto)
		p.restart() # e não emitting = true, que não faz nada se o emissor ainda está no meio do anterior

## Poeira do corpo: chame uma vez por _physics_process, depois do move_and_slide(). pe: onde ele toca o chão.
func seguir(corpo: CharacterBody2D, pe: Vector2) -> void:
	if not corpo.is_on_floor():
		_queda = corpo.velocity.y # guardada no ar: no passo do pouso, velocity.y já é zero
		_andou = 0.0
		return
	if _queda > 150.0:
		soltar(&"pouso", pe, Vector2.ZERO, minf(1.0, _queda / 600.0))
	_queda = 0.0
	var dx := corpo.velocity.x * corpo.get_physics_process_delta_time() # e não get_position_delta(): parado em plataforma que anda, ele soltaria poeira
	_andou += absf(dx)
	if _andou >= 26.0: # px por passada. Por distância, e não por quadro: a 120 Hz sairia o dobro
		_andou -= 26.0
		soltar(&"passo", pe, Vector2(-signf(dx), -0.45))

func _criar(r: Dictionary) -> CPUParticles2D:
	var p := CPUParticles2D.new()
	p.emitting = false # nasce ligado
	p.one_shot = true
	p.explosiveness = 1.0 # todas no mesmo instante
	p.amount = r.n
	p.lifetime = r.vida
	p.lifetime_randomness = 0.4
	p.direction = r.para
	p.spread = r.abre
	p.gravity = Vector2(0, r.peso) * escala # o padrão é 980: a poeira cairia como pedra
	p.initial_velocity_min = r.forca * escala * 0.35
	p.damping_min = r.freio * escala
	p.damping_max = r.freio * escala
	p.texture = _figura(r.figura) # sem textura, cada partícula é um quadradinho
	p.scale_amount_min = r.tam * escala / 16.0 * 0.45 # a figura tem 16 px de raio
	p.scale_amount_max = r.tam * escala / 16.0
	p.scale_amount_curve = Curve.new() # abre rápido e murcha: some encolhendo, e não de uma vez
	for ponto in [Vector2(0, 0.3), Vector2(0.12, 1), Vector2(0.4, 1), Vector2(1, 0)]:
		p.scale_amount_curve.add_point(ponto)
	p.particle_flag_align_y = r.figura == "risco" # o risco aponta para onde vai
	if r.figura == "estrela":
		p.angle_max = 90.0
	p.color_initial_ramp = Gradient.new() # cada partícula sorteia uma das cores
	p.color_initial_ramp.interpolation_mode = Gradient.GRADIENT_INTERPOLATE_CONSTANT
	p.color_initial_ramp.offsets = PackedFloat32Array(range(r.cores.size()).map(func(i): return float(i) / r.cores.size()))
	p.color_initial_ramp.colors = PackedColorArray(r.cores.map(func(c): return Color(c)))
	add_child(p)
	return p

## 32 × 32 px, branca: a cor vem da partícula. O número de cada figura é positivo do lado de dentro.
static func _figura(nome: String) -> ImageTexture:
	var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)
	for y in 32:
		for x in 32:
			var q := (Vector2(x, y) + Vector2(0.5, 0.5)) / 16.0 - Vector2.ONE
			var dentro := 1.0 - q.length()
			if nome == "estrela":
				dentro = 1.0 - sqrt(absf(q.x)) - sqrt(absf(q.y))
			elif nome == "risco": # a ponta grossa vai na frente
				dentro = (0.3 * (q.y + 1.0) / 2.0 - absf(q.x)) * minf(1.0, (1.0 - q.y) * 4.0)
			img.set_pixel(x, y, Color(1, 1, 1, clampf(dentro * 8.0, 0.0, 1.0)))
	return ImageTexture.create_from_image(img)
# fim: efeitos2d
