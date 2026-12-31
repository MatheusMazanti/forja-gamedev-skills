extends RefCounted
## Árvore, arbusto e capim feitos por código, com um material só e o vento no shader. rng: um RandomNumberGenerator com a sua semente.

# trecho: material-godot
const SHADER := """shader_type spatial;
render_mode cull_disabled;
uniform sampler2D folhas : source_color, filter_linear_mipmap, repeat_disable; // repetindo, a faixa branca vazaria para a borda das cartas
uniform vec2 sopro = vec2(0.6, 0.2); // direção do vento em x e z, com o tamanho dizendo a força, de 0 a 1
void vertex() {
	float onda = TIME * 1.8 - dot(MODEL_MATRIX[3].xz, sopro) * 0.5; // a rajada corre pelo campo
	float forca = 0.55 + 0.45 * sin(onda) + 0.2 * sin(TIME * 6.0 + dot(VERTEX, vec3(5.0, 3.0, 7.0))); // e a folha treme
	vec3 anda = vec3(sopro.x, 0.0, sopro.y) * UV2.x * forca; // UV2.x: quantos metros este vértice cede
	VERTEX += anda * mat3(MODEL_MATRIX) / dot(MODEL_MATRIX[0].xyz, MODEL_MATRIX[0].xyz); // desfaz o giro da cópia: sem isto, cada planta cede para um lado
}
void fragment() {
	vec4 c = texture(folhas, UV);
	ALBEDO = c.rgb * (OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb, vec3(2.2))); // cor do vértice vezes a da cópia, em sRGB: o Compatibility converte sozinho, o Forward+ e o Mobile não
	ALPHA = c.a;
	ALPHA_SCISSOR_THRESHOLD = 0.4; // recorte, e não transparência: não precisa ordenar
	ROUGHNESS = 0.9;
	if (!FRONT_FACING) { NORMAL = -NORMAL; } // com cull_disabled, o Godot vira a normal no verso, e metade das folhas sairia preta
}"""

static func material(rng: RandomNumberGenerator) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = SHADER
	m.set_shader_parameter(&"folhas", _textura(rng))
	return m

## 128 × 128, desenhada na hora: um punhado de folhas com recorte e, no alto, uma faixa branca para tronco e capim.
static func _textura(rng: RandomNumberGenerator) -> ImageTexture:
	var img := Image.create(128, 128, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.72, 0.72, 0.58, 0.0)) # cor no vazio: preto ali contornaria cada folha de escuro
	img.fill_rect(Rect2i(0, 0, 128, 12), Color.WHITE)
	for i in 46:
		var a := rng.randf() * TAU
		var centro := Vector2i(Vector2(64, 76) + Vector2.from_angle(a) * 39.0 * sqrt(rng.randf()))
		var giro := a + rng.randf() - 0.5
		var tom := rng.randf_range(0.6, 1.0)
		for y in range(-11, 12):
			for x in range(-11, 12):
				var q := Vector2(x, y).rotated(-giro) / Vector2(11, 4.4)
				if absf(q.y) < 1.0 - q.x * q.x:
					img.set_pixelv(centro + Vector2i(x, y), Color(tom, tom, tom * 0.8))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)
# fim: material-godot

# trecho: plantas-godot
# Em luz linear, para escurecer com uma conta: metade em sRGB seria um quinto da luz, e a copa sairia quase preta.
static var madeira := Color("4b3a2c").srgb_to_linear()
static var verde := Color("6f9a3a").srgb_to_linear()
static var palha := Color("a3b855").srgb_to_linear()

## Árvore de uns 5 m. longe: a versão com poucas cartas grandes, para depois dos 40 m.
static func arvore(rng: RandomNumberGenerator, longe := false) -> ArrayMesh:
	var st := _comecar()
	var cede := func(y: float) -> float: return 0.18 * pow(y / 5.0, 2.0)
	_galho(st, Vector3.ZERO, Vector3(0.1, 2.4, 0), 0.17, 0.1, 3 if longe else 6, cede)
	for i in 6: # cinco galhos em roda e um no alto
		var r := rng.randf_range(1.0, 1.35) if i < 5 else 0.0
		var onde := Vector3(r, rng.randf_range(3.0, 3.7) if i < 5 else 4.2, 0).rotated(Vector3.UP, i * 1.257 + rng.randf() * 0.5)
		if not longe:
			_galho(st, Vector3(0.09, rng.randf_range(1.9, 2.3), 0), onde, 0.06, 0.02, 3, cede)
		_moita(st, rng, 4 if longe else 13, onde, Vector3(1, 0.75, 1), 1.7 if longe else 1.0, cede)
	return st.commit()

## Arbusto de uns 90 cm.
static func arbusto(rng: RandomNumberGenerator) -> ArrayMesh:
	var st := _comecar()
	_moita(st, rng, 18, Vector3(0, 0.42, 0), Vector3(0.62, 0.45, 0.62), 0.6, func(y: float) -> float: return 0.05 * y * y)
	return st.commit()

## Tufo de capim de uns 50 cm: um triângulo por folha.
static func capim(rng: RandomNumberGenerator) -> ArrayMesh:
	var st := _comecar()
	for i in 9:
		var fora := Vector3.RIGHT.rotated(Vector3.UP, i * 2.4)
		var pe := fora * 0.1 * rng.randf()
		var lado := fora.cross(Vector3.UP) * 0.022 # a base larga fica de lado para a direção em que a folha tomba
		var ponta := pe + fora * rng.randf_range(0.1, 0.26) + Vector3.UP * rng.randf_range(0.3, 0.55)
		for p in [pe - lado, pe + lado, ponta]: # normal para cima: o tufo recebe a mesma luz do chão
			_vertice(st, p, Vector3.UP, palha * (1.0 if p == ponta else 0.4), Vector2(0.5, 0.03), 0.35 * p.y)
	return st.commit()

static func _comecar() -> SurfaceTool:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	return st

static func _vertice(st: SurfaceTool, p: Vector3, normal: Vector3, cor: Color, uv: Vector2, cede: float) -> void:
	st.set_normal(normal)
	st.set_color(cor.linear_to_srgb())
	st.set_uv(uv)
	st.set_uv2(Vector2(cede, 0))
	st.add_vertex(p)

static func _galho(st: SurfaceTool, de: Vector3, ate: Vector3, raio_de: float, raio_ate: float, lados: int, cede: Callable) -> void:
	var x := (ate - de).cross(Vector3.BACK).normalized()
	for i in lados:
		var a := x.rotated((ate - de).normalized(), TAU * i / lados)
		var b := x.rotated((ate - de).normalized(), TAU * (i + 1) / lados)
		for v in [[de, a, raio_de], [ate, b, raio_ate], [de, b, raio_de], [de, a, raio_de], [ate, a, raio_ate], [ate, b, raio_ate]]:
			var p: Vector3 = v[0] + v[1] * v[2]
			_vertice(st, p, v[1], madeira, Vector2(0.5, 0.03), cede.call(p.y)) # 0,03 cai na faixa branca

## Cartas de folha espalhadas em um elipsoide. A normal aponta para fora dele: a luz lê um volume, e não papéis soltos.
static func _moita(st: SurfaceTool, rng: RandomNumberGenerator, cartas: int, centro: Vector3, raios: Vector3, tamanho: float, cede: Callable) -> void:
	for i in cartas:
		var v := Vector3(rng.randf() - 0.5, rng.randf() - 0.45, rng.randf() - 0.5).normalized()
		var fundo := rng.randf_range(0.45, 1.0)
		var torto := Vector3(rng.randf() - 0.5, rng.randf() - 0.5, rng.randf() - 0.5) * 1.4
		var b := Basis(Quaternion(Vector3.BACK, (v + torto).normalized())) * Basis(Vector3.BACK, rng.randf() * TAU) * (tamanho * rng.randf_range(0.8, 1.2))
		var cor := verde * ((0.35 + 0.65 * fundo) * (0.8 + 0.3 * v.y)) # folha de dentro e de baixo, mais escura
		for q in [Vector2(0, 0), Vector2(0, 1), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(1, 0)]:
			var p := centro + v * raios * fundo + b * Vector3(q.x - 0.5, 0.5 - q.y, 0)
			_vertice(st, p, Vector3(v.x, v.y * 0.8 + 0.4, v.z).normalized(), cor, Vector2(q.x, 0.2 + 0.8 * q.y), cede.call(p.y))
# fim: plantas-godot
