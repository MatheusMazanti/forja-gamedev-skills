# Árvore, arbusto e capim feitos por código

**Prova:** executado no three.js 0.188 (`demo/demo.js`) e no Godot 4.8 (`demo/teste_render.gd`, no Forward+ e no Compatibility). Tudo em metros.

![A mesma cena com a normal virada pelo three.js e com ela consertada](../demo/vegetacao.jpg)

Sem baixar modelo nem textura: a folha é desenhada na hora, a malha sai de meia dúzia de funções e o vento é uma conta no shader. Um material só serve para tudo.

| Planta | Triângulos | Até onde usar |
|---|---|---|
| Árvore de 5 m: tronco, 5 galhos e 78 cartas de folha | 204 | até uns 40 m da câmera |
| A mesma, de longe: tronco de 3 lados e 24 cartas maiores | 54 | dos 40 m em diante |
| Arbusto de 90 cm: 18 cartas | 36 | até uns 40 m |
| Tufo de capim de 50 cm: 9 folhas de um triângulo | 9 | até uns 30 m |

A cena da foto tem umas 80 árvores, 60 arbustos e 6 mil tufos: 85 mil triângulos e 7 chamadas, já com o chão e a sombra. As distâncias são ponto de partida.

## O que faz parecer planta

1. **A normal aponta para fora da copa, e não para fora da carta.** Assim a luz lê um volume: um lado claro, outro escuro. Com a normal de cada retângulo, a copa vira um monte de papel picado.
2. **Conserte a normal do verso.** Folha pede os dois lados desenhados, e nesse modo o three.js e o Godot viram a normal nas cartas vistas pelas costas. Com a normal do item 1, isso apaga metade das folhas. Medido no three.js: 13% da tela quase preta, contra 2% com a linha de conserto. No Godot, sem a linha, de 10% a 15% da tela perde mais de um terço do brilho.
3. **Escureça a folha de dentro e de baixo** na cor do vértice. Custa zero e dá profundidade mesmo sem sombra.
4. **No capim, a normal aponta para cima,** e a folha é escura no pé e clara na ponta. Ele recebe a mesma luz do chão e não parece espetado nele.
5. **Varie cada cópia:** giro livre, escala de 0,8 a 1,4 e matiz do amarelado ao verde.
6. **O vento cede com a altura,** com o pé parado, e a rajada corre pelo campo. Desfaça o giro da cópia na conta, senão cada planta cede para um lado.

## Three.js

A textura e o material, em um arquivo seu:

```js demo/vegetacao.js#textura
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** 256 × 256, desenhada na hora: um punhado de folhas com recorte e, no alto, uma faixa branca para tronco e capim. */
export function texturaDeFolhas(rng) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 256;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 24); // e um vão embaixo dela: colada, a faixa vazaria para as folhas vistas de longe
  for (let i = 0; i < 46; i++) {
    const a = rng() * 6.28, r = 78 * Math.sqrt(rng()), tom = 150 + 105 * rng();
    g.save(); g.translate(128 + Math.cos(a) * r, 153 + Math.sin(a) * r); g.rotate(a + rng() - 0.5);
    g.fillStyle = `rgb(${tom}, ${tom}, ${tom * 0.8})`; g.beginPath(); g.moveTo(-20, 0); g.quadraticCurveTo(0, -17, 22, 0); g.quadraticCurveTo(0, 17, -20, 0); g.fill(); g.restore();
  }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = 'rgba(190, 190, 150, .016)'; g.fillRect(0, 0, 256, 256); // cor no vazio, quase sem alfa: preto ali contornaria cada folha de escuro
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
```

```js demo/vegetacao.js#material
/** Um material para tudo. sopro: direção do vento em x e z, com o tamanho dizendo a força, de 0 a 1. */
export function materialDePlanta(textura) {
  const material = new THREE.MeshStandardMaterial({ map: textura, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide, alphaTest: 0.4 }); // recorte, e não transparência: não precisa ordenar
  const u = material.userData = { tempo: { value: 0 }, sopro: { value: new THREE.Vector2(0.6, 0.2) } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tempo: u.tempo, sopro: u.sopro });
    sh.vertexShader = `attribute float vento; uniform float tempo; uniform vec2 sopro;\n${sh.vertexShader}`.replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 copia = instanceMatrix;
      #else
        mat4 copia = mat4(1.);
      #endif
      float onda = tempo * 1.8 - dot(copia[3].xz, sopro) * .5;                                        // a rajada corre pelo campo
      float forca = .55 + .45 * sin(onda) + .2 * sin(tempo * 6. + dot(position, vec3(5., 3., 7.)));   // e a folha treme
      vec3 anda = vec3(sopro.x, 0., sopro.y) * vento * forca;                                         // vento: quantos metros este vértice cede
      transformed += anda * mat3(copia) / dot(copia[0].xyz, copia[0].xyz);                            // desfaz o giro da cópia: sem isto, cada planta cede para um lado`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
      normal = nonPerturbedNormal = normalize(vNormal); // com DoubleSide, o three.js vira a normal no verso, e metade das folhas sairia preta`);
  };
  return material;
}
```

As plantas:

```js demo/vegetacao.js#plantas
/** Acaba uma peça: cor por vértice, lugar na textura e quanto ela cede ao vento em cada altura. */
function acabar(g, cor, cede, folha) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count, cores = new Float32Array(n * 3), vento = new Float32Array(n), { uv, position } = g.attributes;
  for (let i = 0; i < n; i++) {
    cor.toArray(cores, i * 3); vento[i] = cede(position.getY(i));
    if (folha) uv.setY(i, uv.getY(i) * 0.8); else uv.setXY(i, 0.5, 0.97); // as folhas ocupam 80% da altura; 0,97 cai na faixa branca
  }
  g.setAttribute('color', new THREE.BufferAttribute(cores, 3)); g.setAttribute('vento', new THREE.BufferAttribute(vento, 1));
  return g;
}

/** Cilindro sem tampa de um ponto a outro. */
function galho(de, ate, raioDe, raioAte, lados, cor, cede) {
  const a = new THREE.Vector3(...de), d = new THREE.Vector3(...ate).sub(a), g = new THREE.CylinderGeometry(raioAte, raioDe, d.length(), lados, 1, true).translate(0, d.length() / 2, 0);
  return acabar(g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...de), cor, cede);
}

/** Cartas de folha espalhadas em um elipsoide. A normal aponta para fora dele: a luz lê um volume, e não papéis soltos. */
function moita(rng, cartas, [x, y, z], [rx, ry, rz], tamanho, cor, cede) {
  return Array.from({ length: cartas }, () => {
    const v = new THREE.Vector3(rng() - 0.5, rng() - 0.45, rng() - 0.5).normalize(), fundo = 0.45 + 0.55 * rng(), t = tamanho * (0.8 + 0.4 * rng()), torto = () => (rng() - 0.5) * 1.4;
    const g = new THREE.PlaneGeometry(t, t).rotateZ(rng() * 6.28).lookAt(new THREE.Vector3(v.x + torto(), v.y + torto(), v.z + torto())).translate(x + v.x * rx * fundo, y + v.y * ry * fundo, z + v.z * rz * fundo);
    const carta = acabar(g, cor.clone().multiplyScalar((0.35 + 0.65 * fundo) * (0.8 + 0.3 * v.y)), cede, true), { normal } = carta.attributes; // folha de dentro e de baixo, mais escura
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, v.x, v.y * 0.8 + 0.4, v.z);
    return carta;
  });
}

const MADEIRA = new THREE.Color(0x4b3a2c), VERDE = new THREE.Color(0x6f9a3a);

/** Árvore de uns 5 m. longe: a versão com poucas cartas grandes, para depois dos 40 m. */
export function arvore(rng, longe = false) {
  const cede = (y) => 0.18 * (y / 5) ** 2, peças = [galho([0, 0, 0], [0.1, 2.4, 0], 0.17, 0.1, longe ? 3 : 6, MADEIRA, cede)];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.257 + rng() * 0.5, r = i < 5 ? 1 + rng() * 0.35 : 0, onde = [Math.cos(a) * r, i < 5 ? 3 + rng() * 0.7 : 4.2, Math.sin(a) * r];
    if (!longe) peças.push(galho([0.09, 1.9 + rng() * 0.4, 0], onde, 0.06, 0.02, 3, MADEIRA, cede));
    peças.push(...moita(rng, longe ? 4 : 13, onde, [1, 0.75, 1], longe ? 1.7 : 1, VERDE, cede));
  }
  return mergeGeometries(peças);
}

/** Arbusto de uns 90 cm. */
export const arbusto = (rng) => mergeGeometries(moita(rng, 18, [0, 0.42, 0], [0.62, 0.45, 0.62], 0.6, VERDE, (y) => 0.05 * y * y));

/** Tufo de capim de uns 50 cm: um triângulo por folha, sem textura. */
export function capim(rng) {
  const folhas = Array.from({ length: 9 }, (_, i) => {
    const a = i * 2.4, alto = 0.3 + 0.25 * rng(), r = 0.1 * rng(), abre = 0.1 + 0.16 * rng(), c = Math.cos(a), s = Math.sin(a), l = 0.022;
    const g = new THREE.BufferGeometry(); // a base larga fica de lado para a direção em que a folha tomba
    g.setAttribute('position', new THREE.Float32BufferAttribute([c * r - s * l, 0, s * r + c * l, c * r + s * l, 0, s * r - c * l, c * (r + abre), alto, s * (r + abre)], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); // normal para cima: recebe a mesma luz do chão, e o tufo não parece espetado nele
    g.setAttribute('uv', new THREE.Float32BufferAttribute(6, 2));
    const { color } = acabar(g, new THREE.Color(0xa3b855), (y) => 0.35 * y).attributes;
    for (let k = 0; k < 6; k++) color.array[k] *= 0.4; // escura no pé, clara na ponta: é o que separa o capim do chão
    return g;
  });
  return mergeGeometries(folhas);
}
```

Plante com o `criarLote` do `SKILL.md`, um lote por tipo:

```js demo/vegetacao.js#plantar
const material = materialDePlanta(texturaDeFolhas(rng)), varia = (de, ate) => de + (ate - de) * rng(); // rng: sorteio de 0 a 1 com semente
const lotes = {
  arvore: criarLote(THREE, arvore(rng), material), longe: criarLote(THREE, arvore(rng, true), material),
  arbusto: criarLote(THREE, arbusto(rng), material), capim: criarLote(THREE, capim(rng), material),
};
const plantar = (nome, x, z) => { // 3 cm enterrada, para não flutuar no barranco; morro(x, z) é a altura do seu terreno
  const t = varia(0.8, 1.4); lotes[nome].por(x, morro(x, z) - 0.03, z, t, t, t, varia(0, 6.28), new THREE.Color().setHSL(varia(0.14, 0.27), 0.35, varia(0.6, 0.85)));
};
// Chame plantar() para cada lugar e, no fim, ponha os lotes na cena:
const malhas = {};
for (const [nome, lote] of Object.entries(lotes)) {
  malhas[nome] = lote.construir(); malhas[nome].receiveShadow = true; malhas[nome].castShadow = nome === 'arvore' || nome === 'arbusto';
  scene.add(malhas[nome]);
}
// a cada quadro: material.userData.tempo.value += dt;
```

- **Outra espécie** é mexer em três números de `moita`: raios (pinheiro é alto e estreito), quantidade e tamanho das cartas. Flor é a mesma `moita` por cima, com outra cor e cartas menores.
- **Sombra:** ligue `castShadow` só na árvore de perto e no arbusto. O recorte da folha já vale na sombra. Ela fica parada enquanto a copa balança, o que não se nota com este vento.
- **Muito longe,** passe a árvore por `billboard-impostors`.

## Godot 4

O material, com o vento e o conserto da normal. O `StandardMaterial3D` não tem como desfazer a virada, por isso é um `ShaderMaterial`:

```gdscript demo/vegetacao.gd#material-godot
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
```

As plantas:

```gdscript demo/vegetacao.gd#plantas-godot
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
```

Copie [vegetacao.gd](../demo/vegetacao.gd) inteiro e plante com `MultiMesh`, um por tipo de planta. O `povoar` do `SKILL.md` serve, trocando o material dele por este: `no.material_override = Vegetacao.material(rng)`. O vento muda com `material.set_shader_parameter(&"sopro", Vector2(1, 0))`.

## Conferir

- Dê a volta em uma árvore com o sol baixo. O lado do sol é claro de qualquer ângulo, e nenhuma folha solta sai preta no meio das claras.
- Pare o vento (`sopro` em zero) e ligue de novo: o pé não anda, e todas as plantas cedem para o mesmo lado.
- Conte as chamadas: uma por tipo de planta, mais uma por tipo que faz sombra.

## Armadilhas

- **Pontinhos soltos em volta das cartas, de longe:** a faixa branca da textura vazou para a folha. Falta o vão embaixo dela ou, no Godot, `repeat_disable`.
- **Copa quase preta no Compatibility, ou lavada no Forward+:** no Godot, o Compatibility trata a cor do vértice como sRGB, e o Forward+ e o Mobile, como luz linear. A linha do `OUTPUT_IS_SRGB` no shader deixa os três iguais; em um `StandardMaterial3D`, é `vertex_color_is_srgb = true`.
- **Contorno escuro em cada folha:** o vazio da textura está preto. Pinte-o com a cor da folha, transparente.
- **Copa rala de longe:** o recorte come a folha quando a textura encolhe. Use a versão `longe`, que tem cartas maiores, ou baixe o recorte de 0,4 para 0,3.
- **Capim no mapa inteiro:** plante só em volta do jogador e divida em células (`frustum-culling`). Um lote de 200 m é desenhado inteiro mesmo com um tufo na tela.
