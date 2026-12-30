// Qualidade pelo tempo de quadro. Nada de adivinhar pelo nome da placa: mede, desce rápido e sobe com cuidado.

/** mudar(nivel) troca a qualidade. Desce quando a mediana de 1,5 s passa do limite; sobe depois de três medidas folgadas, e nunca volta ao degrau que já engasgou. */
export class Automatica {
  constructor(nivel, teto, mudar) { Object.assign(this, { nivel, teto, mudar, tempos: [], soma: 0, bons: 0, espera: 40 }); }
  quadro(ms) {
    if (this.espera-- > 0 || ms > 400) return; // os primeiros quadros depois de uma troca compilam shader, e aba escondida não é lentidão
    this.tempos.push(ms); this.soma += ms; if (this.soma < 1500 || this.tempos.length < 20) return;
    const t = this.tempos.sort((a, b) => a - b), meio = t[t.length >> 1], quase = t[Math.floor(t.length * 0.9)]; this.tempos = []; this.soma = 0;
    if (meio > 21) { // menos de 48 quadros por segundo
      this.bons = 0; if (this.nivel > 0) { this.teto = this.nivel - 1; this.ir(this.nivel - 1); }
    } else if (quase >= 18.5) this.bons = 0; else if (++this.bons >= 3 && this.nivel < this.teto) this.ir(this.nivel + 1);
  }
  ir(n) { Object.assign(this, { nivel: n, espera: 40, bons: 0 }); this.mudar(n); }
}
