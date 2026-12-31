# Volumetric light no three.js

**Prova:** executado no three.js 0.188, na demo (`demo/demo.js`): a névoa no material e o facho de malha, na estrada de [demo/barata.jpg](../demo/barata.jpg), e o raymarch, com a sombra do poste.

Comece pelas duas primeiras seções: elas não têm passe de tela e cabem em celular. O raymarch fica para quando o poste precisa cortar o facho.

## Névoa no material, por distância e altura (testado na demo)

A névoa do three.js tem dois defeitos aqui. Ela não conhece altura e usa uma cor só, enquanto o céu muda de um lado para o outro. E o `fog_fragment` roda **depois** do tone mapping e do sRGB: a mesma `scene.fog` sai diferente quando você liga um composer. Na demo, o pior trecho da tela muda 29 níveis de 255; com o código abaixo, 2,5.

```js demo/nevoa.js#nevoa
/** Troca a névoa de todos os materiais do three.js por uma que afina com a altura e tem a cor do céu atrás de cada ponto.
 *  Chame uma vez, antes do primeiro quadro. Quem liga e dá a densidade continua sendo scene.fog, e precisa ser FogExp2.
 *  altura e chao em metros; geral é a parte da densidade que não afina; cor e corSol em linear, as mesmas do céu; direcao aponta para o sol. */
export function nevoaPorAltura(THREE, { altura = 12, chao = 0, geral = 0.15, cor = [1.5, 0.75, 0.4], corSol = [1, 0.62, 0.32], direcao = [0.55, 0.16, -0.8] } = {}) {
  // Float32Array, e não Color: o three.js copia os uniforms para cada material, mas este tipo passa por referência. Mexer no valor devolvido muda todos.
  const f = (lista) => ({ value: new Float32Array(lista) }), sol = new THREE.Vector3(...direcao).normalize();
  const nevoa = { nevoaCor: f(cor), nevoaCorSol: f(corSol), nevoaSol: f(sol), nevoaForma: f([altura, chao, geral]) };
  for (const uniforms of [THREE.UniformsLib.fog, ...Object.values(THREE.ShaderLib).map((s) => s.uniforms)]) if (uniforms.fogColor) Object.assign(uniforms, nevoa);
  Object.assign(THREE.ShaderChunk, {
    fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vVista;\n#endif',
    fog_vertex: '#ifdef USE_FOG\nvVista = mvPosition.xyz;\n#endif',
    fog_pars_fragment: /* glsl */`#ifdef USE_FOG
varying vec3 vVista; uniform float fogDensity; uniform vec3 nevoaCor, nevoaCorSol, nevoaSol, nevoaForma;
vec3 comNevoa(vec3 cor) {
  vec3 raio = (vec4(vVista, 0.) * viewMatrix).xyz;                          // do olho ao ponto, em metros, nos eixos do mundo
  float longe = length(raio), piso = cameraPosition.y - nevoaForma.y;
  float a = max(0., piso) / nevoaForma.x, b = max(0., piso + raio.y) / nevoaForma.x;
  float media = abs(b - a) > .001 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a); // densidade média entre as duas alturas
  media = mix(media, 1., min(1., (max(0., -piso) + max(0., -piso - raio.y)) / max(.001, abs(raio.y)))); // abaixo do chão, em um vale, ela é inteira
  float ar = fogDensity * longe * mix(media, 1., nevoaForma.z);
  vec3 ceu = nevoaCor + nevoaCorSol * .8 * pow(max(0., dot(raio / longe, nevoaSol)), 24.); // a conta do céu de hdri-sky, na linha do horizonte
  return mix(cor, ceu, 1. - exp(-ar));
}
#endif`,
    // Antes do tone mapping, enquanto a luz é linear, e no pedaço que o seu ShaderMaterial também inclui. O fog_fragment do three.js roda depois dele e do sRGB, e por isso sai esvaziado.
    tonemapping_fragment: [`// nevoa\n#ifdef USE_FOG\ngl_FragColor.rgb = comNevoa(gl_FragColor.rgb);\n#endif\n`, THREE.ShaderChunk.tonemapping_fragment.replace(/\/\/ nevoa[^]*?#endif\n/, '')].join(''), // o replace tira a de uma chamada anterior
    fog_fragment: '',
  });
  return nevoa;
}
```

```js demo/barata.js#uso-nevoa
const ar = nevoaPorAltura(THREE, { altura: 12, cor: CEU.horizonte, corSol: CEU.corSol, direcao: SOL }); // antes do primeiro render
scene.fog = new THREE.FogExp2(0xffffff, 0.012); // a cor daqui não é usada; a densidade, por metro, pode mudar a cada quadro
```

- **`cor`, `corSol` e `direcao` são as do céu,** aqui guardadas em `CEU` e `SOL`. Com o céu por código de `hdri-sky`, repita `horizonte`, `corSol` e `direcao`. Com um arquivo `.hdr`, use a cor linear do céu 1° acima do horizonte, longe do sol, e em `corSol` o que falta para ela chegar à cor do lado do sol. Na demo, o chão ao longe fica a 7 níveis do céu atrás dele; com `FogExp2` de cor única, a 47 do lado do sol.
- **`scene.fog.color` deixa de valer.** O three.js a entrega em sRGB quando desenha direto na tela e em linear dentro de um composer. Para mudar a hora do dia, mexa no que a função devolve:

```js demo/barata.js#hora
ar.nevoaCor.value.set([0.05, 0.07, 0.16]); // de noite: vale já no próximo quadro, em todos os materiais
ar.nevoaCorSol.value.fill(0);
```

- **Chame antes do primeiro quadro.** Material já compilado continua com a névoa antiga, sem aviso, e `needsUpdate` não resolve: o three.js reaproveita o shader pronto.
- **`scene.fog` precisa ser `FogExp2`.** Com `Fog`, a densidade não chega ao shader e a névoa quase some.
- **`ShaderMaterial` seu** recebe a névoa como receberia a do three.js: `fog: true`, os uniforms de `THREE.UniformsLib.fog`, juntados com `THREE.UniformsUtils.merge` depois de chamar a função, `<fog_pars_vertex>`, `<fog_vertex>` com `mvPosition` já calculado, e `<fog_pars_fragment>`. Quem a aplica é o `<tonemapping_fragment>`, que ele precisa incluir. O impostor de `billboard-impostors` já vem assim.
- **O fundo da cena não recebe névoa**, e é o que se quer: ele já tem a cor certa no horizonte.
- **Chamar de novo troca a névoa,** e não soma. Na base 3D de `threejs-workflow`, que já tem uma, chame no fim do `constructor` de `Ceu`.
- **Só vale no `WebGLRenderer`.** No `WebGPURenderer`, a névoa já entra antes do tone mapping, e quem a troca é `scene.fogNode`, com `fog()` e `exponentialHeightFogFactor()` de `three/tsl` (lido no código da 0.188, não executado aqui).

## Facho barato: cone de malha (testado na demo)

```js demo/facho.js#facho
/** Cone aditivo que parte da origem e aponta para +Z, como o lookAt espera. Medidas em metros; angulo, em radianos, é metade da abertura.
 *  chao é a altura do piso no mundo, e perto, a distância da câmera em que o facho chega à força inteira. Não use escala no objeto. */
export function criarFacho(THREE, { comprimento = 14, angulo = 0.2, boca = 0.1, cor = 0xffe0b0, forca = 0.6, chao = 0, perto = 4 } = {}) {
  const abre = Math.tan(angulo), cone = new THREE.CylinderGeometry(boca + abre * comprimento, boca, comprimento, 32, 1, true);
  cone.translate(0, comprimento / 2, 0).rotateX(Math.PI / 2); // a boca fica na origem
  const material = new THREE.ShaderMaterial({
    uniforms: { cor: { value: new THREE.Color(cor).multiplyScalar(forca) }, comprimento: { value: comprimento }, abre: { value: abre }, chao: { value: chao }, perto: { value: perto } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    side: THREE.BackSide, // só a parede de trás: a luz não conta em dobro, e o facho continua lá com a câmera dentro dele
    vertexShader: /* glsl */`
      varying vec3 vLocal, vOlho; varying float vAlto;
      void main() {
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix; // um InstancedMesh com esta geometria e este material acende a rua em uma chamada
        #endif
        vec4 p = m * vec4(position, 1.); vAlto = p.y; vLocal = position; vOlho = (inverse(m) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 cor; uniform float comprimento, abre, chao, perto; varying vec3 vLocal, vOlho; varying float vAlto;
      void main() {
        vec3 olho = vOlho - vLocal, normal = normalize(vec3(normalize(vLocal.xy), -abre)); // conta exata: a normal da malha deixaria riscos
        float longe = length(olho), frente = dot(normal, olho / longe), resta = 1. - vLocal.z / comprimento;
        float luz = frente * frente * resta * resta; // some no contorno e na ponta, sem linha
        luz *= smoothstep(0., perto, longe);         // some perto da câmera: sem isto, pisca quando ela atravessa o facho
        luz *= smoothstep(0., .5, vAlto - chao);     // some no meio metro acima do piso, em vez de riscar o asfalto
        gl_FragColor = vec4(cor * luz, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(cone, material);
}
```

Dois faróis em uma chamada de desenho, presos ao carro:

```js demo/barata.js#uso-facho
const farol = criarFacho(THREE, { comprimento: 14, angulo: 0.2, cor: 0xffe0b0, forca: 0.6 });
const farois = new THREE.InstancedMesh(farol.geometry, farol.material, 2), o = new THREE.Object3D();
[-0.6, 0.6].forEach((x, i) => {
  o.position.set(x, 0.7, -2.1); o.lookAt(x, 0.3, -14); // nos eixos do carro, que olha para -Z
  o.updateMatrix(); farois.setMatrixAt(i, o.matrix);
});
carro.add(farois);
```

Para a rua, faça o mesmo com um facho de `{ comprimento: 6, angulo: 0.5, boca: 0.15, cor: 0xffb060, forca: 0.5 }`, um lugar por poste e `lookAt` para o chão.

- **O que some e por quê:** no contorno e na ponta, para não haver linha; a menos de 4 m da câmera, porque sem isso a tela muda 89% da luz do facho em 5 cm de caminho, contra 7%; e no meio metro acima do piso. Em ladeira, `chao` é a altura do piso embaixo do farol: atualize a cada quadro.
- **Sem composer, use metade da `forca`.** A soma cai em cima da imagem já em sRGB, e o mesmo facho somou o dobro da luz na tela.
- **Ele não ilumina nem faz sombra.** A luz no asfalto continua sendo um `SpotLight`, e o cone atravessa parede: encurte `comprimento` se houver uma na frente.
- **Visto bem de frente, o cone quase some.** Ali quem brilha é a lâmpada, com `emissive-bloom`.

## Raymarch com sombra (testado na demo)

A cena vai para um alvo HDR com `depthTexture`, e um passe de tela percorre cada raio até a profundidade. O shader completo é a constante `NEVOA`, em [demo/demo.js](../demo/demo.js). O laço:

```glsl demo/demo.js#laco
float t = passo * ign(gl_FragCoord.xy);                    // início sorteado troca faixas por grão fino
for (int i = 0; i < N; i++, t += passo) {
  vec3 p = camPos + d * t;
  float dens = densidade * exp(-max(0., p.y) / altura);    // mais densa perto do chão
  vec3 l = corNevoa;
  for (int k = 0; k < 2; k++) {                            // cada farol
    vec3 v = p - farol[k]; float r = length(v); v /= r;
    float cone = smoothstep(cosCone, mix(cosCone, 1., .5), dot(v, dirFarol));
    l += corLuz * cone * fase(dot(v, -d)) * livre(k, p) / (1. + r * r * .12);
  }
  float a = 1. - exp(-dens * passo);
  luz += transm * a * l;                                   // luz que chega à câmera
  transm *= 1. - a;                                        // o que sobra do fundo (Beer-Lambert)
}
gl_FragColor = vec4(texture2D(cor, vUv).rgb * transm + luz, 1.);
```

- `d` é a direção do raio, unitária, e `camPos` a posição da câmera, em metros de mundo.
- `N` é o número de passos, 32 na demo. `passo` é a distância até a superfície dividida por `N`. Limite essa distância (a 60 m, na demo), senão a névoa apaga o céu inteiro.
- `transm` começa em 1 e `luz` em 0. `cor` é a imagem da cena e `vUv` a posição na tela, de 0 a 1.
- `cosCone` é o cosseno do meio ângulo do facho, 0,2 rad na demo.

As três funções que o laço chama. `ign` sorteia o início de cada raio; `fase` deixa o facho forte contra a luz e fraco de costas para ela; `livre` faz o poste cortar o facho:

```glsl demo/demo.js#funcoes
// Interleaved gradient noise: um número de 0 a 1 por pixel, sem textura.
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
// Henyey-Greenstein: a névoa desvia mais luz para a frente do que para os lados. g = 0 espalha igual em toda direção.
float fase(float cosAng) { const float g = .6; return (1. - g * g) / pow(1. + g * g - 2. * g * cosAng, 1.5); }
uniform sampler2DShadow sombra0, sombra1; uniform mat4 matSombra[2];
// Shadow map do farol k: 1 se a luz chega ao ponto p, 0 se algo está no caminho.
float livre(int k, vec3 p) { vec4 s = matSombra[k] * vec4(p, 1.); s.xyz /= s.w; return k == 0 ? texture(sombra0, s.xyz) : texture(sombra1, s.xyz); }
```

E o que liga o shader à cena:

```js demo/demo.js#passe
/** Liga o raymarch. farois: dois SpotLight com castShadow, voltados para a mesma direção. Chame desenhar() no lugar de renderer.render(scene, camera). */
export function criarNevoaDeRaios(THREE, renderer, scene, camera, farois) {
  const cena = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) }), tam = new THREE.Vector2();
  const uniforms = {
    cor: { value: cena.texture }, prof: { value: cena.depthTexture }, projInv: { value: camera.projectionMatrixInverse }, camMundo: { value: camera.matrixWorld }, camPos: { value: camera.position },
    corNevoa: { value: new THREE.Color(0x6f83b0) }, corLuz: { value: new THREE.Color(14, 10, 6) }, // cor do céu no horizonte; cor do farol vezes a força
    farol: { value: farois.map((s) => s.getWorldPosition(new THREE.Vector3())) }, dirFarol: { value: farois[0].target.getWorldPosition(new THREE.Vector3()).sub(farois[0].getWorldPosition(new THREE.Vector3())).normalize() },
    sombra0: { value: null }, sombra1: { value: null }, matSombra: { value: farois.map((s) => s.shadow.matrix) },
    densidade: { value: 0.028 }, altura: { value: 2.5 }, cosCone: { value: Math.cos(0.2) } };
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ fragmentShader: NEVOA, uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' }));
  tela.frustumCulled = false;
  const desenhar = (alvo = null) => {
    renderer.getDrawingBufferSize(tam); cena.setSize(tam.x, tam.y); // acompanha a janela; no mesmo tamanho, não faz nada
    renderer.setRenderTarget(cena); renderer.render(scene, camera);
    farois.forEach((s, k) => { // a cada quadro: o farol anda, e o mapa de sombra só existe depois do primeiro render
      s.getWorldPosition(uniforms.farol.value[k]); uniforms[`sombra${k}`].value = s.shadow.map.depthTexture;
    });
    farois[0].target.getWorldPosition(uniforms.dirFarol.value).sub(uniforms.farol.value[0]).normalize();
    renderer.setRenderTarget(alvo); renderer.render(tela, camera);
  };
  return { uniforms, desenhar };
}
```

- **`livre` lê o shadow map, que vem desligado.** Ligue `renderer.shadowMap.enabled = true` e ponha `castShadow = true` nos faróis e em cada objeto que corta o facho. Sem isso, `farol.shadow.map` é `null` e o código para com erro.
- **Mantenha o tipo `PCFShadowMap`, o padrão.** Com outro, o `sampler2DShadow` não funciona e a tela sai preta.
- **Com outros passes,** chame `desenhar(alvo)` com um alvo HDR e siga dele: dentro de um alvo, o tone mapping do fim do shader não faz nada.

No `WebGPURenderer`, `three/addons/tsl/display/GodraysNode.js` traz o raymarch com sombra pronto, mas só aceita luz direcional e pontual (lido no arquivo da 0.188). Serve para o sol entre as árvores ou para uma lâmpada. O farol é `SpotLight`: use o laço acima.
