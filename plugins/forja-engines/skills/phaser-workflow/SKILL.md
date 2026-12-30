---
name: phaser-workflow
description: Monta, conserta e prova jogos 2D em Phaser 4 ou 3, do projeto com Vite à troca de cena, ao celular e ao build. Use em projeto com "phaser", ou quando exemplo de Phaser 3 não roda no 4, a fase reiniciada conta tudo em dobro, a imagem vira quadrado preto de risco verde ou o HUD fica na tela do menu.
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte
---

# Phaser workflow

O Phaser 4 saiu em abril de 2026, e quase todo exemplo da internet é do 3. A maior parte do código roda igual nos dois. O perigo é o que falha sem erro: ouvinte que se multiplica a cada fase, arquivo que não chegou, segundo dedo ignorado, máscara que não corta.

## Quando usar

- Projeto com `phaser` no `package.json`, ou `phaser.min.js` no HTML.
- Jogo 2D novo para o navegador, celular incluído.

**Não é esta skill:** jogo 3D no navegador (`threejs-workflow`); decidir se é Phaser (`engine-choice`); subir para um portal (`web-publish`); desenhar os sprites (`pixel-art`).

## Peça assim

> Crie **[um jogo de plataforma]** em Phaser **[4.3.0]** a partir de `assets/modelo` desta skill. As regras ficam em `src/sim`, sem importar o Phaser, em passo fixo de 60 Hz. Cenas: carregar, jogo, HUD e pausa. Tela base de **[320×180]**, em escala inteira, com teclado, controle e toque com **[2]** dedos. Todo ouvinte fora de `this.input`, de `this.load` e dos objetos da cena passa por `ligar()`. Antes de usar um método, leia a skill do assunto em `node_modules/phaser/skills`. Prove com `npm run teste` e me mostre a captura.

## Como fazer

1. **Leia a versão instalada, e a documentação dela.** Do 4.0 em diante, o pacote traz uma pasta de instruções para agentes por assunto, escrita para aquela versão. Elas dão a API; esta skill dá a ordem, o modelo e a prova.

```bash
grep '"version"' node_modules/phaser/package.json
ls node_modules/phaser/skills                       # scenes, tilemaps, physics-arcade, input-keyboard-mouse-touch...
node scripts/conferir_phaser.mjs pasta/do/projeto   # API da versão errada, ouvinte que vaza, ajuste que falha calado
```

   Vindo do 3, abra [references/migrar-3-para-4.md](references/migrar-3-para-4.md) e rode o script com `--migrar`.

2. **Projeto novo? Copie [assets/modelo](assets/modelo).** É um jogo pequeno que já passa em tudo que esta página cobra. Depois de `npm install` e `npx playwright install chromium`, rode `npm run dev` ou `npm run teste`.

```text
index.html, vite.config.js, package.json
public/fase.json, blocos.svg   mapa do Tiled e desenho dos blocos
src/main.js                    configuração do jogo e gancho de teste
src/ponte.mjs                  ligar, faltantes, contarSobras e zoomInteiro, os blocos abaixo
src/entrada.js                 teclado, controle e toque viram { dir, pulo }
src/sim/partida.mjs            regras, sem Phaser: roda no Node
src/cenas/                     carregar.js, jogo.js, hud.js, pausa.js
testes/navegador.mjs           abre o build no Chromium e joga
```

3. **Tire as regras das cenas.** A cena lê a entrada, chama `passo()` em fatias de 1/60 s e desenha entre o passo anterior e o atual (`fixed-timestep`). Com `fps: { smoothStep: false }`, o `delta` é o tempo real. No padrão, o Phaser corta o `delta` nos primeiros 120 quadros e a cada volta do foco: a 20 FPS, 3 s viram 1 s.
4. **Prepare o `create` para rodar muitas vezes.** O `constructor` roda uma vez; `init` e `create`, a cada `start` e `restart`. Vida, pontos e listas nascem neles. `restart()` sem dados repete os dados antigos: para limpar, passe `{}`.
5. **Ligue ouvintes com `ligar()`** e feche as cenas que você abriu. `start` e `restart` param só a cena que chama. O HUD aberto com `launch` precisa de `this.events.once('shutdown', () => this.scene.stop('Hud'))`.
6. **Confira o que chegou** antes de sair da cena de carregamento. O `create` roda mesmo com arquivo faltando. `faltantes()` cobre imagem, som e JSON. Três casos passam por ela:
   - Som em formato que o aparelho não toca nem entra na fila. Confira `this.cache.audio.exists(chave)`.
   - Fonte que falhou conta como carregada, e `document.fonts.check()` diz `true`. Confira `[...document.fonts].some((f) => f.family === chave)`.
   - `load.pack` ou `load.animation` que recebe uma página no lugar do JSON trava a carga, e o `create` nunca roda. O modelo avisa depois de 20 s sem chegar nada.
7. **Escolha a física:**

| Seu jogo | Use |
|---|---|
| Caixa e círculo sem giro: plataforma, nave, visto de cima | Arcade |
| Pilha, rampa, junta, corpo que gira | Matter |
| Replay, bot, rede ou milhares de partidas de teste | regra própria em `src/sim`, como no modelo (`character-controller` tem o pulo pronto) |

   Medido: uma pilha de 8 caixas, com 112 px, fica com 48 px no Arcade e 107 px no Matter, depois de 5 s.

8. **No Tiled,** embuta o tileset no mapa, desmarque *Infinite*, escolha *Layer Data Format* = CSV e marque o bloco sólido com uma propriedade `colide`. Nome de camada ou tileset errado, até na maiúscula, devolve `null` com aviso. Para ler o mapa fora do Phaser, use `lerTiled()` de `src/sim/partida.mjs`.
9. **Prove** com `npm run teste` e olhe `dist-teste/jogo.png` e `celular.png`.

## Código

As quatro funções estão em `src/ponte.mjs` do modelo e servem para o Phaser 3 e o 4. Os trechos foram executados pelo autoteste do script, com um emissor de eventos de mentira, e no Phaser, pelo teste do modelo.

```js assets/modelo/src/ponte.mjs#ligar
/** Ouvinte que morre com a cena. Use em todo emissor que vive mais do que ela:
 *  registry.events, scale, game.events, sound, outra cena, o seu EventBus e o próprio this.events. */
export function ligar(cena, emissor, evento, funcao) {
  emissor.on(evento, funcao, cena);
  cena.events.once('shutdown', () => emissor.off(evento, funcao, cena));
}
```

```js assets/modelo/src/ponte.mjs#faltantes
/** Chame antes do primeiro this.load. No create, o que sobrou no Set não chegou, ou não virou imagem, som nem JSON:
 *  cobre o 404, a rede e o servidor que devolve uma página no lugar. Fonte, texto e som em formato que o aparelho não toca passam. */
export function faltantes(load) {
  const faltam = new Set();
  load.on('addfile', (chave, tipo) => faltam.add(`${tipo} ${chave}`));
  load.on('filecomplete', (chave, tipo) => faltam.delete(`${tipo} ${chave}`));
  return faltam;
}
```

```js assets/modelo/src/ponte.mjs#contar
/** O que não some com a cena. Conte, reinicie a cena 10 vezes, conte de novo: tem de dar igual. Não vê setInterval nem lista que o create não zera. */
export function contarSobras(game) {
  const ouvintes = (e) => e.eventNames().reduce((n, nome) => n + e.listenerCount(nome), 0);
  const conta = { imagens: game.textures.getTextureKeys().length, sons: game.sound.sounds.length };
  const emissores = { game: game.events, scale: game.scale, registry: game.registry.events, sound: game.sound, anims: game.anims, textures: game.textures };
  for (const cena of game.scene.scenes) emissores[`cena ${cena.sys.settings.key}`] = cena.events;
  for (const [nome, emissor] of Object.entries(emissores)) conta[nome] = ouvintes(emissor);
  return conta;
}
```

```js assets/modelo/src/ponte.mjs#zoom
/** O zoom para Phaser.Scale.NONE em que cada pixel do jogo ocupa um número inteiro de pixels do aparelho.
 *  caixa: getBoundingClientRect() do pai do canvas. densidade: devicePixelRatio. */
export function zoomInteiro(caixa, largura, altura, densidade) {
  const vezes = Math.floor(Math.min(caixa.width / largura, caixa.height / altura) * densidade + 0.001); // a folga cobre a última casa da conta: sem ela, 2,9999 vira 2
  return Math.max(vezes, 1) / densidade;
}
```

Na troca de cena, limpam-se sozinhos `this.input`, `this.load`, `this.time`, `this.tweens`, `this.physics.world`, as câmeras e os objetos da tela. O resto fica, até o que parece da cena: `this.data.events` é o próprio `this.events`, e `this.textures` é do jogo inteiro.

## Tela e pixel art

Medido em um jogo de 320×180 com um xadrez de 1 px, contando os pixels da captura. A área do iPhone 14 é a do Playwright 1.66, e a porcentagem é quanto da tela o jogo ocupa:

| Configuração | Janela de 800×600 | iPhone deitado, com a barra do Safari: 750×340, densidade 3 | Windows a 150%: 1280×595, densidade 1,5 |
|---|---|---|---|
| `Scale.FIT` | borrado: nenhuma cor original | borrado | borrado |
| `FIT` com `pixelArt: true` | nítido, com pixels de 2 e de 3 px misturados | de 5 e de 6 | de 4 e de 5 |
| o mesmo, com `snap` e `min` iguais ao tamanho do jogo | todos com 2 px, 48% | todos com 3, mas só **23%** | de 4 e de 5 |
| `pixelArt` e `Scale.NONE` com `zoomInteiro()` | todos com 2 px, 48% | todos com 5, 63% | todos com 4, 54% |

- **Pixel art usa a última linha,** pronta em `main.js`. `snap` conta em pixel de CSS, e não em pixel do aparelho: por isso o jogo encolhe no celular e entorta no Windows. Na última linha, sobra no máximo uma coluna 1 px mais fina, na borda. O `resize` precisa refazer a conta: o Phaser só usa o `zoom` do começo.
- Arte que não é pixel: só `FIT`, com o jogo no tamanho da maior tela que importa, como 1280×720.
- Sprite que gira ou aumenta em escala quebrada: `smoothPixelArt: true`, só no 4, com o jogo em resolução alta.
- `type: Phaser.WEBGL`, e não `AUTO`. Sem WebGL, `AUTO` cai no Canvas calado: `enableFilters()` deixa `filters` em `null`, e o jogo quebra só naquele aparelho. Mostre uma mensagem, como em `main.js`.
- Tela cheia só no `pointerup`: no toque, o navegador recusa no `pointerdown`. No iPhone, `this.scale.fullscreen.available` é falso.

## Sintoma, causa e conserto

Medido no 4.3.0. No 3.90.0, os defeitos são os mesmos.

| O que se vê | Causa | Conserto |
|---|---|---|
| Uma moeda conta 11 vezes depois de 10 mortes | ouvinte em `registry.events`, `scale`, `game.events`, `this.events`, em outra cena ou no EventBus do projeto | `ligar()` |
| Ao reiniciar, os inimigos dobram, ou dá `Cannot read properties of undefined` no `update` | `setInterval` ou `setTimeout`, que o Phaser não para: 3 recomeços, 4 vezes mais inimigos. Inimigo com `scene.events.on('update')`, que segue chamado depois de destruído. Lista criada no campo da classe ou no `constructor`, que rodam uma vez só | `this.time.addEvent` e `delayedCall`; `scene.events.off` no `'destroy'` do inimigo; lista criada no `create` |
| HUD em cima do menu | `start` não para as cenas abertas com `launch` | `stop` no `shutdown` |
| HUD recomeça do zero | `launch` em cena aberta a reinicia | teste `this.scene.isActive('Hud')` antes |
| Quadrado preto de risco verde | o arquivo não chegou. Com o Vite no padrão, o que falta volta como `index.html` com 200: `loaderror` não dispara, e o `complete` diz 0 falhas | `faltantes()`, e `appType: 'mpa'` no `vite.config.js`, que devolve 404 |
| Pulo que não sai | `JustDown` perde o toque que cabe entre dois quadros: de 20 toques de 30 ms a 20 FPS, leu 11 ou 12 | `tecla.on('down')`, e gaste o aperto no passo: 20 de 20 |
| O botão não responde com o outro polegar na tela | o padrão aceita um dedo | `input: { activePointers: 3 }` |
| O herói anda sozinho depois da pausa | o dedo soltou o botão em cima da tela de pausa, e o HUD não viu | leia a cada passo onde estão os dedos, como em `hud.js`, sem guardar "apertado" |
| Jogo pequeno no celular | `snap` do tamanho do jogo | `zoomInteiro()` |
| Mudo só no iPhone, ou `Audio key not found` no `play` | som só em `.ogg`, que o iPhone toca do iOS 18.4 em diante. O Phaser só avisa no console, e o `play` lança um erro no meio do `update` | uma lista: `this.load.audio('x', ['x.ogg', 'x.m4a'])` |
| Vários sons juntos no primeiro toque | antes dele, `play` devolve `true` e fica na fila | `if (!this.sound.locked)` nos efeitos; a música pode ficar na fila |
| Personagem atravessa o chão em queda longa | o Arcade perde o bloco acima de `tileBias` × 60 px/s, ou 960 no padrão. A 1.200 px/s, 10 de 40 quedas passaram | `setMaxVelocity()`, ou `tileBias` maior que o passo da queda |
| Tiro invisível acerta | `killAndHide` deixa o corpo ligado | `disableBody(true, true)`, e `enableBody` ao reusar |
| A piscina entrega sempre o mesmo objeto | `get()` não ativa o que reaproveita | `setActive(true).setVisible(true)` |
| Treme em tela de 144 Hz | o Arcade anda a 60 passos sem interpolar: em 58% dos quadros nada se mexe | regra própria interpolada, ou `arcade: { fps: 120 }`, que baixa para 17% |

## Provar

O teste do modelo prende o relógio do navegador com `page.clock.install()`, antes do `goto`, e avança com `page.clock.runFor(1000)`. Um segundo de jogo passa em décimos de segundo e dá quase o mesmo resultado em qualquer máquina. Quatro cuidados que ele já toma:

- **Não avance chamando `game.step()`.** Os tweens leem `Date.now()`: em 60 passos seguidos, a física andou 1 s, e o tween, cerca de 0,1 s.
- **`page.evaluate` conta como gesto da pessoa.** Jogo criado por ali nasce com o som solto, e o defeito do celular não aparece. Abra pelo `goto`, com `--autoplay-policy=document-user-activation-required`.
- **`page.evaluate` não pode devolver objeto do Phaser.** `() => cena.scene.restart()` devolve a cena, e o Playwright copia o jogo inteiro: 5 a 8 s por chamada, sem erro nenhum. Ponha chaves: `() => { cena.scene.restart(); }`.
- **Confira o renderer:** `game.renderer.type` vale 2 no WebGL. No Canvas, o teste passaria sem filtro nenhum na tela.

O build leva o Phaser inteiro: 1,55 MB, ou 407 kB em gzip, com o jogo vazio. O aviso do Vite sobre isso é esperado.

## O que foi executado aqui

O teste do repositório monta o modelo no Phaser 4.3.0, joga no Chromium, desfaz os cuidados um a um para ver se ele reprova, e mede `tileBias`, `killAndHide`, o corte do `delta`, o arquivo trocado por página e o que falha calado na migração. O resto foi medido à mão em 30/12/2026, também no 3.90.0, com Vite 8.4.6 e Playwright 1.66. Não testamos em celular de verdade, em Safari nem em Firefox. O que esta página diz do iPhone e da tela cheia no toque vem da [skill de escala do pacote](https://github.com/phaserjs/phaser/blob/v4.3.0/skills/scale-and-responsive/SKILL.md), lida em 30/12/2026. O que ela diz do `.ogg` vem das [notas do Safari 18.4](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes), abertas em 30/12/2026.

## Verifique

- `npm run teste` termina com `tudo certo`. Apague a linha do `once('shutdown')` em `ligar()`: ele reprova e diz quais emissores cresceram.
- `node scripts/conferir_phaser.mjs pasta/do/projeto` sai sem ERRO. Leia também os AVISOS: ele lê o texto do código e não roda o jogo.
- Renomeie uma imagem em `public/`: a tela diz o tipo e a chave do que faltou, no `npm run dev` e no build.
- Com dois dedos em um celular de verdade: um anda enquanto o outro pula, e o som sai.
- `npx vite build`, e abra a pasta `dist` dentro de outra pasta: nenhum 404. Os detalhes estão em `web-publish`.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs phaser-workflow` e `node --test bancada/testes/phaser.test.mjs`.

## Armadilhas

- **`this.scene.start('X')` não age na hora.** Vale no próximo passo, e o resto da função ainda roda. Ponha um `return` depois.
- **Duas colisões no mesmo mapa.** O modelo desenha com o Phaser e colide com a regra própria, a partir do mesmo JSON. Se passar para o Arcade, tire a colisão de `src/sim`.
- **Texto do Phaser em jogo de 320×180** sai com poucos pixels por letra. Use fonte bitmap, ou HTML por cima do canvas (`game-ui`).
- **Código de hot reload.** Não escreva: a cada mudança, o Vite recarrega a página inteira, e o jogo nasce limpo.

## Skills vizinhas

`web-publish` leva ao ar. `input-handling` traz remapeamento e zona morta. `tilemaps` ensina a montar a fase, e `sprite-animation-2d`, a animar o herói. `automated-playtest` joga `src/sim` sozinho. `mobile-release` embrulha o jogo para a loja.
