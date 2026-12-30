---
name: procedural-noise
description: Quebra superfícies de cor chapada com ruído em várias escalas, calculado no shader ou assado em textura, sem baixar nenhuma imagem. Use quando o chão parece papel, o asfalto é um cinza único, a grama é um verde só, a textura repete visivelmente, ou quando pedirem "ruído", "noise", "fbm", "sujeira", "variação" ou "textura procedural".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Procedural noise

Nenhuma superfície real tem uma cor só. Ruído somado em três escalas (mancha, remendo e grão) transforma cinza em asfalto e branco em neve, sem arquivo de textura. É o primeiro passo dos vídeos de corrida porque todos os outros mapas nascem da mesma função.

## Quando usar

- Uma área grande aparece com cor uniforme: estrada, neve, areia, parede, casco.
- A textura existe, mas o olho acha a repetição ao olhar para longe.

**Não é esta skill:** falta relevo na luz rasante (`normal-maps`); falta contraste entre molhado e seco (`roughness-maps`); o material pede tijolo, junta e ferrugem com desenho definido (`pbr-textures`).

## Peça assim

> No material **[estrada]**, em **[arquivo]**, troque a cor chapada por ruído procedural em coordenadas de mundo, em 3 escalas: manchas de **[5 m]**, remendos de **[70 cm]** e grão de **[2 cm]**. Varie o brilho da cor base em até **[±35%]** e escureça as duas trilhas onde o pneu passa. Sem textura nova, mantendo luz, sombra e névoa do material. Mostre antes e depois da mesma câmera.

## Como fazer

1. **Use coordenadas de mundo, não UV.** Assim a escala fica em metros, igual em todas as peças, e a emenda entre blocos vizinhos some.
2. **Some escalas separadas por 4 vezes ou mais.** Só grão vira chiado; só mancha vira nuvem. A mancha grande é a que esconde a repetição a distância.
3. **Dê uma causa à variação.** Trilha de pneu, água que escorre, neve acumulada no lado do vento. Ruído sem causa parece sujeira aleatória.
4. **Torça o domínio** em manchas orgânicas: `fbm(p + 3*fbm(p))`. Sem isso o contorno fica com cara de bolha.
5. **Apague o grão com a distância.** Detalhe menor que um pixel cintila. Em textura, os mipmaps resolvem. No shader, use `fwidth` para reduzir a amplitude, como a linha `grao *=` do exemplo de Godot.
6. **Decida entre shader e textura.** Shader não ocupa memória nem repete, mas paga o cálculo por pixel em todo quadro. Textura assada (512 px, repetível) custa uma leitura. Em celular, asse.

## Código

### Three.js (testado na demo)

```js demo/demo.js#ruido
export const GLSL_RUIDO = /* glsl */`
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ruido(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), f.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; mat2 r = mat2(.8,.6,-.6,.8);
  for (int i = 0; i < 5; i++) { s += a * ruido(p); p = r * p * 2.03 + 17.; a *= .5; } return s; }
// Versões que se repetem a cada n células, com n inteiro, para mundo grande. Sem giro e com a frequência em dobro exato, senão o período se perde.
float ruidoP(vec2 p, float n){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); vec4 c = mod(vec4(i, i + 1.), n);
  return mix(mix(hash12(c.xy), hash12(c.zy), f.x), mix(hash12(c.xw), hash12(c.zw), f.x), f.y); }
float fbmP(vec2 p, float n){ float s = 0., a = .5;
  for (int i = 0; i < 5; i++) { s += a * ruidoP(p, n); p = p * 2. + 17.; n *= 2.; a *= .5; } return s; }`;

// Injeta a variação no MeshStandardMaterial sem perder luz, sombra e névoa. Chame uma vez por material.
export function comRuido(material, corpoGLSL) {
  const anterior = material.onBeforeCompile, chave = `${material.customProgramCacheKey()} ruído: ${corpoGLSL}`;
  material.onBeforeCompile = (sh, renderer) => {
    anterior.call(material, sh, renderer); // mantém o que outra técnica já injetou neste material
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMundo;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMundo = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vMundo;\n${GLSL_RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${corpoGLSL}`);
  };
  material.customProgramCacheKey = () => chave; // sem isto, dois materiais diferentes dividem o mesmo shader
  material.needsUpdate = true;
}
```

Uso, em uma estrada cujo eixo é o `x = 0` do mundo:

```js demo/demo.js#estrada
comRuido(estrada.material, /* glsl */`
  vec2 p = vMundo.xz;
  float macro = fbm(p * .18);                                  // manchas de 5 m
  float medio = fbm(p * 1.3 + 40.);                            // remendos de 70 cm
  float grao  = ruido(p * 70.) * .6 + ruido(p * 31.) * .4;     // brita
  float trilha = smoothstep(.9, .2, abs(abs(p.x) - 1.7));      // desgaste onde o pneu passa
  diffuseColor.rgb *= .1 + .85 * macro + .55 * medio + .5 * (grao - .5) - .2 * trilha;`);
```

`onBeforeCompile` só existe no `WebGLRenderer`. No `WebGPURenderer`, escreva o mesmo em TSL, com `positionWorld.xz` e `mx_fractal_noise_float` ligados a `material.colorNode`.

### Godot 4 (testado em `demo/teste_render.gd`)

Um `ShaderMaterial` com as mesmas três escalas em metros de mundo. O arquivo pronto é `demo/chao.gdshader`:

```gdshader demo/chao.gdshader#chao
shader_type spatial;
uniform vec3 cor : source_color = vec3(0.47, 0.47, 0.48);
uniform float variacao = 0.35; // ±35% de brilho
varying vec3 mundo;

float hash12(vec2 p) {
	vec3 q = fract(vec3(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
float ruido(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
	float s = 0.0;
	float a = 0.5;
	mat2 giro = mat2(vec2(0.8, 0.6), vec2(-0.6, 0.8));
	for (int i = 0; i < 5; i++) {
		s += a * ruido(p);
		p = giro * p * 2.03 + 17.0;
		a *= 0.5;
	}
	return s;
}

void vertex() {
	mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; // metros de mundo: a escala não depende de UV nem do tamanho da peça
}

void fragment() {
	vec2 p = mundo.xz;
	float mancha = fbm(p / 5.0) - 0.48;         // 5 m
	float remendo = fbm(p / 0.7 + 40.0) - 0.48; // 70 cm
	float grao = ruido(p / 0.02) - 0.5;         // 2 cm
	grao *= 1.0 - smoothstep(0.3, 1.0, max(fwidth(p.x), fwidth(p.y)) / 0.02); // apaga o grão menor que um pixel
	float brilho = 1.0 + variacao * clamp(2.8 * mancha + 1.6 * remendo + 0.8 * grao, -1.0, 1.0);
	ALBEDO = cor * (OUTPUT_IS_SRGB ? pow(brilho, 1.0 / 2.2) : brilho); // no Compatibility o shader recebe e devolve cor em sRGB
	ROUGHNESS = 0.9;
}
```

No teste, um chão de 64 m visto de cima varia de 0,66 a 1,3 vez o brilho médio, nos três renderizadores, e não se repete: comparado com ele mesmo deslocado de 4 a 33 m em x e de 4 a 18 m em z, a correlação não passa de 0,2 (1 seria cópia). A linha `grao *=` segura a cintilação: visto do alto, com a câmera meio pixel para o lado, o brilho muda 1,3% com ela e 5,5% sem ela.

**Não use uma `NoiseTexture2D` só, com `uv1_world_triplanar`, para o chão.** Ela se repete a cada `1 / uv1_scale` metros (5 m com 0,2; correlação de 1,0 no mesmo teste) e só tem as escalas que cabem na textura. Ela serve para assar uma das escalas e ler dentro do shader. Ela é gerada em outra thread, então confira se ficou pronta antes de ler os pixels (testado em `demo/teste.gd`):

```gdscript demo/teste.gd#ler
if textura.get_image() == null: # recém-criada: ainda está sendo gerada
	await textura.changed       # se já estava pronta, o sinal não vem de novo, e esperar por ele trava aqui
var imagem := textura.get_image()
```

## Valores de partida

| Superfície | Mancha | Médio | Grão | Variação de brilho |
|---|---|---|---|---|
| Asfalto | 5 m | 0,7 m | 2 cm | ±35% |
| Neve | 8 m | 1 m | 1 cm | ±8%, puxando a sombra para o azul |
| Grama | 6 m | 0,5 m | 4 cm | ±40%, variando também o matiz |
| Metal pintado | 2 m | 0,2 m | nenhum | ±10% |

São pontos de partida para ajustar olhando.

## Verifique

- Reduza a captura para 64 px de largura. Ainda deve haver manchas claras e escuras; se virou cor lisa, falta a escala grande.
- Olhe do alto, a 50 m. Nenhum padrão pode se repetir em grade.
- Ande com a câmera. Se o grão "ferve", ele está menor que um pixel: reduza a frequência ou asse em textura.
- Conte as texturas antes e depois (`renderer.info.memory.textures`): na versão em shader, o número é o mesmo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs procedural-noise`.

## Armadilhas

- **`sin(dot(p, ...)) * 43758.5` como hash:** o resultado muda entre GPUs e vira listras em celular. Use um hash sem seno, como o do exemplo.
- **Coordenada de mundo enorme:** longe da origem o `float` perde precisão e o ruído fica quadriculado. O passo do float32 é de 1 mm entre 8 e 16 km e de 8 mm entre 65 e 131 km; o grão do exemplo tem células de 1,4 cm. Desloque o mundo inteiro 1024 m de volta, na CPU, sempre que a câmera passar disso. Para o desenho não pular nessa hora, troque todos os ruídos do material: `fbm(p * f)` por `fbmP(p * f, 1024. * f)` e `ruido(p * f)` por `ruidoP(p * f, 1024. * f)`, com `1024 * f` inteiro. No exemplo, `.18` vira `.1875` (192), `1.3` vira `1.25` (1280), e `70.` e `31.` já servem (71680 e 31744). A `trilha` do exemplo mede a distância ao eixo `x = 0` do mundo: ao deslocar em x, desconte o mesmo valor, com um uniform.
- **`mod` na posição, dentro do shader:** não recupera a precisão, que já se perdeu antes, e cria uma linha visível na divisa, porque o `fbm` comum gira o domínio (na demo, um degrau 21 vezes maior que o dos vizinhos).
- **Mais de uma técnica no mesmo material:** cada função que usa `onBeforeCompile` precisa chamar a anterior e somar a própria chave em `customProgramCacheKey`, como a de cima. Sem isso, a última apaga as outras sem avisar. `subsurface-scattering` segue a mesma regra.
- **`InstancedMesh`:** o trecho acima usa só `modelMatrix`. Em malha instanciada, multiplique antes por `instanceMatrix`, senão todas as cópias recebem o mesmo desenho.
- **Ruído em tudo com a mesma força:** o olho perde o ponto de foco. Deixe o personagem e os itens mais limpos que o cenário.

## Skills vizinhas

`normal-maps` e `roughness-maps` usam a mesma função como altura e como mapa de brilho. `procedural-generation` usa ruído com semente para criar o mundo, não a superfície.
