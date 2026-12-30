// A câmera olha para a frente e só sobe ou desce quando o cão pousa. A mola é a da skill camera-systems (scripts/camera.mjs).
import { CAO } from './ajustes.js';
import { chaoDaqui } from './mapa.js';

/** Mola com amortecimento crítico: chega rápido, não passa do ponto e responde igual em qualquer FPS. */
export function seguir(atual, alvo, mola, tempo, dt) {
  const w = 2 / tempo, x = w * dt, cai = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const falta = atual - alvo, anda = (mola.v + w * falta) * dt;
  mola.v = (mola.v - w * anda) * cai;
  return alvo + (falta + anda) * cai;
}

const FRENTE = 0.13;      // fração da tela que ela adianta para o lado em que o cão corre
const BORDA = 6;          // unidades que ela nunca mostra nas pontas da fase: o tremor cabe aí
const DEGRAU = 26;        // desnível que não mexe a câmera: subir um bloco não balança a tela

export class Camera {
  constructor(mapa) { Object.assign(this, { mapa, x: 0, y: 0, frente: 0, pes: 0, vista: { l: 1, a: 1 } }); this.molas = [{ v: 0 }, { v: 0 }, { v: 0 }]; }

  /** O lado menor da tela mostra sempre a mesma quantidade de mundo: ninguém enxerga menos por estar no celular. */
  medir(largura, altura) {
    const zoom = Math.min(largura, altura) / 300;
    this.vista = { zoom, l: largura / zoom, a: altura / zoom, chao: altura > largura ? 0.6 : 0.72 };
  }
  prender(x) { return Math.max(BORDA, Math.min(this.mapa.largura - this.vista.l - BORDA, x)); }
  /** Em cima de um pilar, a tela desce um pouco: quem vai pular precisa ver onde cai. */
  altura(cao) { return this.pes + Math.max(0, Math.min(46, (chaoDaqui(this.mapa, cao.x) - this.pes) * 0.45)) - this.vista.a * this.vista.chao; }

  /** Vai direto para o cão, sem deslizar: começo da partida e volta ao poste. */
  cortar(cao) {
    this.pes = cao.y + CAO.corpo; this.frente = FRENTE * this.vista.l;
    this.x = this.prender(cao.x + CAO.largura / 2 + this.frente - this.vista.l / 2);
    this.y = this.altura(cao);
    for (const m of this.molas) m.v = 0;
  }
  quadro(cao, dt) {
    const pes = cao.y + CAO.corpo;
    if (cao.noChao && Math.abs(pes - this.pes) > DEGRAU) this.pes = pes;
    this.frente = seguir(this.frente, FRENTE * this.vista.l * (cao.vx / CAO.velocidade || cao.lado * 0.8), this.molas[0], 0.6, dt);
    this.x = this.prender(seguir(this.x, this.prender(cao.x + CAO.largura / 2 + this.frente - this.vista.l / 2), this.molas[1], 0.16, dt));
    this.y = seguir(this.y, this.altura(cao), this.molas[2], 0.4, dt);
  }
}
