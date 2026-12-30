---
name: threejs-workflow
description: Mostra como um agente estrutura, roda e confere jogos three.js no navegador, com a API da versão instalada, laço de passo fixo, descarte de memória e captura por Playwright. Use em projeto com "three", React Three Fiber ou jogo WebGL, com tela preta, import quebrado, memória crescendo ou exemplo antigo que não funciona.
metadata:
  forja-origem: complementar
  forja-verificacao: fonte
---

# Three.js workflow

three.js é biblioteca de desenho, não engine: física, som, input e estados ficam por sua conta. Em troca, tudo é código que o agente lê, roda e fotografa. O maior risco é a versão, porque a biblioteca muda todo mês e a memória do agente é de um ano atrás.

## Quando usar

- Jogo 3D que precisa abrir por link.
- Qualquer código que importe `three`.

**Não é esta skill:** jogo 2D no navegador (`phaser-workflow`); técnica visual específica (as skills de `forja-materiais`, `forja-iluminacao` e `forja-efeitos` têm código testado na 0.188).

## Peça assim

> Crie **[uma arena 3D]** com three.js **[0.188]** e Vite. Separe simulação (`src/sim`, sem importar three) de desenho (`src/visual`). Física em passo fixo de 60 Hz com interpolação. Antes de importar algo de `three/addons`, confira que o arquivo existe em `node_modules/three/examples/jsm`. Rode, capture a tela e me mostre `renderer.info`.

## Como fazer

1. **Leia a versão instalada**, não a lembrada:

```bash
grep '"version"' node_modules/three/package.json
ls node_modules/three/examples/jsm/postprocessing   # o que existe de verdade
```

2. **Escolha o renderer.** `WebGLRenderer` roda em tudo e usa GLSL. `WebGPURenderer` (`three/webgpu`) usa TSL, e é onde os efeitos novos chegam (GTAO, SSR, SSGI). Os dois não misturam shaders nem passes. Decida no começo.
3. **Separe simulação e desenho.** A simulação roda em Node, sem navegador, e o teste fica instantâneo.
4. **Passo fixo com acumulador** (`fixed-timestep`). `setAnimationLoop` entrega o tempo do monitor, que varia.
5. **Descarte o que sai.** `scene.remove` não libera memória: chame `geometry.dispose()`, `material.dispose()` e `texture.dispose()`.
6. **Limite a densidade de pixels:** `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`.
7. **Trate redimensionar, perder o foco e perder o contexto WebGL.**

## O que mudou e quebra exemplo antigo (conferido na 0.188)

| Exemplo antigo | Hoje |
|---|---|
| `PCFSoftShadowMap` | removido; `PCFShadowMap` já é suave |
| `SSAOPass`, `SAOPass`, `GTAOPass` | fora dos addons do WebGL; AO só em TSL ou passe próprio |
| `RGBELoader` | `HDRLoader` |
| `examples/js/...` e `THREE.OrbitControls` | `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'` |
| `outputEncoding = sRGBEncoding` | `outputColorSpace = SRGBColorSpace`, já é o padrão |
| `useLegacyLights` | removido; intensidades físicas |
| cascatas de sombra com `CSM` | `SunLight` (`three/addons/lights/SunLight.js`) traz pronto |

Lido no [pacote do npm](https://www.npmjs.com/package/three/v/0.188.0) e no [guia de migração](https://github.com/mrdoob/three.js/wiki/Migration-Guide), abertos em 30/12/2026. O guia lista o que mudou em cada versão: leia os itens entre a do exemplo e a sua.

## Capturar sem abrir janela

Com o jogo aberto em `npx vite`, rode `node captura.mjs http://localhost:5173 captura.png`:

```js bancada
// captura.mjs
import { chromium } from 'playwright';
const [url, arquivo] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => console.log(m.type(), m.text())); // erro de shader aparece aqui
p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(url);
await p.waitForFunction(() => window.__jogo, null, { timeout: 15000 }); // o goto não espera o modelo que ainda carrega
await p.evaluate(() => window.__jogo.avancar(120)); // 2 s de jogo, pelo gancho de agent-build-loop
await p.screenshot({ path: arquivo });
await b.close();
```

Conferido aqui com Playwright 1.66, Vite 8.4.6 e uma cena com um cubo que anda: a captura mostra o cubo 2 s à frente, inclusive quando a cena demora 0,8 s para carregar, e um shader com erro imprime `THREE.WebGLProgram: Shader Error` no terminal. Sem o gancho, a espera estoura em 15 s em vez de fotografar o jogo parado.

As duas opções do `launch` pedem o desenho por software. Ele serve para ver a imagem, não para medir FPS. Em máquina sem placa de vídeo, o Chromium já faz isso sozinho.

## Verifique

- Nenhum erro ou aviso no console, inclusive de shader.
- Troque de fase 10 vezes: `renderer.info.memory` volta ao mesmo valor.
- Com a janela a 144 Hz e a 30 Hz, o personagem anda à mesma velocidade.
- O build de produção funciona fora da raiz do domínio (`base: './'` no Vite).

## Armadilhas

- **Tela preta:** sem luz, câmera dentro do objeto, ou canvas com altura zero. Troque o material por `MeshNormalMaterial` para separar luz de geometria.
- **Alocar no laço:** `new Vector3()` a cada quadro gera lixo. Reaproveite.
- **Duas cópias do three** no bundle quebram `instanceof`. Veja `tree-shaking`.
- **React Three Fiber:** nunca use `setState` por quadro; mude o objeto em `useFrame`.

## Skills vizinhas

`web-publish` leva ao ar. `automated-playtest` testa. `performance-triage` mede no aparelho real.
