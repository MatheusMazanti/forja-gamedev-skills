---
name: ambient-occlusion
description: Escurece cantos, frestas e o encontro entre objetos, onde a luz ambiente chega menos, por SSAO na tela ou assado em textura. Use quando a cena nublada ou interna parece sem peso, as caixas parecem coladas, falta profundidade na sombra, ou quando pedirem "AO", "SSAO", "GTAO", "oclusão" ou "sombra de contato".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Ambient occlusion

A luz ambiente das engines chega igual em toda parte, inclusive embaixo do carro e no canto da parede, onde na vida real ela não alcança. A oclusão mede o quanto cada ponto está cercado e reduz só essa luz. O ganho é maior em dia nublado, interior e dentro de áreas de sombra.

## Quando usar

- A cena tem pouca luz direta e os objetos não têm peso.
- Dentro das sombras tudo vira uma mancha plana.

**Não é esta skill:** o objeto flutua sob sol forte (`soft-shadows`); o cenário é estático e pode receber luz calculada antes (`light-baking`, que já inclui a oclusão).

## Peça assim

> Adicione oclusão de ambiente em **[cena]**. Objetos que se movem: SSAO com raio de **[0,8 m]** de mundo e 16 amostras, em **[metade da]** resolução. Peças estáticas: AO assado no canal vermelho do ORM. O efeito deve aparecer só em cantos e contatos, sem contorno escuro em volta das silhuetas e sem escurecer áreas abertas. Mostre a oclusão isolada, em branco e preto.

## Como fazer

1. **Separe estático de dinâmico.** Assado em textura custa quase nada e tem qualidade melhor. SSAO cobre o que se move e o contato entre objetos diferentes.
2. **Defina o raio em metros**, não em pixels. Entre 0,5 e 1 m para escala humana. Raio enorme vira fuligem geral.
3. **Limite pela diferença de profundidade.** Sem isso, o carro na frente escurece a montanha atrás, com um halo em toda silhueta. Conte por inteiro o que está a até um raio de distância e zere a partir de dois. Na demo, o limite baixou o halo na parede atrás do carro de 14% para 0%.
4. **Borre a oclusão**, nunca a imagem. As amostras são sorteadas; um filtro 4×4 apaga o grão. Na demo, o erro contra 512 amostras cai de 2,3% para 0,3%. Sem o sorteio, o filtro não resolve: as faixas ficam, com 1,7% de erro.
5. **Aplique só na luz ambiente** quando a engine permitir. Em passe de tela ela escurece também o que recebe sol, então use menos força em cena ensolarada.
6. **Reduza a resolução** do cálculo à metade se o tempo de GPU pesar.

## Código

### Three.js 0.188 (testado na demo)

Os antigos `SSAOPass`, `SAOPass` e `GTAOPass` não existem mais nos addons do `WebGLRenderer`. As opções são:

- **`WebGPURenderer`:** `three/addons/tsl/display/GTAONode.js`, pronto, com `DenoiseNode.js` para limpar.
- **`WebGLRenderer`:** um passe próprio. Copie `AO` e `JUNTAR`, de [demo/demo.js](demo/demo.js), e a função abaixo.

```js demo/demo.js#passe
/** O passe de AO inteiro. Chame desenhar() no lugar de renderer.render(scene, camera). raio em metros; forca é o expoente da oclusão. */
export function criarOclusao(THREE, renderer, scene, camera, { raio = 0.8, forca = 1.6 } = {}) {
  const { x: w, y: h } = renderer.getDrawingBufferSize(new THREE.Vector2()), px = { value: new THREE.Vector2(1 / w, 1 / h) };
  const cena = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) });
  const oclusao = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType }), tela = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); tela.frustumCulled = false;
  const passe = (fragmentShader, uniforms) => {
    const material = new THREE.ShaderMaterial({ fragmentShader, uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }' });
    return { material, uniforms, desenhar(alvo = null) { tela.material = material; renderer.setRenderTarget(alvo); renderer.render(tela, camera); renderer.setRenderTarget(null); } };
  };
  const calcular = passe(AO, { prof: { value: cena.depthTexture }, proj: { value: camera.projectionMatrix }, projInv: { value: camera.projectionMatrixInverse }, px, raio: { value: raio } });
  const juntar = passe(JUNTAR, { cor: { value: cena.texture }, ao: { value: oclusao.texture }, px, forca: { value: forca } });
  return { calcular, juntar, cena, desenhar(alvo = null) { renderer.setRenderTarget(cena); renderer.render(scene, camera); calcular.desenhar(oclusao); juntar.desenhar(alvo); } };
}
```

O núcleo de `AO` é este:

```glsl demo/demo.js#amostras
for (int i = 0; i < 16; i++) {
  float k = (float(i) + .5) / 16., a = float(i) * 2.399963 + giro;    // giro por pixel: troca faixas por grão
  vec3 d = vec3(cos(a) * sqrt(k), sin(a) * sqrt(k), sqrt(1. - k));    // direção no hemisfério da normal
  vec3 q = p + (u * d.x + v * d.y + n * d.z) * raio * mix(.1, 1., k * k); // a 10% do raio ou mais: perto demais, a superfície taparia a si mesma
  vec4 c = proj * vec4(q, 1.);
  float cena = vista(c.xy / c.w * .5 + .5).z;                       // superfície visível naquele pixel
  float perto = 1. - smoothstep(raio, 2. * raio, abs(p.z - cena));  // o que está longe deste ponto não o cerca
  oc += step(q.z, cena) * perto;                                    // a amostra está atrás da superfície?
}
```

`p` é a posição do pixel no espaço da câmera e `n` a normal, com `u` e `v` completando a base. `vista(uv)` devolve essa posição a partir da textura de profundidade, `proj` é a matriz de projeção, `raio` está em metros, `giro` é um ângulo sorteado por pixel, e `oc` começa em 0. A oclusão final é `1. - oc / 16.`, borrada em 4×4.

- **Assado:** `material.aoMap = orm` (lê o canal vermelho) e `material.aoMapIntensity`. Afeta só a luz ambiente, que é o correto. Na 0.188, o material padrão ainda compensa a luz que rebate em superfície clara: medido com AO de 0,4, sobram 40% da luz ambiente em peça escura e 82% em peça branca. Se o AO assado parece fraco em reboco branco, é isso.

### Godot 4 (testado em `demo/teste_render.gd`)

`env` é o `Environment` do seu `WorldEnvironment`.

```gdscript demo/teste_render.gd#ssao
env.ssao_enabled = true
env.ssao_radius = 0.8     # em metros
env.ssao_intensity = 2.0
```

Medido no teste, com o canto de um muro a 7 m da câmera: ele escurece 11%, e o chão aberto não muda.

- **Luz direta fica intacta.** Para escurecer também onde bate sol, `ssao_light_affect` e `ssao_ao_channel_affect` precisam estar **os dois** acima de 0, e os dois nascem em 0. Só o primeiro não muda nada; com ambos em 1, o canto ao sol escurece 13%.
- **AO assado entra sozinho.** Vale o mais escuro dos dois, sem somar. Apesar do nome, `ssao_ao_channel_affect` não participa disso.

Os outros renderizadores são diferentes, e o mesmo teste mede os três:

- **Compatibility:** é outro efeito, em `drivers/gles3/shaders/s4ao_inc.glsl` da 4.8. Age sobre a imagem pronta, então escurece também onde bate sol, ignora aqueles dois ajustes, e o alcance encolhe com a distância. O mesmo canto escureceu 0,6% a 7 m e 6% a 1,7 m.
- **Mobile:** não tem SSAO. A imagem não muda, e sai só um aviso no console. Use AO assado.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Renderer Feature* → *Screen Space Ambient Occlusion*. *Direct Lighting Strength* baixo e *After Opaque* desligado.
- **Unreal:** com Lumen ligado, a oclusão já faz parte da luz indireta. Não some SSAO por cima sem comparar.

## Verifique

- Tire uma captura com e sem o efeito, da mesma câmera. O canto escurece, e o chão aberto fica igual.
- Veja a oclusão sozinha: fundo branco, cantos cinza. Se o chão liso está cinza, as amostras começam perto demais da superfície, ou a normal está virada. Na demo, começar em zero no lugar de 10% do raio escureceu o chão aberto em até 14%.
- Compare a parede junto à silhueta de um objeto distante dela, com e sem o efeito. A diferença precisa ficar abaixo de 2%; acima disso há halo, e o passo 3 falhou.
- A diferença média da imagem fica baixa (2% na demo), concentrada nos contatos.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs ambient-occlusion` e `node bancada/godot.mjs ambient-occlusion`.

## Armadilhas

- **Preto sujo em tudo:** intensidade alta para compensar raio errado. Ajuste o raio primeiro.
- **AO sobre névoa e transparência:** aplique antes da névoa, senão a montanha distante ganha contorno.
- **AO assado repetido:** peça modular com AO de vizinho que não existe mostra sombra sem dono. Asse por peça, sem os vizinhos.
- **Personagem com AO assado na pose T:** a axila escura aparece com o braço aberto. Reduza ali.

## Skills vizinhas

`soft-shadows` cuida da luz direta. `light-baking` calcula tudo antes, para cenário fixo. `pbr-textures` mostra onde o AO mora no ORM.
