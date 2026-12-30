# Input handling no navegador

**Prova:** executado em Node, em `scripts/entrada.mjs --teste`: aperto único, toque curto, memória de 7 passos, perda de foco, zona morta e diagonal.

## O código (testado em `scripts/entrada.mjs`)

[scripts/entrada.mjs](../scripts/entrada.mjs) é um módulo sem dependência:

```js scripts/entrada.mjs#entrada
export class Entrada {
  constructor(guardar = 7) { Object.assign(this, { guardar, agora: 0, seguradas: new Set(), apertos: new Map() }); }   // 7 passos são 0,12 s a 60 por segundo
  ligar(janela) {
    janela.addEventListener('keydown', (e) => { if (!e.repeat) { this.seguradas.add(e.code); this.apertos.set(e.code, this.agora); } });
    janela.addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    janela.addEventListener('blur', () => { this.seguradas.clear(); this.apertos.clear(); });   // senão o personagem anda sozinho ao voltar
    return this;
  }
  /** Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto. */
  consumir(cod) {
    const sim = this.agora - (this.apertos.get(cod) ?? -Infinity) < this.guardar;
    if (sim) this.apertos.delete(cod);
    return sim;
  }
  fimDoPasso() { this.agora++; }
}

export function analogico(g) {                                // navigator.getGamepads()[i], lido a cada quadro
  const [x, y] = g.axes, m = Math.hypot(x, y), k = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.8) / m;
  return [x * k, y * k];
}
```

Uso: `const entrada = new Entrada().ligar(window)`. Em cada passo fixo, `if (noChao && entrada.consumir('Space')) pular()` e, no fim, `entrada.fimDoPasso()`.

## Só no navegador

- **Olhar só a tecla segurada perde toque.** Medido no Chromium com 20 toques de um quadro, física a 30 por segundo e tela a 60: `consumir()` viu 20, e olhar só a tecla segurada viu 10.
- **Atalhos do navegador:** espaço rola a página, Ctrl+W fecha a aba. Use `preventDefault` e evite Ctrl.
