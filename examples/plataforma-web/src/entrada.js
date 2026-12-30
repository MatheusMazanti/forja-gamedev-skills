// Teclado, controle e toque viram uma intenção só: { direcao, apertou, segura }. Baseado na skill input-handling.
const ESQUERDA = ['ArrowLeft', 'KeyA'], DIREITA = ['ArrowRight', 'KeyD'], PULO = ['Space', 'ArrowUp', 'KeyW', 'KeyZ', 'KeyK'];
const PAUSA = ['Escape', 'KeyP'];
const BOTOES_DE_PULO = [0, 1, 2, 3];      // qualquer um dos quatro da direita: ninguém precisa procurar o certo

/** No quadro de um portal que não libera o controle, a leitura dá erro: o jogo segue sem ele. */
const controles = () => { try { return navigator.getGamepads(); } catch { return []; } };

export class Entrada {
  /** andar e pular: as áreas de toque. aoPausar e aoTrocarAparelho são avisos para as telas. */
  constructor({ andar, pular, aoPausar, aoTrocarAparelho }) {
    Object.assign(this, { teclas: new Set(), dedos: new Map(), apertou: false, controle: {}, aparelho: '', aoPausar, aoTrocarAparelho });
    addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();   // senão a página rola
      if (e.repeat || e.ctrlKey || e.metaKey) return;
      this.usar('teclado');
      this.teclas.add(e.code);
      if (PULO.includes(e.code)) this.apertou = true;                            // o aperto é um evento: toque curto não se perde entre dois passos
      if (PAUSA.includes(e.code)) this.aoPausar();
    });
    addEventListener('keyup', (e) => this.teclas.delete(e.code));
    addEventListener('blur', () => this.soltarTudo());
    addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') this.usar('toque'); });   // notebook com tela de toque: os botões aparecem no primeiro toque
    addEventListener('gamepaddisconnected', () => this.aoPausar(true));
    const [esquerda, direita] = andar.children;                       // o que decide o lado é o meio entre as setas, e não o meio da área
    this.ligarToque(andar, (e) => (e.clientX < (esquerda.getBoundingClientRect().right + direita.getBoundingClientRect().left) / 2 ? -1 : 1));
    this.ligarToque(pular, () => 'pulo');
  }
  /** A área inteira responde, e não só o desenho. Deslizar o dedo de uma seta para a outra vira o cão sem levantar a mão. */
  ligarToque(el, ler) {
    const guardar = (e) => { this.dedos.set(e.pointerId, ler(e)); el.dataset.lado = this.dedos.get(e.pointerId); };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); el.setPointerCapture(e.pointerId); guardar(e);
      if (this.dedos.get(e.pointerId) === 'pulo') this.apertou = true;
    });
    el.addEventListener('pointermove', (e) => { if (this.dedos.has(e.pointerId)) guardar(e); });
    for (const fim of ['pointerup', 'pointercancel']) el.addEventListener(fim, (e) => { this.dedos.delete(e.pointerId); delete el.dataset.lado; });
  }
  usar(qual) { if (qual !== this.aparelho) { this.aparelho = qual; this.aoTrocarAparelho(qual); } }
  soltarTudo() { this.teclas.clear(); this.dedos.clear(); this.apertou = false; }

  /** Uma vez por quadro: o navegador não avisa quando um botão do controle é apertado. Devolve o que acabou de ser apertado, para os menus. */
  lerControle() {
    const antes = this.controle, agora = { direcao: 0, vertical: 0, pulo: false, volta: false, pausa: false };
    for (const g of controles()) {
      if (!g) continue;
      const aperta = (n) => !!g.buttons[n]?.pressed, [x = 0, y = 0] = g.axes;
      agora.direcao ||= aperta(14) ? -1 : aperta(15) ? 1 : Math.abs(x) > 0.35 ? Math.sign(x) : 0;
      agora.vertical ||= aperta(12) ? -1 : aperta(13) ? 1 : Math.abs(y) > 0.5 ? Math.sign(y) : 0;
      agora.pulo ||= BOTOES_DE_PULO.some(aperta); agora.pausa ||= aperta(9); agora.volta ||= aperta(1);
    }
    this.controle = agora;
    const novo = (k) => agora[k] && !antes[k], rumo = (c) => c.vertical || c.direcao || 0;
    if (agora.direcao || agora.vertical || agora.pulo || agora.pausa) this.usar('controle');
    if (novo('pulo')) this.apertou = true;
    if (novo('pausa')) this.aoPausar();
    return { anda: rumo(agora) !== rumo(antes) ? rumo(agora) : 0, inicio: novo('pausa'), confirma: novo('pulo') && !agora.volta, volta: novo('volta') };
  }
  get pulando() { return PULO.some((t) => this.teclas.has(t)) || [...this.dedos.values()].includes('pulo') || !!this.controle.pulo; }

  /** Uma vez por passo da simulação. Responder "apertou" gasta o aperto. */
  intencao() {
    const tem = (lista) => lista.some((t) => this.teclas.has(t)), dedo = [...this.dedos.values()].find((d) => d !== 'pulo') ?? 0;
    const { apertou } = this;
    this.apertou = false;
    return { direcao: (tem(DIREITA) - tem(ESQUERDA)) || dedo || this.controle.direcao || 0, apertou, segura: this.pulando };
  }
}
