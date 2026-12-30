// Liga as partes: entrada → regras em passo fixo → eventos → som, mundo e telas. Nenhuma regra e nenhum desenho moram aqui.
import { novaPartida, passo } from './sim/jogo.js';
import { Entrada } from './entrada.js';
import { Guarda } from './guarda.js';
import { Laco } from './laco.js';
import { QualidadeAutomatica } from './qualidade.js';
import { Som } from './som.js';
import { Telas } from './telas.js';
import { Cena } from './visual/cena.js';
import { QUALIDADES } from './visual/imagem.js';

const MOTIVOS = { cheio: 'Sem espaço no navegador: o recorde vale até fechar a página.', bloqueado: 'Este site não deixa guardar o recorde.', 'versao-nova': 'O jogo foi atualizado. Recarregue a página.' };
const IMAGENS = ['auto', ...QUALIDADES.map((q) => q.nome)], celular = matchMedia('(pointer: coarse)').matches;

const $ = (id) => document.getElementById(id), canvas = $('jogo');
const guarda = new Guarda('meu-jogo', 1, { recorde: [0, (v) => v >= 0], som: [true], imagem: ['auto', (v) => IMAGENS.includes(v)], nivel: [celular ? 0 : 1, (v) => !!QUALIDADES[v]] });
let cena, e = novaPartida(1), antes = 0;
try { cena = new Cena(canvas); } catch (erro) { $('aviso').textContent = 'Este navegador não abriu o WebGL. Atualize o navegador ou ligue a aceleração de vídeo.'; throw erro; }
const entrada = new Entrada(canvas), som = new Som(), laco = new Laco();
const automatica = new QualidadeAutomatica({ nivel: guarda.dados.nivel, maximo: QUALIDADES.length - 1, mudar(nivel) { cena.qualidade(nivel); guarda.mudar((d) => { d.nivel = nivel; }); mostrar(); } }); // a próxima visita já começa no nível certo

const telas = new Telas({
  jogar() { e = novaPartida(Date.now()); laco.sobra = 0; cena.cortar(); $('pontos').textContent = 0; continuar(); },
  continuar,
  pausar,
  som() { guarda.mudar((d) => { d.som = !d.som; }); mostrar(); },
  imagem() { guarda.mudar((d) => { d.imagem = IMAGENS[(IMAGENS.indexOf(d.imagem) + 1) % IMAGENS.length]; }); escolherImagem(); mostrar(); },
});
function escolherImagem() { const n = IMAGENS.indexOf(guarda.dados.imagem) - 1; cena.qualidade(n < 0 ? automatica.nivel : n); }   // o que a pessoa escolhe vale mais que a medida
function continuar() { entrada.soltar(); automatica.limpar(); telas.ir('jogo'); }
function pausar() { if (telas.aberta === 'jogo') telas.ir('pausa'); }
function acabar() {
  $('resultado').textContent = `${e.pontos} ${e.pontos === 1 ? 'luz' : 'luzes'}`;
  $('motivo').textContent = MOTIVOS[guarda.mudar((d) => { d.recorde = Math.max(d.recorde, e.pontos); })] ?? '';
  mostrar(); telas.ir('fim');
}
function mostrar() {
  const { som: ligado, recorde, imagem } = guarda.dados; som.ligar(ligado);
  for (const b of document.querySelectorAll('[data-acao="som"]')) b.ariaChecked = ligado;
  for (const r of document.querySelectorAll('[data-recorde]')) r.textContent = recorde;
  for (const i of document.querySelectorAll('[data-imagem]')) i.textContent = imagem === 'auto' ? `auto (${QUALIDADES[cena.nivel].nome})` : imagem;
}

/** Um quadro com o tempo dado, em segundos. O laço usa o relógio; o teste chama direto. */
function andar(dt) {
  if (telas.aberta === 'jogo') {
    laco.quadro(dt, (p) => { if (!e.fim) passo(e, entrada.ler(), p); });
    for (const ev of e.eventos.splice(0)) {                                                     // uma vez por quadro, depois de todos os passos
      som.tocar(ev.tipo); cena.mundo.sentir(ev);
      if (ev.tipo === 'pegou') $('pontos').textContent = e.pontos;                              // só quando muda: escrever na página a cada quadro custa caro
    }
    if (e.fim) acabar();
  }
  const { dedo } = entrada, no = $('dedo'); no.hidden = !dedo;
  if (dedo) no.style = `left:${dedo.x0}px;top:${dedo.y0}px;--x:${dedo.x * 30}px;--y:${dedo.y * 30}px`;
  cena.quadro(e, laco.alfa, telas.aberta === 'pausa' ? 0 : dt);
}
function quadro(agora) {
  const ms = Math.max(0, agora - antes); antes = agora;
  if (telas.aberta === 'jogo' && guarda.dados.imagem === 'auto') automatica.quadro(ms);
  andar(ms / 1000);
}

addEventListener('error', (erro) => {
  if (!erro.filename.startsWith(new URL('.', document.baseURI).href)) return;                    // anúncio, portal ou extensão: o erro é deles, e o jogo segue
  cena.renderer.setAnimationLoop(null); telas.ir('carregando'); $('aviso').textContent = `O jogo parou: ${erro.message}`;
});
addEventListener('blur', pausar);
canvas.addEventListener('webglcontextlost', pausar);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pausar(); som.dormir(); } });
addEventListener('keydown', (ev) => { if (!ev.repeat && ['Escape', 'KeyP'].includes(ev.code)) telas.aberta === 'pausa' ? continuar() : pausar(); });
for (const gesto of ['pointerup', 'keydown']) addEventListener(gesto, () => som.acordar());     // pointerup, e não pointerdown: no toque, é ele que vale como gesto

escolherImagem(); mostrar(); telas.ir('titulo');
cena.renderer.setAnimationLoop(quadro);

// O gancho de teste existe em "npm run dev" e no build de teste. Some do build publicado.
if (import.meta.env.MODE !== 'production') window.__jogo = {
  cena, telas, som, entrada, laco, guarda, automatica, andar, quadro, estado: () => e,
  parar() { cena.renderer.setAnimationLoop(null); },                                            // daqui em diante, o tempo só anda com avancar()
  avancar(quadros, dt = 1 / 60) { const { imagem } = cena, desenhar = imagem.desenhar; for (let i = 1; i <= quadros; i++) { imagem.desenhar = i < quadros ? () => {} : desenhar; andar(dt); } }, // só o último vai para a tela
};
