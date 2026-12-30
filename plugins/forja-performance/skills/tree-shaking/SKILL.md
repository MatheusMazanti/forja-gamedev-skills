---
name: tree-shaking
description: Remove do build web o código que o jogo não usa, com números medidos em three.js 0.188 e as causas reais de o bundler não conseguir cortar. Use quando o JavaScript está grande, o jogo web demora a abrir, ou quando pedirem "tree shaking", "diminuir bundle", "bundle size" ou "import * é ruim".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, fonte
---

# Tree shaking

O bundler segue os `import` e deixa fora o que ninguém chama. Em jogo com three.js, o ganho existe, mas tem piso: o renderer sozinho puxa a maior parte da biblioteca. O vídeo coloca isso entre as 12 técnicas, e na conta dele a economia também foi pequena, de 48 para 46 MB.

## Quando usar

- Jogo web com JavaScript acima de uns 300 KB comprimidos.
- Uma dependência entrou inteira por causa de uma função.

**Não é esta skill:** o peso está em imagem, modelo ou som (`texture-compression`, `mesh-quantization`, `audio-synthesis`). Confira antes: em jogo, o código raramente é a maior fatia.

## Peça assim

> Analise o bundle de produção de **[projeto]** com `scripts/medir_bundle.mjs --mapa` e liste os 10 maiores módulos, em KB. Aponte o que entrou sem uso e por quê (CommonJS, efeito colateral, namespace guardado em variável). Corrija um por vez, medindo. Separe em arquivo próprio o que só é usado depois do menu. Não troque de biblioteca sem me perguntar.

## O que foi medido

Cena mínima com um cubo, no [three.js 0.188](https://www.npmjs.com/package/three/v/0.188.0) e no [Vite 8.4.6](https://www.npmjs.com/package/vite/v/8.4.6), medida em 30/12/2026. Quem gera a tabela é `node scripts/medir_bundle.mjs --casos`; para outra versão, acrescente `--three <versão>`:

| Forma de importar | Minificado | gzip | Pasta dist inteira |
|---|---|---|---|
| `import { Scene, ... } from 'three'` | 534 KB | 131 KB | 534 KB |
| `import * as THREE` usando `THREE.Scene` | 534 KB | 131 KB | 534 KB |
| `import * as THREE` e `window.THREE = THREE` | 753 KB | 188 KB | 753 KB |
| `require('three')` (CommonJS) | 756 KB | 190 KB | 756 KB |
| `OrbitControls` por `three/addons/controls/...` | 557 KB | 136 KB | 557 KB |
| `OrbitControls` por `three/addons` (arquivo que reexporta tudo) | 557 KB | 136 KB | 2.457 KB |
| Só `Vector3`, sem renderer | 85 KB | 24 KB | 85 KB |

Cinco conclusões:

- **`import * as THREE` não atrapalha.** É um mito, desde que o objeto não escape. `const T = THREE`, `window.THREE`, `THREE[nome]` e `montar(THREE)` dão todos 753 KB.
- **Os exemplos das skills da Forja recebem `THREE` como primeiro parâmetro.** Ao trazer um para o jogo, apague o parâmetro e ponha `import * as THREE from 'three'` no topo do arquivo. Apague também o `THREE` das chamadas entre elas, como em `calcularPVS(THREE, ...)`. O resto do corpo não muda, e o corte volta a funcionar. Com o parâmetro, uma chamada só traz a biblioteca inteira, 58 KB a mais com gzip.
- **CommonJS e namespace vazado custam 40% a mais.**
- **Importe addon pelo caminho completo.** Por `three/addons`, o JavaScript inicial é o mesmo, mas a pasta ganha 1,9 MB de decodificadores que o jogo não pediu. Pesa em portal com limite de envio.
- **O piso com `WebGLRenderer` é de cerca de 130 KB comprimidos.** Abaixo disso, só com outra biblioteca.

## Como fazer

1. **Meça o build de produção**, comprimido. O modo de desenvolvimento não corta nada.
2. **Veja o mapa.** `node scripts/medir_bundle.mjs --mapa <pasta do projeto>` faz um build com source map em uma pasta temporária e lista os 10 maiores módulos. Para ver em gráfico:

   ```bash
   npx vite build --sourcemap hidden
   npx source-map-explorer@2.5.3 'dist/assets/*.js' --no-border-checks
   ```

   O build comum do Vite não grava source map, e sem ele a ferramenta para com "Unable to find a source map". As aspas e o `--no-border-checks` também são necessários com o Vite 8 (testado com source-map-explorer 2.5.3). `hidden` grava o mapa sem anunciá-lo no JavaScript: apague os `.map` antes de publicar.
3. **Procure duplicatas.** Duas versões do three (`npm ls three`) dobram o tamanho e ainda quebram `instanceof`. Fixe com `resolve.dedupe: ['three']`.
4. **Elimine CommonJS.** Prefira a versão ESM da dependência.
5. **Declare `"sideEffects": false`** no `package.json` do seu pacote, listando as exceções, como CSS e arquivos que registram algo ao carregar.
6. **Divida por momento de uso.** `const { Editor } = await import('./editor.js')` costuma render mais que o tree shaking, porque tira do primeiro carregamento o que não é do primeiro minuto.
7. **Corte código de depuração** com constantes do build, como `if (import.meta.env.DEV)`.

## Verifique

- Compare o tamanho com gzip antes e depois, com o mesmo comando (`--mapa` mostra os dois).
- Procure no arquivo final um texto que só existe no módulo removido. Ele não pode aparecer.
- Jogue o build de produção inteiro. Código com efeito colateral removido por engano só falha ali.
- Ponha um limite no CI: o build falha se passar do orçamento.

## Armadilhas

- **`sideEffects: false` em pacote que registra coisas ao importar** apaga o registro em silêncio: no Vite 8, o build termina sem aviso e a lista de inimigos chega vazia ao jogo. Liste esses arquivos no lugar do `false`, como manda o [guia do webpack](https://github.com/webpack/webpack.js.org/blob/main/src/content/guides/tree-shaking.mdx), aberto em 30/12/2026.
- **Classe escolhida por texto** (`THREE[nome]`) com nome vindo de dados faz o bundler guardar tudo. Use um mapa explícito.
- **Otimizar 20 KB de código com 40 MB de textura** no mesmo build.

## Skills vizinhas

`performance-triage` mostra se vale a pena. `web-publish` cobre compressão no servidor e tela de carregamento.
