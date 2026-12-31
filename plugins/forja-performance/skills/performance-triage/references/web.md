# Performance triage na web

**Prova:** executado em Node. Em `scripts/qualidade.mjs --teste`: a troca de qualidade em nove aparelhos simulados, por até 10 minutos. Em `scripts/gravar.mjs --teste`: um tempo por quadro, com os lentos; a carga antes do primeiro quadro fica fora; no fim, o jogo continua rodando sem a gravação; e o arquivo baixado é o que `quadros.py` lê.

O gravador usa só `renderer.setAnimationLoop`, do three.js. A qualidade automática não depende de biblioteca.

## Gravar (testado em `scripts/gravar.mjs`)

Copie as duas funções para o jogo e rode no aparelho alvo, em build de produção. Elas vêm de [scripts/gravar.mjs](../scripts/gravar.mjs):

```js scripts/gravar.mjs#gravar
/** Grava o tempo de cada quadro por alguns segundos. jogo(t) é o seu laço: atualiza e desenha. */
export function gravarTempos(renderer, jogo, segundos = 30) {
  return new Promise((pronto) => {
    const tempos = []; let inicio, antes;
    renderer.setAnimationLoop((t) => {
      jogo(t);
      const agora = performance.now();
      if (antes === undefined) inicio = agora; // o primeiro quadro só marca a largada: o tempo dele teria a carga dentro
      else tempos.push(agora - antes);
      antes = agora;
      if (agora - inicio < segundos * 1000) return;
      renderer.setAnimationLoop(jogo);
      pronto(tempos);
    });
  });
}

export function baixar(tempos, nome = 'tempos.csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([tempos.map((ms) => ms.toFixed(2)).join('\n')]));
  a.download = nome;
  a.click();
}
```

Troque `renderer.setAnimationLoop(jogo)` por `gravarTempos(renderer, jogo).then((tempos) => baixar(tempos))`. O navegador baixa `tempos.csv` depois de 30 s, e o jogo continua. Anote também `renderer.info.render` e `renderer.info.memory`. Depois:

```bash
python3 scripts/quadros.py tempos.csv --alvo 60
```

## Conferir

O arquivo tem um tempo por linha, e a soma dá os 30 s da gravação. A mediana perto de 16,7 ms em uma tela de 60 Hz é o VSync: ela não diz quanto sobra.

## Qualidade automática (testada em `scripts/qualidade.mjs`)

Copie a classe de [scripts/qualidade.mjs](../scripts/qualidade.mjs). Ela serve para 2D e 3D:

```js scripts/qualidade.mjs#automatica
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
```

## Ligar no laço (não executado aqui)

Resumo do que `src/principal.js` faz na base 3D de `threejs-workflow`, que é testada no Chromium:

```js
const automatica = new QualidadeAutomatica({ nivel: salvo ?? (celular ? 0 : 1), maximo: 2, mudar: (n) => { aplicar(n); salvar(n); } });
// no laço, com o tempo do requestAnimationFrame, e sem Math.min no dt
if (jogando && opcao === 'auto') automatica.quadro(agora - antes);
```

- **Passe o tempo sem corte.** O laço de passo fixo costuma limitar o `dt` a 0,1 ou 0,25 s. Com o corte, a classe não vê a travada inteira. A aba escondida não atrapalha: um quadro de 10 minutos conta como um só.
- **Ao voltar da pausa, chame `automatica.limpar()`:** os primeiros quadros engasgam, e o nível que caiu não volta nesta sessão.
- **O que mudar em cada nível, no three.js:** o teto de `setPixelRatio`, em densidade e em pixels da tela toda (em monitor 4K com densidade 1, só o segundo alivia), ter ou não `EffectComposer`, `shadow.mapSize` e o `count` das `InstancedMesh`. Em Canvas 2D: o teto da densidade, a quantidade de partículas e as luzes.
- **Celular preso a 30 quadros** pela economia de bateria desce até o fim, porque 33 ms parecem lentidão. Se isso incomoda, passe `alvo: 30` no celular.
