// Jogo mínimo que "ande para a direita" não vence: a chave fica para trás e no alto, há dois vãos, e um raio liga e desliga no caminho.
// Experimente: node ../scripts/procurar.mjs ./plataforma.mjs   e   node ../scripts/bot.mjs ./plataforma.mjs
// Medidas em blocos e segundos. A fase é fixa, então fica fora do estado: copiar fica barato
const VEL = 6, G = 40, PULO = 14; // o pulo sobe 2,3 blocos e passa um vão de 4
const PISOS = [[-6, 8, 0], [11, 17, 0], [20.5, 30, 0], [-6, -2, 2]], CHAVE = { x: -4, y: 2 }, RAIO = 14, PORTA = 28, CICLO = 2.1;
export const novo = (semente) => ({ x: 0, y: 0, vy: 0, chao: true, chave: false, vivo: true, t: (semente % 10) / 5 }); // o relógio do raio é estado
export const acoes = () => ['nada', 'direita', 'esquerda', 'pula', 'pula-direita', 'pula-esquerda']; // o botão que está segurado
export const passo = (e, acao, dt) => {
  e.t += dt;
  e.x = Math.max(-6, e.x + (acao.includes('direita') - acao.includes('esquerda')) * VEL * dt);
  if (!e.chave) e.x = Math.min(e.x, PORTA);
  if (e.chao && acao.startsWith('pula')) e.vy = PULO;
  const antes = e.y;
  e.vy -= G * dt; e.y += e.vy * dt;
  const piso = PISOS.find(([a, b, topo]) => e.x > a && e.x < b && antes >= topo && e.y <= topo);
  e.chao = !!piso;
  if (piso) { e.y = piso[2]; e.vy = 0; }
  if (Math.hypot(e.x - CHAVE.x, e.y - CHAVE.y) < 0.8) e.chave = true;
  if (Math.abs(e.x - RAIO) < 0.5 && e.t % CICLO < 1.3) e.vivo = false; // aceso 1,3 s a cada 2,1 s, e alto demais para pular
};
export const fim = (e) => (!e.vivo || e.y < -5 ? 'derrota' : e.x > PORTA ? 'vitoria' : null);

// trecho: busca
/** O que a busca precisa saber deste jogo. Com isto, bot.mjs ganha o bot "procura". */
export const busca = {
  falta: (e) => 60 / VEL * (e.chave ? PORTA - e.x : Math.abs(e.x - CHAVE.x) + PORTA - CHAVE.x), // passos até o fim, correndo e sem obstáculo
  chave: (e) => [Math.round(e.x * 2), Math.round(e.y * 2), Math.sign(e.vy), e.chao, e.chave, Math.floor(e.t % CICLO * 8)].join(), // o momento do ciclo do raio, e não o tempo corrido
  copiar: (e) => ({ ...e }), // só números e sim ou não: a cópia rasa basta. Lista ou objeto dentro do estado precisa ser copiado também
};
// fim: busca
