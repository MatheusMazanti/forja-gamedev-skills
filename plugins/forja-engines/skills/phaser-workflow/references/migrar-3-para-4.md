# Do Phaser 3 para o 4

**Prova:** as duas primeiras tabelas foram executadas à mão no Chromium em 30/12/2026: a coluna do 3 no 3.90.0, e as outras no 4.3.0. O resto vem do guia e das notas oficiais, com link.

## Migrar ou ficar

- **Fique no 3.90.0** se o jogo está perto de sair, ou se depende de pipeline ou shader próprio: essa parte é reescrita. É a última versão da linha 3 no npm, de 23/05/2025.
- **Migre** se o jogo ainda vai longe ou precisa dos filtros. O preço é o tamanho: um jogo vazio com o Vite sai com 1,55 MB (407 kB em gzip) no 4.3.0, contra 1,19 MB (314 kB) no 3.90.0.

## A ordem

1. Suba primeiro para o 3.90.0, confira o jogo e faça commit. Guarde capturas das telas principais.
2. Rode `node scripts/conferir_phaser.mjs pasta/do/projeto --migrar`, ainda no 3. Ele lista as linhas a mudar que reconhece. Para o que não está nas tabelas abaixo, abra `node_modules/phaser/skills/v3-to-v4-migration/SKILL.md`, que vem no pacote do 4.
3. Instale o 4.3.0. Evite o 4.0.0: nele, `import Phaser from 'phaser'` não compila no Vite, porque falta a exportação padrão. Do 4.1 em diante, funciona.
4. Conserte o que dá erro. Em TypeScript, `npx tsc --noEmit` acha quase tudo que sumiu; não acha `TAU`, `children.entries.length`, `setMask` nem a falta de `render()`.
5. Procure uma por uma as linhas da segunda tabela: nenhuma dá erro.
6. Compare as telas com as capturas do passo 1.

## Para com erro no 4

| No 3 | No 4 |
|---|---|
| `obj.preFX.addGlow()`, `obj.postFX.addGlow()` | `obj.enableFilters()`, e depois `obj.filters.internal.addGlow()` (era `preFX`) ou `obj.filters.external.addGlow()` (era `postFX`) |
| `camera.postFX.addVignette()` | `camera.filters.external.addVignette()`, sem `enableFilters()` |
| `addBloom()`, `addShine()` | `Phaser.Actions.AddEffectBloom(alvo)`, `Phaser.Actions.AddEffectShine(alvo)`. O alvo pode ser a câmera |
| `addCircle()` | `Phaser.Actions.AddMaskShape(obj, { useInternal: true })`, sem a borda colorida do 3. Sem `useInternal`, o círculo sai do tamanho da tela, e o objeto aparece inteiro |
| `addGradient()` | `this.add.gradient()`: virou um objeto da cena |
| `addReveal(largura, direcao, eixo)` | `addWipe(largura, direcao, eixo, 1)` |
| `addColorMatrix().sepia()`, e as outras cores prontas | `addColorMatrix().colorMatrix.sepia()` |
| `obj.setPipeline('Light2D')` | `obj.setLighting(true)`; `this.lights.enable()` continua |
| `new BitmapMask()`, `obj.createBitmapMask()` | `obj.enableFilters()`, e depois `obj.filters.external.addMask(objetoDaMascara)`, que corta no mesmo lugar. `filters.internal.addMask(chave)` ignora a posição e estica a máscara no objeto inteiro |
| `obj.setTintFill(cor).setScale(2)` | `obj.setTint(cor).setTintMode(Phaser.TintModes.FILL)`. Sozinho, sem nada encadeado, o `setTintFill` só escreve no console |
| `new Phaser.Geom.Point(x, y)` | `new Phaser.Math.Vector2(x, y)` |
| `new Phaser.Structs.Set()` | `new Set()` |
| `group.children.iterate(f)`, `.each(f)`, `.contains(x)` | `group.getChildren().forEach(f)`, `group.contains(x)` |
| `this.add.mesh()`, `this.add.plane()`, `this.load.obj()` | `this.add.mesh2d()`, do 4.2 em diante, e só em 2D. Os índices vêm de quatro em quatro: `a, b, c, 0` |
| `this.textures.generate()` | `graphics.generateTexture()` |
| `rt.beginDraw()`, `batchDraw()`, `endDraw()`, `drawFrame()` | `rt.draw()` ou `rt.stamp()`, e `rt.render()` no fim |
| `grid.setOutlineStyle()` | `grid.setStrokeStyle()` |
| `import 'phaser/dist/phaser-arcade-physics.min.js'` | `import Phaser from 'phaser'`: o pacote só abre a entrada principal |

## Segue sem erro e errado no 4

| No 3 | O que acontece no 4 | Troque por |
|---|---|---|
| `for (i = 0; i < group.children.entries.length; i++)` | `length` é 0, e o laço não roda. Vale para `physics.world.bodies.entries` | `group.getChildren()` |
| `Phaser.Math.TAU` | valia 90°, e passou a valer 360° | `Phaser.Math.PI_OVER_2` |
| `Phaser.Math.PI2` | `undefined`: a posição vira `NaN`, e o objeto some | `Phaser.Math.TAU` |
| `addGlow(cor, fora, dentro, true)` | `escala` entrou antes de `knockout`: o `true` vira escala, e o objeto aparece | `addGlow(cor, fora, dentro, 1, true)`. E `quality` passou de 0.1 para 10 |
| `obj.tintFill = true` | nada: a cor volta a multiplicar | `obj.setTintMode(Phaser.TintModes.FILL)` |
| `obj.setMask(g.createGeometryMask())` | aviso no console, e o objeto aparece inteiro | `obj.enableFilters()`, e depois `obj.filters.external.addMask(g)` |
| `rt.draw(obj)` | a textura fica vazia | acrescente `rt.render()` |
| `rt.draw('chave', x, y)` | desenha com o **centro** em `x, y`; no 3, era o canto | `rt.stamp('chave', null, x, y, { originX: 0, originY: 0 })` |

A última linha não está no guia oficial.

## Também muda, pelo guia

Não executado aqui; confirme no seu jogo.

- `this.add.shader()` recebe um objeto de configuração no lugar da chave, e `this.load.glsl()` perdeu o tipo.
- Textura comprimida aparece de cabeça para baixo: exporte de novo com o Y invertido.
- Plugin do Spine que vinha no repositório do Phaser não acompanhou. Use o da Esoteric Software.

Fontes: [guia de migração](https://github.com/phaserjs/phaser/blob/v4.3.0/changelog/v4/4.0/MIGRATION-GUIDE.md) e [notas do 4.3.0](https://github.com/phaserjs/phaser/blob/v4.3.0/changelog/v4/4.3/CHANGELOG-v4.3.0.md), abertos em 30/12/2026.

## De 4.0, 4.1 ou 4.2 para 4.3

As notas do 4.3.0 marcam como mudança de comportamento:

- **Matter:** o limite de repouso caiu de 4 para 2. Bola e caixa quicam mais; meça de novo o que você ajustou.
- **Câmera que segue com `lerp`:** agora anda igual em qualquer FPS. Quem ajustou em tela de 120 Hz vê a câmera mais lenta.
- **`fps.limit`:** o jogo não corre mais rápido que o relógio. Quem ajustou com limite ligado sente tudo mais lento.
- **Carregamento:** 5 tentativas no lugar de 2, com espera crescente. Sem rede, `loaderror` leva 3 s para chegar.
- **Formas e contornos:** cantos de linha saem em ponta. `render: { sdfShapes: false }` volta ao desenho antigo.

## Onde o texto que vem no pacote não bate com o código

- A skill `v3-to-v4-migration` diz que `roundPixels` era `true` no 3. Isso vale do 3.70 até antes do 3.85; no 3.90.0, já é `false`, como no 4.
- A skill `game-setup-and-config` diz que `Phaser.Core.Events.CONTEXT_LOST` nunca é emitido. No 4.3.0, é.
