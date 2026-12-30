#!/usr/bin/env node
// Escolhe a qualidade da imagem pelo tempo de quadro, com o jogo rodando. Não depende de engine: copie a classe para o jogo.
// Uso aqui: node qualidade.mjs --teste

// trecho: automatica
/** nivel: onde começa, e 0 é o mais leve. maximo: o nível mais alto. alvo: o FPS que o jogo quer. mudar(nivel): aplica a troca. */
export class QualidadeAutomatica {
  constructor({ nivel, maximo, alvo = 60, mudar }) {
    Object.assign(this, { nivel, maximo, mudar, lento: 1250 / alvo, folgado: 1110 / alvo }); // em ms: 20,8 e 18,5 para 60 FPS
    this.limpar();
  }
  /** Joga fora a medida em curso. */
  limpar() { this.tempos = []; this.soma = 0; this.boas = 0; this.pular = 5; }

  /** Uma vez por quadro, só com a partida andando: menu parado não diz nada. ms: o tempo desde o quadro anterior, sem corte. */
  quadro(ms) {
    if (this.pular > 0) { this.pular--; return; }            // os primeiros quadros depois da troca compilam shader
    this.tempos.push(ms); this.soma += ms;
    if (this.soma < 1500 || this.tempos.length < 8) return;  // decide a cada 1,5 s
    const t = this.tempos.sort((a, b) => a - b), em = (parte) => t[Math.floor(t.length * parte)];
    this.tempos = []; this.soma = 0;
    if (em(0.75) > this.lento) {                             // um quarto dos quadros atrasou. A mediana só acusaria com metade
      this.boas = 0;
      if (this.nivel > 0) { this.maximo = this.nivel - 1; this.ir(this.nivel - 1); } // não volta ao nível que engasgou: é o que impede o vaivém
    } else if (em(0.9) > this.folgado) this.boas = 0;
    else if (++this.boas >= 3 && this.nivel < this.maximo) this.ir(this.nivel + 1);
  }
  ir(nivel) { this.nivel = nivel; this.limpar(); this.mudar(nivel); }
}
// fim: automatica

/** Um aparelho de mentira com VSync: o quadro sai no múltiplo do intervalo da tela que couber o trabalho daquele nível. */
function aparelho({ trabalho, comeco = 1, segundos = 600, hz = 60, alvo, ruido = 0.4, compila = 0, atraso = () => false }) {
  const trocas = [], a = new QualidadeAutomatica({ nivel: comeco, maximo: trabalho.length - 1, alvo, mudar: (n) => { trocas.push([t / 1000, n]); desde = 0; } });
  let t = 0, desde = 0, semente = 7; const sorte = () => (semente = semente * 16807 % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; t < segundos * 1000; i++) {
    const vezes = Math.ceil(trabalho[a.nivel] * hz / 1000 - 1e-6) + (atraso(i, a.nivel) ? 1 : 0), ms = vezes * 1000 / hz + sorte() * ruido + (desde++ < 3 ? compila : 0);
    t += ms; a.quadro(ms);
  }
  return { nivel: a.nivel, trocas, a };
}

function testar() {
  const exigir = (ok, caso) => { if (!ok) throw new Error(caso); }, conta = ({ nivel, trocas }) => `nível ${nivel}, trocas: ${trocas.length}${trocas.slice(0, 4).map(([t, n]) => `, para ${n} aos ${t.toFixed(1)} s`).join('')}`;
  let r = aparelho({ trabalho: [5, 8, 12] }); const subiu = r.trocas[0]?.[0];
  exigir(r.nivel === 2 && r.trocas.length === 1 && subiu > 4 && subiu < 6, `aparelho forte sobe uma vez, depois de três medidas boas: ${conta(r)}`);
  r = aparelho({ trabalho: [8, 14, 20] });
  exigir(r.nivel === 1 && r.trocas.length === 2, `aparelho do meio tenta subir uma vez, volta e fica, em 10 minutos: ${conta(r)}`);
  r = aparelho({ trabalho: [14, 30, 45], comeco: 2 }); const desceu = r.trocas.at(-1)?.[0];
  exigir(r.nivel === 0 && r.trocas.length === 2 && desceu < 4, `aparelho fraco vai do nível 2 ao 0 em menos de 4 s: ${conta(r)}`);
  r = aparelho({ trabalho: [8, 12, 14], atraso: (i, n) => n > 0 && i % 10 < 3 });
  exigir(r.nivel === 0, `com 3 quadros atrasados em cada 10, desce: ${conta(r)}`);
  r = aparelho({ trabalho: [5, 8, 12], atraso: (i) => i % 20 < 3 });
  exigir(r.nivel === 1 && !r.trocas.length, `com 3 quadros atrasados em cada 20, nem sobe nem desce: ${conta(r)}`);
  for (const [comeco, atraso] of [[0, (i) => i % 270 >= 180], [1, (i) => i % 270 >= 150 && i % 5 === 0]]) { // a cada duas medidas boas, uma ruim ou uma mais ou menos
    r = aparelho({ trabalho: [5, 8, 12], comeco, atraso });
    exigir(!r.trocas.length, `medidas boas que não são seguidas não fazem subir do nível ${comeco}: ${conta(r)}`);
  }
  r = aparelho({ trabalho: [5, 8, 12], comeco: 2, segundos: 80, atraso: (i) => i > 3600 }); const caiu = r.trocas[0]?.[0] - 60;
  exigir(r.nivel === 0 && caiu < 4, `depois de um minuto bom, a lentidão ainda aparece em menos de 4 s: ${caiu.toFixed(1)} s`);
  r = aparelho({ trabalho: [90, 150, 400], comeco: 2, segundos: 20 });
  exigir(r.nivel === 0, `aparelho muito lento, a 2 quadros por segundo, também desce: ${conta(r)}`);
  r = aparelho({ trabalho: [14, 16, 30], comeco: 2, compila: 600 });
  exigir(r.nivel === 1, `o engasgo de compilar shader depois da troca não derruba mais um nível: ${conta(r)}`);
  r = aparelho({ trabalho: [8, 12, 14], segundos: 60 }); const antes = r.trocas.length; r.a.limpar(); for (let i = 0; i < 5; i++) r.a.quadro(16.7); r.a.quadro(600000); for (let i = 0; i < 400; i++) r.a.quadro(16.7);
  exigir(r.a.nivel === 2 && r.trocas.length === antes, 'dez minutos com a aba escondida não contam como lentidão');
  r = aparelho({ trabalho: [20, 25, 30], alvo: 30 });
  exigir(r.nivel === 2 && r.trocas.length === 1, `com alvo de 30 FPS, 33 ms por quadro está bom: ${conta(r)}`);
  r = aparelho({ trabalho: [3, 5, 8], hz: 120 });
  exigir(r.nivel === 2, `em tela de 120 Hz, sobe do mesmo jeito: ${conta(r)}`);
  console.log(`ok: sobe aos ${subiu.toFixed(1)} s, desce do 2 ao 0 em ${desceu.toFixed(1)} s, e não oscila em 10 minutos`);
}

const argv = globalThis.process?.argv ?? []; // no navegador não existe process
if (argv[1]?.endsWith('qualidade.mjs')) argv.includes('--teste') ? testar() : console.log('node qualidade.mjs --teste   (no jogo, copie a classe QualidadeAutomatica)');
