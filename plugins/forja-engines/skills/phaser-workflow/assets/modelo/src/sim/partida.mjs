// As regras do jogo. Não importa o Phaser: roda no Node, no teste e no bot.
export const DT = 1 / 60;
export const AJUSTE = { velocidade: 90, gravidade: 900, pulo: 300, quedaMaxima: 600, lembraPulo: 0.12, largura: 10, altura: 14, vidas: 3 };

// trecho: tiled
/** Lê o JSON do Tiled e devolve só o que a regra usa. A cena desenha o mesmo arquivo com this.make.tilemap. */
export function lerTiled(mapa) {
  const colide = new Set(), camada = (nome) => mapa.layers.find((c) => c.name === nome);
  for (const t of mapa.tilesets) for (const b of t.tiles ?? []) if (b.properties?.some((p) => p.name === 'colide' && p.value)) colide.add(t.firstgid + b.id); // no mapa, o número é o id mais o firstgid
  if (!Array.isArray(camada('Terreno').data)) throw new Error('A camada Terreno não é uma lista de blocos. No Tiled, em Map > Map Properties, use Layer Data Format = CSV e desmarque Infinite');
  const solido = camada('Terreno').data.map((gid) => colide.has(gid & 0x0fffffff)); // os bits de cima dizem se o bloco está virado
  const pontos = (nome) => camada('Objetos').objects.filter((o) => o.name === nome).map(({ x, y }) => ({ x, y }));
  return { largura: mapa.width, altura: mapa.height, bloco: mapa.tilewidth, solido, inicio: pontos('inicio')[0], moedas: pontos('moeda'), fim: pontos('fim')[0] };
}
// fim: tiled

const nascer = (e) => Object.assign(e, { x: e.fase.inicio.x, y: e.fase.inicio.y, antesX: e.fase.inicio.x, antesY: e.fase.inicio.y, vx: 0, vy: 0, noChao: false, lembra: 0 });
/** x e y são o canto de cima, à esquerda, da caixa do herói. */
export const novo = (fase) => nascer({ fase, vidas: AJUSTE.vidas, pegas: fase.moedas.map(() => false), fim: null });

const solidoEm = ({ largura, altura, bloco, solido }, x, y) => {
  const c = Math.floor(x / bloco), l = Math.floor(y / bloco);
  return c < 0 || c >= largura || (l >= 0 && l < altura && solido[l * largura + c]);
};
/** Anda em um eixo e encosta no bloco. Vale enquanto o passo for menor que um bloco: 600 px/s dão 10 px por passo. */
function andar(e, eixo, d) {
  const lado = eixo === 'x' ? AJUSTE.largura : AJUSTE.altura, outro = eixo === 'x' ? AJUSTE.altura : AJUSTE.largura, o = eixo === 'x' ? e.y : e.x;
  e[eixo] += d;
  const borda = d > 0 ? e[eixo] + lado - 1e-6 : e[eixo];
  if (![o, o + outro - 1e-6].some((v) => (eixo === 'x' ? solidoEm(e.fase, borda, v) : solidoEm(e.fase, v, borda)))) return false;
  const bloco = Math.floor(borda / e.fase.bloco) * e.fase.bloco;
  e[eixo] = d > 0 ? bloco - lado : bloco + e.fase.bloco;
  return true;
}

/** Um passo de DT. entrada: { dir: -1, 0 ou 1, pulo: apertou desde o último passo }. Devolve o que aconteceu, para o som e para o HUD. */
export function passo(e, { dir = 0, pulo = false } = {}) {
  if (e.fim) return [];
  const fatos = [];
  e.antesX = e.x; e.antesY = e.y;
  e.lembra = pulo ? AJUSTE.lembraPulo : e.lembra - DT;
  if (e.lembra > 0 && e.noChao) { e.vy = -AJUSTE.pulo; e.lembra = 0; fatos.push('pulo'); }
  e.vx = dir * AJUSTE.velocidade;
  e.vy = Math.min(e.vy + AJUSTE.gravidade * DT, AJUSTE.quedaMaxima);
  andar(e, 'x', e.vx * DT);
  const desce = e.vy > 0, bateu = andar(e, 'y', e.vy * DT);
  if (bateu) e.vy = 0;
  e.noChao = bateu && desce;
  const perto = (p) => Math.abs(e.x + AJUSTE.largura / 2 - p.x) < 12 && Math.abs(e.y + AJUSTE.altura / 2 - p.y) < 14;
  e.fase.moedas.forEach((m, i) => { if (!e.pegas[i] && perto(m)) { e.pegas[i] = true; fatos.push('moeda'); } });
  if (e.y > e.fase.altura * e.fase.bloco + 32) { fatos.push('queda'); if (--e.vidas > 0) nascer(e); else e.fim = 'derrota'; }
  else if (perto(e.fase.fim)) { e.fim = 'vitoria'; fatos.push('vitoria'); }
  return fatos;
}
