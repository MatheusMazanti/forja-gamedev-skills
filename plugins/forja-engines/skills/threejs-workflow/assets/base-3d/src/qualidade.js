// Qualidade pelo tempo de quadro. Cópia fiel da skill performance-triage (scripts/qualidade.mjs), que explica e testa: mude lá primeiro.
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
