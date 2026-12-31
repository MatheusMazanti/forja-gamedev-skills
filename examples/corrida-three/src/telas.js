// Painel de corrida, título, pausa e resultado: HTML por cima do canvas. Aqui só se escreve na página.
import { PISTA } from './sim/pista.js';
import { LUZ, VOLTAS, colocacao, relogio, voltaAtual } from './sim/corrida.js';
import { TEXTOS, tempoEscrito } from './textos.js';
import { nomeEmSvg } from './visual/letreiro.js';

const $ = (id) => document.getElementById(id), COR = ['#ffb35c', '#e8505b', '#ffd23f', '#fff3e0'];

export class Telas {
  /** agir(acao) recebe o data-acao do botão clicado. */
  constructor(opcoes, agir) {
    this.o = opcoes; this.escrito = {}; document.querySelector('#titulo h1').innerHTML = nomeEmSvg();
    document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) agir(b.dataset.acao, b); });
    this.desenharMapa(); $('voltas').innerHTML = '<i></i>'.repeat(VOLTAS); this.traduzir();
  }
  desenharMapa() {
    const { x, z } = PISTA, x0 = Math.min(...x) - 14, z0 = Math.min(...z) - 14, d = `M${x.map((v, i) => `${v.toFixed(0)} ${z[i].toFixed(0)}`).join('L')}Z`, mapa = $('mapa');
    const carro = (i) => `<circle id="ponto${i}" r="${i ? 13 : 18}" fill="${COR[i]}" stroke="#1a1424" stroke-width="${i ? 4 : 6}"/>`; // quem joga é maior, e não só de outra cor
    mapa.setAttribute('viewBox', `${x0} ${z0} ${Math.max(...x) + 14 - x0} ${Math.max(...z) + 14 - z0}`);
    mapa.innerHTML = `<path class="fora" stroke-width="22" d="${d}"/><path class="dentro" stroke-width="7" d="${d}M${x[0]} ${z[0] - 16}V${z[0] + 16}"/>
      <circle id="vulto" r="11" fill="none" stroke="#ffe3b0" stroke-width="5"/>${[3, 2, 1, 0].map(carro).join('')}`;
  }
  t(k) { return TEXTOS[this.o.idioma][k]; }
  hora(s) { return tempoEscrito(s, this.o.idioma); }
  traduzir() {
    const { o } = this, sim = (v) => this.t(v ? 'sim' : 'nao');
    document.documentElement.lang = o.idioma === 'pt' ? 'pt-BR' : 'en'; $('pausar').ariaLabel = this.t('pausar');
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = this.t(e.dataset.t);
    const valores = { imagem: this.t(o.imagem), som: sim(o.som), musica: sim(o.musica), calmo: sim(o.calmo), idioma: '' };
    for (const d of document.querySelectorAll('.opcoes')) {
      const foco = d.contains(document.activeElement) ? document.activeElement.dataset.acao : null;
      d.innerHTML = Object.entries(valores).map(([k, v]) => `<button data-acao="${k}">${this.t(k)}${v && `<b>${v}</b>`}</button>`).join('');
      if (foco) d.querySelector(`[data-acao="${foco}"]`)?.focus(); // o botão nasceu de novo: o foco volta para ele
    }
    this.ajuda();
  }
  ajuda() {
    const texto = this.t({ toque: 'dedos', controle: 'controle' }[document.body.dataset.aparelho] ?? 'teclas');
    for (const p of document.querySelectorAll('.ajuda')) p.textContent = texto;
  }
  modo(m) {
    document.body.dataset.modo = m; for (const id of ['titulo', 'pausa', 'fim']) $(id).hidden = id !== m;
    document.activeElement?.blur(); clearTimeout(this.foco); // na chegada o foco demora: a pessoa ainda está apertando o botão de derrapar
    this.foco = setTimeout(() => document.querySelector('.folha:not([hidden]) .forte')?.focus({ preventScroll: true }), m === 'fim' ? 900 : 0);
  }
  /** Direcional do controle ou setas: anda entre os botões da tela aberta. */
  focar(passo) {
    const l = [...document.querySelectorAll('.folha:not([hidden]) button')]; if (l.length) l[(l.indexOf(document.activeElement) + passo + l.length) % l.length].focus();
  }

  por(id, texto) { if (this.escrito[id] !== texto) { this.escrito[id] = texto; $(id).textContent = texto; } } // só toca na página quando o texto muda
  painel(e, fantasma, melhor) {
    const c = e.carros[0], turbo = c.turbo > 0, v = $('velocidade'), mover = (id, p) => $(id).setAttribute('transform', p ? `translate(${p.x.toFixed(1)} ${p.z.toFixed(1)})` : 'translate(-9999)');
    this.por('posicao', String(colocacao(e))); this.por('volta', `${this.t('volta')} ${voltaAtual(c)}/${VOLTAS}`); this.por('tempo', this.hora(c.chegou ?? relogio(e))); // depois da chegada, o tempo da corrida, que é o da tabela
    this.por('kmh', String(Math.round(Math.hypot(c.vx, c.vz) * 3.6))); this.por('recorde', melhor ? `${this.t('melhor')} ${this.hora(melhor.tempo)}` : '');
    [...$('voltas').children].forEach((i, k) => i.style.setProperty('--feito', Math.min(1, Math.max(0, c.andou / PISTA.total - k)).toFixed(3)));
    v.style.setProperty('--carga', (turbo ? c.turbo / LUZ.segundos : c.luz).toFixed(3)); v.classList.toggle('turbo', turbo); v.classList.toggle('cheia', c.luz >= 1);
    e.carros.forEach((o, i) => mover(`ponto${i}`, o)); mover('vulto', fantasma);
    if (Math.cos(c.ang - PISTA.ang[c.i]) < -0.3 && c.vx > 3 && !this.avisando) this.aviso(this.t('contramao'), 600);
  }
  aviso(html, ms = 2200) {
    const a = $('aviso'); a.innerHTML = html; a.classList.add('on'); this.avisando = true; clearTimeout(this.fimDoAviso);
    this.fimDoAviso = setTimeout(() => { a.classList.remove('on'); this.avisando = false; }, ms);
  }
  conta(texto) {
    const c = $('conta'); c.textContent = texto; c.classList.toggle('longo', String(texto).length > 1); c.classList.remove('bate'); void c.offsetWidth; c.classList.add('bate'); // recomeça a animação
  }
  volta({ numero, tempo }, antes) {
    const dif = antes ? tempo - antes.tempo : 0, sinal = dif < 0 ? '−' : '+', valor = Math.abs(dif).toFixed(2).replace('.', this.o.idioma === 'pt' ? ',' : '.');
    const contra = antes ? `<small>${sinal}${valor}${dif < 0 ? ` · ${this.t('recorde')}` : ''}</small>` : '';
    this.aviso(`${this.t('volta')} ${numero} <em>${this.hora(tempo)}</em>${contra}`, 3200);
  }
  resultado(e, recorde) {
    const eu = e.carros[0], linha = (c) => [colocacao(e, c) + this.t('ord'), c.nome ?? this.t('voce'), c.chegou === null ? '–' : this.hora(c.chegou)].map((v) => `<td>${v}</td>`).join('');
    $('resultado').textContent = this.t(`fim${colocacao(e)}`);
    $('placar').innerHTML = [...e.carros].sort((a, b) => colocacao(e, a) - colocacao(e, b)).map((c) => `<tr class="${c === eu ? 'eu' : ''}">${linha(c)}</tr>`).join('');
    $('suas').innerHTML = eu.voltas.map((v, i) => `<span>${this.t('volta')} ${i + 1}: ${this.hora(v)}</span>`).join(' ') + (recorde ? `<br>${this.t('melhor')}: ${this.hora(recorde.tempo)}` : '');
  }
}
