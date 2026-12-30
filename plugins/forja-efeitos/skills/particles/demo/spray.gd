extends RefCounted
## Spray de neve ou poeira de uma roda.

# trecho: caixa
const CAIXA := AABB(Vector3(-4, -1, -1), Vector3(8, 4, 8)) # cobre o jato inteiro com o carro parado, em metros
# fim: caixa

static func criar(derrapagem: float) -> GPUParticles3D:
	# trecho: spray
	# 1. Quantas partículas nascem
	var p := GPUParticles3D.new()
	p.amount = 1600
	p.lifetime = 0.9
	p.amount_ratio = clampf(derrapagem, 0.0, 1.0)  # varia a emissão sem reiniciar o sistema
	p.visibility_aabb = CAIXA                      # quando a caixa sai da tela, tudo some

	# 2. Como cada uma se move, cresce e some
	var m := ParticleProcessMaterial.new()
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX # a caixa onde elas nascem, que acompanhar() estica
	m.emission_box_extents = Vector3(0.1, 0, 0.1)
	m.direction = Vector3(0, 0.6, 1)
	m.spread = 35.0
	m.initial_velocity_min = 2.0
	m.initial_velocity_max = 6.0
	m.gravity = Vector3(0, -7, 0)
	m.scale_min = 0.2
	var cresce := Curve.new()
	cresce.add_point(Vector2(0, 0.3))
	cresce.add_point(Vector2(1, 1))
	m.scale_curve = CurveTexture.new()
	m.scale_curve.curve = cresce
	var some := Gradient.new()
	some.offsets = [0.0, 0.08, 1.0]
	some.colors = [Color(1, 1, 1, 0), Color(1, 1, 1, 0.8), Color(1, 1, 1, 0)]
	m.color_ramp = GradientTexture1D.new()
	m.color_ramp.gradient = some
	p.process_material = m

	# 3. O que é desenhado: sem malha em draw_pass_1, o sistema roda e nada aparece
	var mancha := GradientTexture2D.new()            # círculo que some na borda
	mancha.gradient = Gradient.new()
	mancha.gradient.colors = [Color.WHITE, Color(1, 1, 1, 0)]
	mancha.fill = GradientTexture2D.FILL_RADIAL
	mancha.fill_from = Vector2(0.5, 0.5)
	mancha.fill_to = Vector2(1.0, 0.5)
	var material := StandardMaterial3D.new()
	material.albedo_texture = mancha
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.vertex_color_use_as_albedo = true       # sem isto, color_ramp é ignorado
	material.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	material.billboard_keep_scale = true             # sem isto, scale_min e scale_curve são ignorados
	material.proximity_fade_enabled = true           # borda macia contra o chão
	material.proximity_fade_distance = 0.3
	var quad := QuadMesh.new()
	quad.size = Vector2(0.4, 0.4)
	quad.material = material
	p.draw_pass_1 = quad
	# fim: spray
	return p

# trecho: acompanhar
## A cada quadro, com o carro andando. forca: de 0 a 1. vel: a velocidade do carro no mundo, em m/s.
static func acompanhar(jato: GPUParticles3D, forca: float, vel: Vector3) -> void:
	jato.amount_ratio = clampf(forca, 0.0, 1.0)
	var local := jato.global_basis.inverse() * vel
	var passo := local * maxf(1.0 / jato.fixed_fps, jato.get_process_delta_time())
	var m: ParticleProcessMaterial = jato.process_material
	m.emission_box_extents = passo.abs() / 2.0 + Vector3(0.1, 0, 0.1) # nascem no caminho todo, e não em um ponto por passo
	m.emission_shape_offset = -passo / 2.0
	jato.visibility_aabb = CAIXA.merge(AABB(CAIXA.position - local * jato.lifetime, CAIXA.size)) # o que está no ar ficou para trás
# fim: acompanhar
