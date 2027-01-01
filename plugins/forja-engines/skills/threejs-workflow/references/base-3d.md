# Ponto de partida de jogo 3D no navegador

**Prova:** executado no Chromium 159 com three.js 0.188 e Vite 8.4.6, em 01/01/2027, por `testes/navegador.mjs`, que vai junto na cópia: teclado, dois dedos, som preso até o primeiro toque, celular que gira, troca de qualidade, contexto WebGL perdido e recorde. O desenho foi por software: quadros por segundo em aparelho de verdade ninguém mediu.

Um jogo pequeno e completo, com as peças que cada skill mostra isoladas já montadas na ordem certa: céu por código, sombra que segue o herói, névoa, brilho, três níveis de qualidade, pausa, som, recorde, teclado e toque. Nenhuma imagem ou modelo. Copie, troque a regra e depois a arte.

![O jogo da base no computador, deitado, e no celular, em pé, no nível alto](../assets/base-3d.jpg)

## Comece assim

```bash
cp -r <pasta desta skill>/assets/base-3d ../meu-jogo && cd ../meu-jogo
npm install && npx playwright install chromium
npm run dev                                          # e abra o endereço que aparecer
npm run teste                                        # 200 partidas em Node, o build e o jogo no Chromium. Olhe as fotos em capturas/
```

Troque "Meu jogo" em `index.html` e `'meu-jogo'` em `src/principal.js` (é a chave do save) e em `package.json`. No git, ignore `node_modules`, `dist`, `dist-teste` e `capturas`.

## Que skill mexe em que arquivo

| Você quer mudar | Skill | Arquivo |
|---|---|---|
| a regra, os inimigos, o personagem | `genre-recipes`, `character-controller`, `vehicle-handling`, `enemy-ai` | `src/sim/jogo.js`, sem importar o three.js, e o robô de `testes/regras.mjs` |
| forma: herói, chão, cenário | `high-poly-hero`, `procedural-instancing`, `procedural-generation` | `src/visual/mundo.js`: `heroi()`, `ilha()` e `espalhar()` |
| modelo de arquivo e animação | `asset-pipeline-3d`, `mesh-quantization` (o loader), `character-animation` | `mundo.js`; carregue em `principal.js`, antes de `telas.ir('titulo')` |
| superfície | `procedural-noise`, `normal-maps`, `roughness-maps`, `pbr-textures`, `clear-coat`, `subsurface-scattering` | `src/visual/material.js`: uma parte nova em `enxertar()` |
| hora do dia, céu | `hdri-sky` | `src/visual/ceu.js`: `SOL`, `COR_DO_SOL`, `HORIZONTE` e `CEU`. Céu, luz, névoa e sombra mudam juntos |
| sombra | `soft-shadows` | `ceu.js`: `sombra()` e `seguir()`; mapa e metros, em `QUALIDADES` |
| névoa e facho de luz | `volumetric-light` | névoa em `ceu.js`: a cor sai de `HORIZONTE`, e a densidade, por metro, de `scene.fog`. Para afinar com a altura, chame `nevoaPorAltura` no fim do `constructor` de `Ceu`. Facho de malha em `mundo.js`, com metade da `forca` no nível sem passes |
| espelho, poça | `planar-reflections` | `mundo.js`. O que o espelho não desenha vai para outra camada (`layers`) |
| brilho | `emissive-bloom` | força e limite em `src/visual/imagem.js`; `emissiveIntensity` em `mundo.js` |
| borrão de movimento, oclusão | `motion-blur`, `ambient-occlusion` | `imagem.js`, no lugar marcado com 1, com `depthTexture` no alvo |
| curva de luz; cor final | `tone-mapping`; `color-grading` | `imagem.js`: o `constructor`; o lugar marcado com 2 |
| câmera | `camera-systems` | `src/visual/cena.js`: `RECUO`, `LARGURA` e `quadro()` |
| faísca, tremor, clarão | `particles`, `game-feel` | `mundo.js`: `sentir()`, que recebe cada evento da regra |
| som e música | `audio-synthesis`, `adaptive-music`, `sound-mix` | `src/som.js`; o nome do evento é o nome do efeito |
| botões e controle | `input-handling` | `src/entrada.js`, que devolve `{ x, y, acao }` |
| telas, textos, opções | `game-ui`, `hud-ux`, `localization`, `accessibility` | `index.html`, `src/estilo.css`, `src/telas.js` |
| o que fica salvo | `save-system` | os campos da `Guarda`, em `principal.js` |
| quadros por segundo | `performance-triage` | `QUALIDADES`, em `imagem.js`; a escolha automática está em `src/qualidade.js` |
| publicar | `web-publish`, `tree-shaking` | `vite.config.js` |

`src/principal.js` liga as partes, e `src/laco.js` é o passo fixo. Raramente mudam.

**Unidades:** metros, segundos e y para cima. A ilha tem 14 m de raio, o herói anda a 6 m/s e pula 1,2 m. `LARGURA` diz quantos metros cabem de lado a lado, com o celular em pé ou deitado.

## A ordem para trocar o jogo

1. **A regra,** em `jogo.js`, com `ax`, `ay` e `az` guardando a posição do passo anterior. Faça `npm run regras` passar. O desenho pode ficar feio: jogue até ser divertido.
2. **As formas,** em `mundo.js`, que só lê o estado. Peça que nasce e some durante a partida é criada na carga e escondida, como as pedras.
3. **Céu e sol,** e só depois material, brilho e cor: a luz muda tudo o que vem depois dela (`visual-upgrade-ladder`).
4. **Os níveis.** Todo enfeite novo entra em `QUALIDADES`, com quanto dele aparece em cada um. Depois rode `npm run teste`: o caso "não deixa sobra na placa" acusa o que faltou soltar.

## Os passes, na ordem (testado em `imagem.js`)

```js assets/base-3d/src/visual/imagem.js#cadeia
export class Imagem {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, composer: null });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95; // com passes, quem aplica é o OutputPass, que lê estes mesmos campos
  }
  /** Troca de nível: solta tudo do anterior e monta a cadeia do novo. */
  usar(q) {
    this.soltar(); this.pixels = q.pixels; this.milhoes = q.milhoes;
    if (!q.passes) return;                                       // no leve, o three.js desenha direto na tela e aplica a curva sozinho
    const { renderer, scene, camera } = this, alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: q.amostras }); // half float: o bloom precisa do que passa de 1
    const c = this.composer = new EffectComposer(renderer, alvo);
    c.addPass(new RenderPass(scene, camera));
    // 1. Aqui entra o que lê a cena ainda em HDR: borrão de movimento, oclusão, névoa volumétrica. Quem lê a profundidade pede mais um campo no alvo acima: depthTexture: new THREE.DepthTexture(1, 1)
    c.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.4, 0.25, 1.7)); // força, raio e limite: só passa o que brilha mais que o branco ao sol, que aqui chega a 1,13
    c.addPass(new OutputPass());                                 // curva de luz e sRGB
    // 2. Aqui entra o que lê a cor já pronta: LUT, grão, vinheta.
    c.passes.at(-1).needsSwap = false;                           // o último vai para a tela. Trocar os alvos depois dele criaria um segundo alvo do tamanho da tela, à toa
  }
  soltar() {
    for (const p of this.composer?.passes ?? []) p.dispose();    // composer.dispose() solta só os alvos dele: os do bloom ficariam na placa
    this.composer?.dispose(); this.composer = null;
  }
  /** Depois de usar(), e quando a tela muda. l e a em pixels de CSS. */
  medir(l, a) {
    const densidade = Math.min(devicePixelRatio, this.pixels, Math.sqrt(this.milhoes * 1e6 / (l * a))); // sem o terceiro, o nível mais leve ainda desenharia 8,3 milhões em um monitor 4K
    this.renderer.setPixelRatio(densidade); this.renderer.setSize(l, a, false);
    this.composer?.setPixelRatio(densidade); this.composer?.setSize(l, a); // o alvo próprio acima só ganha o tamanho certo aqui
  }
  desenhar(dt) { if (this.composer) this.composer.render(dt); else this.renderer.render(this.scene, this.camera); }
}
```

Medido na cena de exemplo, a 1280 × 720, com a sombra na conta:

| Nível | Chamadas | Triângulos | Texturas na placa | O que tem |
|---|---|---|---|---|
| baixa | 16 | 28 mil | 7 | sombra de 1024, 30% do capim, sem passes. É onde o celular começa |
| média | 30 | 44 mil | 19 | com brilho, 60% do capim, até 1,5 pixel por ponto |
| alta | 30 | 66 mil | 19 | sombra de 2048, 4 amostras por pixel, até 2 pixels por ponto |

## Vários códigos no mesmo material (testado em `material.js`)

As receitas de material das skills trocam `onBeforeCompile`, e um material só tem um: a segunda apagaria a primeira. Passe todas por aqui, como partes. `clarearAgua` (`roughness-maps`) e `limitarBrilho` (`clear-coat`) guardam o que já havia, e podem ser chamadas depois:

```js assets/base-3d/src/visual/material.js#enxertar
/** Junta uma ou mais partes no material, sem perder luz, sombra e névoa.
 *  parte: { uniforms, vertice: { nome: glsl }, fragmento: { nome: glsl } }. nome é o pedaço do three.js depois do qual o código entra: common, color_fragment, roughnessmap_fragment... */
export function enxertar(material, ...partes) {
  const juntar = (shader, qual) => {
    for (const nome of new Set(partes.flatMap((p) => Object.keys(p[qual] ?? {})))) {
      if (!shader.includes(`#include <${nome}>`)) throw new Error(`${material.type} não tem o pedaço ${nome}`); // o replace falharia calado
      shader = shader.replace(`#include <${nome}>`, (pedaco) => [pedaco, ...partes.map((p) => p[qual]?.[nome] ?? '')].join('\n')); // na ordem das partes: a segunda usa o que a primeira declarou
    }
    return shader;
  };
  material.onBeforeCompile = (sh) => {
    for (const p of partes) Object.assign(sh.uniforms, p.uniforms);
    sh.vertexShader = juntar(sh.vertexShader, 'vertice'); sh.fragmentShader = juntar(sh.fragmentShader, 'fragmento');
  };
  material.customProgramCacheKey = () => JSON.stringify(partes.map((p) => [p.vertice, p.fragmento])); // sem isto, dois materiais diferentes dividiriam o mesmo shader
  return material;
}
```

Cada parte é um objeto. No exemplo, `LUGAR` declara `vLugar` e o ruído, e `RELVA` usa os dois: `enxertar(new THREE.MeshStandardMaterial(), LUGAR, RELVA)`. Para somar neve, crie a parte `NEVE` com o `color_fragment` dela e acrescente no fim.

## O que já está resolvido, e quebra se você tirar

- **Trocar a qualidade solta tudo.** Sem o `dispose()` dos passes, 4 trocas deixam 44 texturas na placa.
- **`composer.setSize()` depois de montar.** O `EffectComposer` com alvo próprio multiplica o tamanho pela densidade outra vez: em tela de 2 pixels por ponto, o brilho trabalharia com 4 vezes mais pixels.
- **`needsSwap = false` no último passe.** Sem ele, o composer alterna dois alvos do tamanho da tela, com as amostras e a profundidade de cada um, quando um basta.
- **A névoa entra antes da curva de luz.** No lugar original, o three.js a soma depois, e a mesma névoa sai com até 78 de 255 de diferença entre o nível leve e o alto. Aqui, com menos de 8.
- **O céu é repintado em `webglcontextrestored`.** O celular tira o contexto do jogo em segundo plano. O three.js refaz malha e textura sozinho, mas não o que foi pintado em um alvo.
- **A escolha da pessoa vale mais que a automática,** e o nível achado fica salvo: a próxima visita já começa nele.
- **O tempo da qualidade é o do relógio, sem corte,** e só conta com a partida andando.
- **O laço para quando o jogo dá erro,** com o motivo na tela. Erro de anúncio ou de extensão não conta.

`laco.js`, `entrada.js`, `telas.js`, `guarda.js` e `som.js` são os de `game-architecture` (`assets/web-2d`), que explica os cuidados de cada um.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node --test bancada/testes/base-3d.test.mjs`.
