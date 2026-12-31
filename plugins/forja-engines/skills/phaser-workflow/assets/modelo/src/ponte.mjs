// O que falta entre as cenas do Phaser e o resto do jogo. Não importa o Phaser: serve para o 3 e para o 4.

// trecho: ligar
/** Ouvinte que morre com a cena. Use em todo emissor que vive mais do que ela:
 *  registry.events, scale, game.events, sound, outra cena, o seu EventBus e o próprio this.events. */
export function ligar(cena, emissor, evento, funcao) {
  emissor.on(evento, funcao, cena);
  cena.events.once('shutdown', () => emissor.off(evento, funcao, cena));
}
// fim: ligar

// trecho: faltantes
/** Chame antes do primeiro this.load. No create, o que sobrou no Set não chegou, ou não virou imagem, som nem JSON:
 *  cobre o 404, a rede e o servidor que devolve uma página no lugar. Fonte, texto e som em formato que o aparelho não toca passam. */
export function faltantes(load) {
  const faltam = new Set();
  load.on('addfile', (chave, tipo) => faltam.add(`${tipo} ${chave}`));
  load.on('filecomplete', (chave, tipo) => faltam.delete(`${tipo} ${chave}`));
  return faltam;
}
// fim: faltantes

// trecho: contar
/** O que não some com a cena. Conte, reinicie a cena 10 vezes, conte de novo: tem de dar igual. Não vê setInterval nem lista que o create não zera. */
export function contarSobras(game) {
  const ouvintes = (e) => e.eventNames().reduce((n, nome) => n + e.listenerCount(nome), 0);
  const conta = { imagens: game.textures.getTextureKeys().length, sons: game.sound.sounds.length };
  const emissores = { game: game.events, scale: game.scale, registry: game.registry.events, sound: game.sound, anims: game.anims, textures: game.textures };
  for (const cena of game.scene.scenes) emissores[`cena ${cena.sys.settings.key}`] = cena.events;
  for (const [nome, emissor] of Object.entries(emissores)) conta[nome] = ouvintes(emissor);
  return conta;
}
// fim: contar

// trecho: zoom
/** O zoom para Phaser.Scale.NONE em que cada pixel do jogo ocupa um número inteiro de pixels do aparelho.
 *  caixa: getBoundingClientRect() do pai do canvas. densidade: devicePixelRatio. */
export function zoomInteiro(caixa, largura, altura, densidade) {
  const vezes = Math.floor(Math.min(caixa.width / largura, caixa.height / altura) * densidade + 0.001); // a folga cobre a última casa da conta: sem ela, 2,9999 vira 2
  return Math.max(vezes, 1) / densidade;
}
// fim: zoom
