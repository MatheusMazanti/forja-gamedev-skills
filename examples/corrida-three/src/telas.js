// Painel de corrida, título, pausa e resultado: HTML por cima do canvas. Aqui só se escreve na página.
import { PISTA, giroCurto } from './sim/pista.js';
import { VOLTAS, colocacao, relogio, voltaAtual } from './sim/corrida.js';
import { TEXTOS, tempoEscrito } from './textos.js';
import { nomeEmSvg } from './visual/letreiro.js';

const $ = (id) => document.getElementById(id), COR = ['#ffb35c', '#e8505b', '#ffd23f', '#fff3e0'];

export class Telas {
  /** agir(acao) recebe o data-acao do botão clicado. */
  constructor(opcoes, agir) {
    this.o = opcoes; this.escrito = {}; document.querySelector('#titulo h1').innerHTML = nomeEmSvg();
    document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) agir(b.dataset.acao, b); });
    const { x, z } = PISTA, [x0, x1, z0, z1] = [Math.min(...x), Math.max(...x), Math.min(...z), Math.max(...z)], d = `M${x.map((v, i) => `${v.toFixed(0)} ${z[i].toFixed(0)}`).join('L')}Z`;
    $('mapa').setAttribute('viewBox', `${x0 - 14} ${z0 - 14} ${x1 - x0 + 28} ${z1 - z0 + 28}`);
    $('mapa').innerHTML = `<path class="fora" stroke-width="22" d="${d}"/><path class="dentro" stroke-width="7" d="${d}"/><path class="dentro" stroke-width="7" d="M${x[0]} ${z[0] - 16}V${z[0] + 16}"/><circle id="vulto" r="11" fill="none" stroke="#ffe3b0" stroke-width="5"/>${[3, 2, 1, 0].map((i) => `<circle id="ponto${i}" r="${i ? 13 : 18}" fill="${COR[i]}" stroke="#1a1424" stroke-width="${i ? 4 : 6}"/>`).join('')}`;
    $('voltas').innerHTML = '<i></i>'.repeat(VOLTAS); this.traduzir();
  }
  t(k) { return TEXTOS[this.o.idioma][k]; }
  hora(s) { return tempoEscrito(s, this.o.idioma); }
  traduzir() {
    document.documentElement.lang = this.o.idioma === 'pt' ? 'pt-BR' : 'en'; for (const e of document.querySelectorAll('[data-t]')) e.textContent = this.t(e.dataset.t); $('pausar').ariaLabel = this.t('pausar');
    const o = this.o, sim = (v) => this.t(v ? 'sim' : 'nao'), botoes = [['imagem', this.t('imagem'), this.t(o.imagem)], ['som', this.t('som'), sim(o.som)], ['musica', this.t('musica'), sim(o.musica)], ['calmo', this.t('calmo'), sim(o.calmo)], ['idioma', this.t('idioma'), '']];
    for (const d of document.querySelectorAll('.opcoes')) { const foco = d.contains(document.activeElement) ? document.activeElement.dataset.acao : null; d.innerHTML = botoes.map(([a, nome, v]) => `<button data-acao="${a}">${nome}${v && `<b>${v}</b>`}</button>`).join(''); if (foco) d.querySelector(`[data-acao="${foco}"]`)?.focus(); }
    this.ajuda();
  }
  ajuda() { const a = document.body.dataset.aparelho; for (const p of document.querySelectorAll('.ajuda')) p.textContent = this.t({ toque: 'dedos', controle: 'controle' }[a] ?? 'teclas'); }
  modo(m) {
    document.body.dataset.modo = m; for (const id of ['titulo', 'pausa', 'fim']) $(id).hidden = id !== m;
    const f = document.querySelector('.folha:not([hidden])'); if (f) f.querySelector('.forte').focus({ preventScroll: true }); else document.activeElement?.blur();
  }
  /** Direcional do controle ou setas: anda entre os botões da tela aberta. */
  focar(passo) { const l = [...document.querySelectorAll('.folha:not([hidden]) button')]; if (l.length) l[(l.indexOf(document.activeElement) + passo + l.length) % l.length].focus(); }

  por(id, texto) { if (this.escrito[id] !== texto) { this.escrito[id] = texto; $(id).textContent = texto; } } // só toca na página quando o texto muda
  painel(e, fantasma, melhor) {
    const c = e.carros[0], turbo = c.turbo > 0; this.por('posicao', String(colocacao(e))); this.por('volta', `${this.t('volta')} ${voltaAtual(c)}/${VOLTAS}`); this.por('tempo', this.hora(relogio(e))); this.por('kmh', String(Math.round(Math.hypot(c.vx, c.vz) * 3.6))); this.por('recorde', melhor ? `${this.t('melhor')} ${this.hora(melhor.tempo)}` : '');
    [...$('voltas').children].forEach((i, k) => i.style.setProperty('--feito', Math.min(1, Math.max(0, c.andou / PISTA.total - k)).toFixed(3)));
    const v = $('velocidade'); v.style.setProperty('--carga', (turbo ? c.turbo / 2.4 : c.luz).toFixed(3)); v.classList.toggle('turbo', turbo); v.classList.toggle('cheia', c.luz >= 1);
    e.carros.forEach((o, i) => $(`ponto${i}`).setAttribute('transform', `translate(${o.x.toFixed(1)} ${o.z.toFixed(1)})`)); $('vulto').setAttribute('transform', fantasma ? `translate(${fantasma.x.toFixed(1)} ${fantasma.z.toFixed(1)})` : 'translate(-9999 0)');
    if (Math.cos(giroCurto(c.ang - PISTA.ang[c.i])) < -0.3 && c.vx > 3 && !this.avisando) this.aviso(this.t('contramao'), 600);
  }
  aviso(html, ms = 2200) { const a = $('aviso'); a.innerHTML = html; a.classList.add('on'); this.avisando = true; clearTimeout(this.relogioDoAviso); this.relogioDoAviso = setTimeout(() => { a.classList.remove('on'); this.avisando = false; }, ms); }
  conta(texto) { const c = $('conta'); c.textContent = texto; c.classList.remove('bate'); c.classList.toggle('longo', String(texto).length > 1); void c.offsetWidth; c.classList.add('bate'); }
  volta(ev, antes) { const dif = antes ? ev.tempo - antes.tempo : 0; this.aviso(`${this.t('volta')} ${ev.numero} <em>${this.hora(ev.tempo)}</em>${antes ? `<small>${dif < 0 ? '−' : '+'}${Math.abs(dif).toFixed(2).replace('.', this.o.idioma === 'pt' ? ',' : '.')}${dif < 0 ? ` · ${this.t('recorde')}` : ''}</small>` : ''}`, 3200); }
  resultado(e, recorde) {
    const c = e.carros[0], ordem = [...e.carros].sort((a, b) => colocacao(e, a) - colocacao(e, b)); $('resultado').textContent = this.t(`fim${colocacao(e)}`);
    $('placar').innerHTML = ordem.map((o) => `<tr class="${o === c ? 'eu' : ''}"><td>${colocacao(e, o)}${this.t('ord')}</td><td>${o.nome ?? this.t('voce')}</td><td>${o.chegou === null ? '–' : this.hora(o.chegou)}</td></tr>`).join('');
    $('suas').innerHTML = c.voltas.map((v, i) => `${this.t('volta')} ${i + 1}: ${this.hora(v)}`).join(' · ') + (recorde ? `<br>${this.t('melhor')}: ${this.hora(recorde.tempo)}` : '');
  }
}
