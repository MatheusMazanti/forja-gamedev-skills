// Liga as partes: entrada → regras em passo fixo → eventos → som, desenho e telas. Nenhuma regra mora aqui.
import { novaPartida, passo } from './jogo.js';
import { carregar } from './carregar.js';
import { Desenho } from './desenho.js';
import { Entrada } from './entrada.js';
import { Guarda } from './guarda.js';
import { Laco } from './laco.js';
import { Som } from './som.js';
import { Tela } from './tela.js';
import { Telas } from './telas.js';

const IMAGENS = { heroi: 'arte/heroi.png', estrela: 'arte/estrela.png', morcego: 'arte/morcego.png' }, SONS = {};
const MOTIVOS = { cheio: 'Sem espaço no navegador: o recorde vale até fechar a página.', bloqueado: 'Este site não deixa guardar o recorde.', 'versao-nova': 'O jogo foi atualizado. Recarregue a página.' };

const $ = (id) => document.getElementById(id), canvas = $('jogo');
const guarda = new Guarda('meu-jogo', 1, { recorde: [0, (v) => v >= 0], som: [true] });
const tela = new Tela(canvas), entrada = new Entrada(canvas), som = new Som(), laco = new Laco();
let e, desenho, antes = 0;

const telas = new Telas({
  jogar() { e = novaPartida(Date.now()); laco.sobra = 0; $('pontos').textContent = 0; continuar(); },
  continuar,
  pausar,
  som() { guarda.mudar((d) => { d.som = !d.som; }); mostrar(); },
});
function continuar() { entrada.soltar(); telas.ir('jogo'); }
function pausar() { if (telas.aberta === 'jogo') telas.ir('pausa'); }
function acabar() {
  $('resultado').textContent = `${e.pontos} ${e.pontos === 1 ? 'estrela' : 'estrelas'}`;
  $('motivo').textContent = MOTIVOS[guarda.mudar((d) => { d.recorde = Math.max(d.recorde, e.pontos); })] ?? '';
  mostrar(); telas.ir('fim');
}
function mostrar() {
  som.ligar(guarda.dados.som);
  for (const b of document.querySelectorAll('[data-acao="som"]')) b.ariaChecked = guarda.dados.som;
  for (const r of document.querySelectorAll('[data-recorde]')) r.textContent = guarda.dados.recorde;
}

function quadro(agora) {
  const dt = Math.max(0, agora - antes) / 1000; antes = agora;
  tela.medir();
  if (telas.aberta === 'jogo') {
    laco.quadro(dt, (p) => passo(e, entrada.ler(), p));
    for (const ev of e.eventos.splice(0)) {                                                     // uma vez por quadro, depois de todos os passos
      som.tocar(ev.tipo); desenho.sentir(ev);
      if (ev.tipo === 'pegou') $('pontos').textContent = e.pontos;                              // só quando muda: escrever na página a cada quadro custa caro
    }
    if (e.fim) acabar();
  }
  desenho.quadro(tela, e, laco.alfa, telas.aberta === 'pausa' ? 0 : dt, entrada.dedo);
  requestAnimationFrame(quadro);
}

addEventListener('error', (erro) => {
  if (!erro.filename.startsWith(new URL('.', document.baseURI).href)) return;                    // anúncio, portal ou extensão: o erro é deles, e o jogo segue
  telas.ir('carregando'); $('aviso').textContent = `O jogo parou: ${erro.message}`;
});
addEventListener('blur', pausar);
document.addEventListener('visibilitychange', () => { if (document.hidden) { pausar(); som.dormir(); } });
addEventListener('keydown', (ev) => { if (!ev.repeat && ['Escape', 'KeyP'].includes(ev.code)) telas.aberta === 'pausa' ? continuar() : pausar(); });
for (const gesto of ['pointerup', 'keydown']) addEventListener(gesto, () => som.acordar());     // pointerup, e não pointerdown: no toque, é ele que vale como gesto

try {
  const { imagens, sons } = await carregar(IMAGENS, SONS, (k) => { $('aviso').textContent = `Carregando… ${Math.round(k * 100)}%`; });
  desenho = new Desenho(imagens); som.arquivos = sons;
  e = novaPartida(1); mostrar(); telas.ir('titulo');
  requestAnimationFrame((agora) => { antes = agora; quadro(agora); });
  if (new URLSearchParams(location.search).has('teste')) window.__jogo = { telas, tela, som, entrada, laco, quadro, estado: () => e };   // só com ?teste no endereço
} catch (erro) { $('aviso').textContent = erro.message; }
