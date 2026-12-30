// Junta tudo em um quadro. Lê a simulação e nunca mexe nela. Cada evento vira faísca, tremor ou achatada (skill game-feel).
import { CAO, INIMIGOS } from './ajustes.js';
import { Camera } from './camera.js';
import { paleta, acaso, brilhar, circulo } from './arte.js';
import { pintarFundo } from './fundo.js';
import { pintarCenario, pintarMoeda } from './cenario.js';
import { pintarCao, pintarInimigo } from './bichos.js';
import { Faiscas } from './faiscas.js';

const VIRADA = 0.34;                       // s para a hora nova tomar a tela
const FOLHAS = ['#ffc043', '#ffe08a', '#ff8f5a'], PRATA = ['#cfd6ff', '#9aa5ff', '#ffffff'], TERRA = ['#e8d3b0', '#cdb08a'];
const prender = (v, min, max) => Math.max(min, Math.min(max, v));

/** O que cada evento da simulação faz na tela. x, y: onde aconteceu; pe: o pé do cão. */
const SENTIR = {
  virou(c, { x, y, noite }) {
    c.virou = { quando: c.t, x, y };
    c.faiscas.soltar(12, x, y, { cor: noite ? PRATA : FOLHAS, forca: 170, tam: 3.2, peso: 0, vida: 0.5, forma: 'estrela' });
  },
  pulou(c, ev, pe) { c.molaV = 7; c.poeira(6, pe, 60); },
  pousou(c, { forca }, pe) { c.molaV = -4 - forca * 5; c.poeira(3 + forca * 6, pe, 75); },
  moeda(c, { x, y }) { c.faiscas.soltar(7, x, y, { cor: ['#fff6c9', '#ffd45e'], tam: 3.4, peso: 60, vida: 0.45, forma: 'estrela' }); },
  pisou(c, { x, y }) {
    Object.assign(c, { molaV: 8, tremor: 0.3, pausa: 0.06 });
    c.faiscas.soltar(10, x, y, { cor: ['#ffffff', '#ffe27a'], abertura: 3.6, forca: 150, tam: 4, forma: 'estrela' });
  },
  susto(c, { x, y }) {
    Object.assign(c, { tremor: 0.55, pausa: 0.08 });
    c.faiscas.soltar(22, x, y, { cor: ['#e39a45', '#fff0d6', '#e2434f'], forca: 170, tam: 5 });
  },
  voltou(c, ev, pe) {
    if (Math.abs(ev.x - c.camera.x) > c.camera.vista.l * 2) c.camera.cortar(ev);   // longe demais para deslizar
    c.faiscas.soltar(12, pe.x, pe.y - 10, { cor: ['#ffe08a', '#ffffff'], peso: 0, forma: 'estrela' });
  },
  poste(c, { x, y }) { c.faiscas.soltar(26, x + 14, y - 60, { cor: ['#ffe08a', '#ffb84d', '#fff6d8'], forca: 130, tam: 4, peso: 90, vida: 0.9 }); },
  fim(c) { c.feliz = true; c.festa = 0; },
};

export class Cena {
  constructor(tela, mapa) {
    Object.assign(this, { tela, mapa, ctx: tela.getContext('2d', { alpha: false }), camera: new Camera(mapa), faiscas: new Faiscas(), suave: false, t: 0 });
    this.zerar();
  }
  zerar() {
    Object.assign(this, { virou: { quando: -9, x: 0, y: 0 }, fase: 0, mola: 1, molaV: 0, feliz: false, tremor: 0, pausa: 0 });
    this.faiscas.vivas = [];
  }
  medir() {
    const { clientWidth: l, clientHeight: a } = this.tela;
    this.pontos = Math.min(devicePixelRatio || 1, 2);
    this.tela.width = Math.round(l * this.pontos); this.tela.height = Math.round(a * this.pontos);
    this.camera.medir(l, a);
  }
  sentir(ev) { SENTIR[ev.tipo]?.(this, ev, { x: ev.x + CAO.largura / 2, y: ev.y + CAO.corpo }); }
  poeira(n, pe, forca) { this.faiscas.soltar(n, pe.x, pe.y, { cor: TERRA, abertura: 2.8, forca, tam: 4, peso: 40, vida: 0.4, forma: 'poeira' }); }

  /** e: o estado; antes: posições do passo anterior; alfa: quanto do passo já passou; dt: tempo real do quadro. */
  quadro(e, antes, alfa, dt) {
    const { ctx, camera, mapa } = this, meio = (a, b) => a + (b - a) * alfa;
    this.t += dt; this.faiscas.passo(dt); this.assentar(dt);
    this.tremor = Math.max(0, this.tremor - 1.6 * dt);
    const cao = { ...e.cao, x: meio(antes.x, e.cao.x), y: meio(antes.y, e.cao.y) };
    camera.quadro(cao, dt);
    mapa.postes.forEach((p, i) => { p.aceso = e.acesos[i]; });

    // Dois espaços: "tela", para o céu e a vinheta, e "mundo", que anda com a câmera e treme.
    const z = camera.vista.zoom * this.pontos, treme = this.suave ? 0 : Math.min(5, this.tremor ** 2 * 20);
    const naTela = () => ctx.setTransform(z, 0, 0, z, 0, 0);
    const noMundo = () => { naTela(); ctx.translate(Math.sin(this.t * 71) * treme - camera.x, Math.sin(this.t * 93) * treme - camera.y); };
    this.pintarHoras(e, naTela, noMundo);

    noMundo();
    const { contorno, vinheta } = paleta(e.noite, this.suave);
    e.inimigos.forEach((i, n) => {
      const [x, alto] = antes.inimigos[n], { largura, altura } = INIMIGOS[i.tipo], px = meio(x, i.x) + largura / 2;
      const desce = i.tipo === 'besouro' && i.tonto > 0 ? 7 : 0;
      if (Math.abs(px - camera.x - camera.vista.l / 2) < camera.vista.l) pintarInimigo(ctx, i, px, i.y + altura + meio(alto, i.alto) + desce, this.t, contorno);
    });
    if (!e.sumido) this.pintarHeroi(cao, e.noite, contorno);
    this.pintarAr(e.noite);
    this.faiscas.pintar(ctx);
    naTela(); this.pintarVinheta(vinheta);
    if (this.feliz) this.comemorar(cao, dt);
  }

  /** A hora nova se espalha em círculo a partir do cão. Fora dele ainda é a hora velha. */
  pintarHoras(e, naTela, noMundo) {
    const { ctx, camera, mapa, t, virou } = this, { l, a } = camera.vista, ha = t - virou.quando, k = ha / VIRADA;
    const pintar = (noite) => {
      const p = paleta(noite, this.suave);
      naTela(); pintarFundo(ctx, camera, p, noite, t);
      noMundo(); pintarCenario(ctx, camera, p, noite, t, noite === e.noite ? ha : 9);
      mapa.moedas.forEach((m, i) => { if (!e.pegas[i] && m.x > camera.x - 20 && m.x < camera.x + l + 20) pintarMoeda(ctx, m, p, noite, t); });
    };
    if (k >= 1) return pintar(e.noite);
    const raio = 14 + (1 - (1 - k) ** 2) * Math.hypot(l, a), circulo = () => { ctx.beginPath(); ctx.arc(virou.x, virou.y, raio, 0, 7); };
    pintar(!e.noite);
    ctx.save(); noMundo(); circulo(); ctx.clip(); pintar(e.noite); ctx.restore();
    noMundo(); circulo();
    ctx.globalAlpha = (1 - k) * 0.9; ctx.lineWidth = 5 * (1 - k) + 1; ctx.strokeStyle = e.noite ? '#cfd6ff' : '#ffe9a8';
    ctx.stroke(); ctx.globalAlpha = 1;
  }

  pintarHeroi(cao, noite, contorno) {
    const { ctx, mola } = this, x = cao.x + CAO.largura / 2, y = cao.y + CAO.corpo, ritmo = Math.min(1, Math.abs(cao.vx) / CAO.velocidade);
    this.fase += (x - (this.xAntes ?? x)) * cao.lado * 0.19; this.xAntes = x;    // a pata anda com a distância, e não com o relógio
    if (noite) brilhar(ctx, x, y - 12, 62, '#b9c0ff', 0.3);
    pintarCao(ctx, x, y + 0.5, {
      lado: cao.lado, ritmo, fase: this.fase, noChao: cao.noChao, vy: prender(cao.vy / 420, -1, 1), t: this.t, feliz: this.feliz,
      mola: { y: mola, xz: 1 / Math.sqrt(mola) },                              // achatou, alargou: o volume é o mesmo
    }, contorno);
    if (cao.noChao && ritmo > 0.9 && Math.random() < 0.18) this.poeira(1, { x: x - cao.lado * 8, y }, 26);
  }
  /** Mola de achatar e esticar: 320 de rigidez e 16 de freio, os valores de game-feel. */
  assentar(dt) {
    const h = 1 / 240;
    for (let resta = Math.min(dt, 0.05); resta > 0; resta -= h) { this.molaV += (-320 * (this.mola - 1) - 16 * this.molaV) * h; this.mola += this.molaV * h; }
    this.mola = prender(this.mola, 0.6, 1.4);
  }
  /** De dia, pólen ao vento; de noite, vaga-lumes. */
  pintarAr(noite) {
    const { ctx, camera: c, t } = this, l = c.vista.l + 40;
    for (let i = 0; i < 18; i++) {
      const anda = acaso(i) * l + t * (6 + i % 5) - c.x * 0.9;
      const x = c.x - 20 + ((anda % l) + l) % l, y = c.y + c.vista.a * (0.25 + acaso(i + 0.4) * 0.5) + Math.sin(t * 0.9 + i * 2) * 14;
      const pisca = noite ? Math.max(0, Math.sin(t * 1.7 + i * 1.9)) : 0.75;
      if (noite) brilhar(ctx, x, y, 9, '#d8ff8a', pisca * 0.8);
      ctx.globalAlpha = pisca; ctx.fillStyle = noite ? '#f4ffd0' : '#fffbe6'; circulo(ctx, x, y, 0.8 + acaso(i + 0.9) * 0.8);
    }
    ctx.globalAlpha = 1;
  }
  pintarVinheta(cor) {
    const { ctx, camera: { vista: { l, a } } } = this;
    const g = ctx.createRadialGradient(l / 2, a / 2, Math.min(l, a) * 0.45, l / 2, a / 2, Math.hypot(l, a) * 0.56);
    g.addColorStop(0, `${cor.slice(0, 7)}00`); g.addColorStop(1, cor);
    ctx.fillStyle = g; ctx.fillRect(0, 0, l, a);
  }
  comemorar(cao, dt) {
    this.festa -= dt;
    if (this.festa > 0) return;
    this.festa = 0.35; this.molaV = 6;
    this.faiscas.soltar(4, cao.x + 12, cao.y - 12, { cor: ['#ff6f86', '#ffb3c0'], abertura: 1.6, forca: 70, tam: 6, peso: -30, vida: 1.2, forma: 'coracao' });
  }
}
