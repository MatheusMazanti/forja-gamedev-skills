---
name: tree-shaking
description: Remove do build web o código que o jogo não usa, com números medidos em three.js 0.188 e as causas reais de o bundler não conseguir cortar. Use quando o JavaScript está grande, o jogo web demora a abrir, ou quando pedirem "tree shaking", "diminuir bundle", "bundle size" ou "import * é ruim".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: fonte
---

# Tree shaking

O bundler segue os `import` e deixa fora o que ninguém chama. Em jogo com three.js, o ganho existe, mas tem piso: o renderer sozinho puxa a maior parte da biblioteca. O vídeo coloca isso entre as 12 técnicas, e na conta dele a economia também foi pequena, de 48 para 46 MB.

## Quando usar

- Jogo web com JavaScript acima de uns 300 KB comprimidos.
- Uma dependência entrou inteira por causa de uma função.

**Não é esta skill:** o peso está em imagem, modelo ou som (`texture-compression`, `mesh-quantization`, `audio-synthesis`). Confira antes: em jogo, o código raramente é a maior fatia.

## Peça assim

> Analise o bundle de produção de **[projeto]** e liste os 10 maiores módulos, em KB comprimidos. Aponte o que entrou sem uso e por quê (CommonJS, efeito colateral, namespace guardado em variável). Corrija um por vez, medindo. Separe em arquivo próprio o que só é usado depois do menu. Não troque de biblioteca sem me perguntar.

## O que foi medido

Vite 8.4.6, three.js 0.188, cena mínima com um cubo, em 27/12/2026:

| Forma de importar | Minificado | gzip |
|---|---|---|
| `import { Scene, ... } from 'three'` | 534 KB | 129 KB |
| `import * as THREE` usando `THREE.Scene` | 534 KB | 129 KB |
| `import * as THREE` e `window.THREE = THREE` | 752 KB | 186 KB |
| `require('three')` (CommonJS) | 755 KB | 188 KB |
| `OrbitControls` por `three/addons/controls/...` | 557 KB | 134 KB |
| `OrbitControls` por `three/addons` (arquivo que reexporta tudo) | 557 KB | 134 KB |
| Só `Vector3`, sem renderer | 84 KB | 23 KB |

Três conclusões:

- **`import * as THREE` não atrapalha.** É um mito, desde que o objeto não escape para uma variável, `window` ou acesso por texto calculado.
- **CommonJS e namespace vazado custam 40% a mais.**
- **O piso com `WebGLRenderer` é de cerca de 130 KB comprimidos.** Abaixo disso, só com outra biblioteca.

## Como fazer

1. **Meça o build de produção**, comprimido. O modo de desenvolvimento não corta nada.
2. **Veja o mapa** com `rollup-plugin-visualizer` ou `npx source-map-explorer dist/assets/*.js`.
3. **Procure duplicatas.** Duas versões do three (`npm ls three`) dobram o tamanho e ainda quebram `instanceof`. Fixe com `resolve.dedupe: ['three']`.
4. **Elimine CommonJS.** Prefira a versão ESM da dependência.
5. **Declare `"sideEffects": false`** no `package.json` do seu pacote, listando as exceções, como CSS e arquivos que registram algo ao carregar.
6. **Divida por momento de uso.** `const { Editor } = await import('./editor.js')` costuma render mais que o tree shaking, porque tira do primeiro carregamento o que não é do primeiro minuto.
7. **Corte código de depuração** com constantes do build, como `if (import.meta.env.DEV)`.

## Verifique

- Compare o tamanho comprimido antes e depois, com o mesmo comando.
- Procure no arquivo final um texto que só existe no módulo removido. Ele não pode aparecer.
- Jogue o build de produção inteiro. Código com efeito colateral removido por engano só falha ali.
- Ponha um limite no CI: o build falha se passar do orçamento.

## Armadilhas

- **`sideEffects: false` em pacote que registra coisas ao importar** apaga o registro em silêncio.
- **Classe escolhida por texto** (`THREE[nome]`) com nome vindo de dados faz o bundler guardar tudo. Use um mapa explícito.
- **Otimizar 20 KB de código com 40 MB de textura** no mesmo build.

## Skills vizinhas

`performance-triage` mostra se vale a pena. `web-publish` cobre compressão no servidor e tela de carregamento.
