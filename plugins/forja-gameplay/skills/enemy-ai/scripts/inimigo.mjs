#!/usr/bin/env node
// Inimigo com percepção que acumula, máquina de estados e vez de atacar compartilhada pelo grupo.   Uso: node inimigo.mjs --teste

/** Limita quantos atacam juntos. Sem isso, cinco inimigos batem no mesmo quadro. */
export class Vez { constructor(n = 2) { this.n = n; this.donos = new Set(); } pedir(q) { if (this.donos.has(q)) return true; if (this.donos.size >= this.n) return false; this.donos.add(q); return true; } soltar(q) { this.donos.delete(q); } }

export const AJUSTE = { visao: 12, cone: Math.cos((55 * Math.PI) / 180), perto: 2.5, tempoNotar: 0.6, memoria: 3, alcance: 1.8, aviso: 0.45, golpe: 0.15, descanso: 0.9, andar: 1.5, correr: 4 };

export class Inimigo {
  constructor(x, z, vez, a = AJUSTE) { Object.assign(this, { x, z, dx: 1, dz: 0, vez, a, estado: 'patrulha', t: 0, alerta: 0, semVer: 0, ultimo: null, acertou: 0, eventos: [] }); }
  mudar(e) { this.estado = e; this.t = 0; this.eventos.push(e); if (e !== 'aviso' && e !== 'golpe' && e !== 'descanso') this.vez.soltar(this); }
  ve(j, bloqueado) { const dx = j.x - this.x, dz = j.z - this.z, d = Math.hypot(dx, dz); if (bloqueado || d > this.a.visao) return false; return d < this.a.perto || (dx * this.dx + dz * this.dz) / (d || 1) > this.a.cone; }
  ir(p, v, dt) { const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz); if (d < 1e-3) return 0; this.dx = dx / d; this.dz = dz / d; const s = Math.min(d, v * dt); this.x += this.dx * s; this.z += this.dz * s; return d; }
  /** jogador: {x,z}; bloqueado: resultado do raycast de visão, feito pela engine. */
  passo(j, bloqueado, dt) {
    const a = this.a, d = Math.hypot(j.x - this.x, j.z - this.z), ve = this.ve(j, bloqueado); this.t += dt;
    // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
    this.alerta = Math.max(0, Math.min(1, this.alerta + (ve ? (dt / a.tempoNotar) * (d < a.visao / 2 ? 1.6 : 1) : -dt / 2)));
    if (ve) { this.ultimo = { x: j.x, z: j.z }; this.semVer = 0; } else this.semVer += dt;
    switch (this.estado) {
      case 'patrulha': if (this.alerta >= 1) this.mudar('perseguir'); break;
      case 'perseguir':
        if (this.semVer > a.memoria) { this.mudar('procurar'); break; }
        if (d <= a.alcance && ve) { if (this.vez.pedir(this)) this.mudar('aviso'); } else this.ir(this.ultimo, a.correr, dt); break; // persegue onde viu por último, não onde o jogador está
      case 'procurar': if (this.alerta >= 1 && ve) this.mudar('perseguir'); else if (this.ir(this.ultimo, a.andar, dt) < 0.2 && this.t > 4) this.mudar('patrulha'); break;
      case 'aviso': if (this.t >= a.aviso) this.mudar('golpe'); break;             // animação de preparo: o jogador lê e reage
      case 'golpe': if (this.t >= a.golpe) { if (d <= a.alcance * 1.1) this.acertou++; this.mudar('descanso'); } break;
      case 'descanso': if (this.t >= a.descanso) this.mudar('perseguir'); break;   // janela para o jogador revidar
    }
  }
}

function testar() {
  const certo = (c, m) => { if (!c) throw new Error(m); }, dt = 1 / 60, rodar = (i, j, s, b = false) => { for (let k = 0; k < s * 60; k++) i.passo(typeof j === 'function' ? j(k / 60) : j, b, dt); };
  let i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 10, z: 0 }, 0.3); certo(i.estado === 'patrulha', 'notou instantaneamente');
  rodar(i, { x: 10, z: 0 }, 0.6); certo(i.estado !== 'patrulha', 'não notou o jogador à frente');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: -8, z: 0 }, 3); certo(i.estado === 'patrulha', 'viu pelas costas');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 8, z: 0 }, 5, true); certo(i.estado === 'patrulha', 'viu através da parede');
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 6, z: 0 }, 1); rodar(i, { x: 6, z: 9 }, 12, true); certo(i.eventos.includes('procurar') && i.estado === 'patrulha' && Math.abs(i.z) < 1, `deveria procurar onde viu e desistir: ${i.eventos}`);
  i = new Inimigo(0, 0, new Vez()); rodar(i, { x: 3, z: 0 }, 6); certo(i.acertou > 1, 'nunca acerta parado'); certo(i.eventos.every((e, k) => e !== 'golpe' || i.eventos[k - 1] === 'aviso'), 'golpe sem aviso');
  const vez = new Vez(2), grupo = Array.from({ length: 6 }, (_, k) => new Inimigo(0, (k - 2.5) * 0.4, vez)); let max = 0;
  for (let k = 0; k < 900; k++) { for (const g of grupo) g.passo({ x: 2, z: 0 }, false, dt); max = Math.max(max, grupo.filter((g) => ['aviso', 'golpe'].includes(g.estado)).length); }
  certo(max === 2, `${max} atacaram juntos`); certo(grupo.filter((g) => g.acertou).length >= 3, 'a vez não circula no grupo');
  console.log('ok: percepção gradual, costas e parede respeitadas, golpe sempre com aviso, no máximo 2 atacando');
}
if (process.argv.includes('--teste')) testar(); else if (process.argv[1]?.endsWith('inimigo.mjs')) console.log('node inimigo.mjs --teste');
