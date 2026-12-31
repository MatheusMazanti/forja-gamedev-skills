---
name: game-architecture
description: Organiza o código do jogo separando regra de desenho, para testar sem abrir o jogo, e traz um jogo web 2D pronto para copiar. Use ao iniciar um projeto, quando está tudo em um arquivo só, um sistema quebra outro, ou quando pedirem "arquitetura", "ECS", "state machine", "refatorar" ou "jogo em HTML".
metadata:
  forja-origem: complementar
  forja-verificacao: script, demo
---

# Game architecture

A decisão que mais paga em projeto com IA é uma só: as regras do jogo não sabem que existe tela. Assim o agente joga partidas inteiras em milissegundos, encontra o erro e corrige sem adivinhar por captura. O resto é consequência.

## Quando usar

- Começo do projeto, ou quando cada mudança quebra algo longe dali.
- O agente não consegue testar nada sem abrir a engine.
- Jogo web em 2D sem biblioteca, do zero ou de um `index.html` só: abra [references/web.md](references/web.md) e copie o começo pronto.

**Não é esta skill:** só o laço de tempo (`fixed-timestep`); desempenho (`performance-triage`); jam de 48 h (um arquivo bagunçado que funciona está ótimo); jogo por turnos, tático ou de cartas (`turn-based-systems`).

## Peça assim

> Reorganize **[jogo]** em três partes: `sim` (regras, sem importar a engine), `visual` (lê a simulação e desenha) e `entrada` (transforma botão em intenção). A simulação avança com `passo(estado, intencoes, dt)`, é determinística com semente e só acrescenta eventos em uma fila, que o visual esvazia uma vez por quadro. Faça em etapas pequenas, com o jogo rodando em cada uma. Comece por **[o combate]**. Escreva 3 testes que joguem sem tela e saiam com código diferente de zero quando falharem.

## A forma

```text
entrada → intenções → SIMULAÇÃO (estado + regras, passo fixo) → fila de eventos → som, partículas, interface
                             └── estado ──→ visual (interpola e desenha, nunca altera)
```

| Parte | Pode | Não pode |
|---|---|---|
| Simulação | mudar estado, sortear com semente, emitir evento | tocar som, ler teclado, olhar o relógio |
| Visual | ler estado, esvaziar a fila de eventos, animar | mudar vida, posição de jogo, pontuação |
| Entrada | ler dispositivo, guardar o botão | decidir se o pulo é válido |
| Dados | descrever inimigo, arma, fase | conter lógica |

## Como fazer

1. **Escreva o estado como dado simples:** números, listas, textos. Se dá para salvar em JSON, dá para testar, salvar e repetir.
2. **Uma função de passo**, com a ordem dos sistemas à vista: intenção, movimento, colisão, dano, morte, regras.
3. **Emita eventos** em vez de chamar som e partícula: `{ tipo: 'dano', alvo, x }`. A simulação só acrescenta na fila.
4. **Esvazie a fila uma vez por quadro**, depois de todos os passos daquele quadro. Com simulação a 60 Hz, um quadro a 20 FPS traz três passos, e a maioria dos quadros a 144 FPS não traz nenhum.
5. **Máquina de estados** para o fluxo (menu, jogando, pausado, fim) e para personagens. Se há três booleanos que não podem ser verdadeiros juntos, falta uma.
6. **Dados fora do código:** JSON, `Resource`, `ScriptableObject`. Ajustar o inimigo não pede programador.
7. **Escolha a estrutura pelo tamanho:**

| Escala | Estrutura |
|---|---|
| dezenas de objetos | classes simples ou nós da engine |
| centenas, com comportamentos combinados | componentes |
| milhares iguais | ECS ou vetores por campo |

8. **Refatore por partes**, com um teste protegendo cada uma.

## Código

**Navegador, sem biblioteca:** [references/web.md](references/web.md) explica o jogo pequeno e completo de `assets/web-2d/`, executado no Chromium: tela nítida que gira, passo fixo, pausa, som, telas, recorde e toque. [scripts/comecar.mjs](scripts/comecar.mjs) copia tudo para uma pasta nova.

Em qualquer engine, [scripts/partida.mjs](scripts/partida.mjs) é um jogo mínimo que roda: dados, simulação, entrada (um bot), visual de texto e a ligação entre eles. Abra ao começar um projeto e copie a forma, não o jogo. Os trechos abaixo saem dele.

A simulação avança um passo e nunca limpa a fila:

```js scripts/partida.mjs#passo
/** Um passo da simulação. Só acrescenta eventos: quem esvazia a fila é quem escuta. */
export function passo(e, intencao, dt) {
  if (e.fim) return e;
  e.tempo += dt;
  for (const sistema of [nascer, mover, golpear, morder, remover, conferirFim]) sistema(e, intencao, dt);
  return e;
}
```

O laço liga as partes. Interpolação e proteção contra travada estão em `fixed-timestep`:

```js scripts/partida.mjs#laco
export function criarLaco({ estado, entrada, visual, dt = 1 / 60 }) {
  let acumulado = 0;
  return (decorrido) => {
    acumulado += Math.min(decorrido, 0.25);
    for (; acumulado >= dt - 1e-9; acumulado -= dt) passo(estado, entrada(estado), dt); // nenhum, um ou vários passos
    visual.quadro(estado, estado.eventos.splice(0)); // esvazia a fila uma vez, depois de todos os passos do quadro
  };
}
```

A partida automática joga sem tela e lança erro se uma regra quebrar ou a partida não terminar. Erro lançado faz o Node sair com código 1, e o CI fica vermelho:

```js scripts/partida.mjs#jogar
export function jogar({ semente, limite = 60 }) {
  const e = novoEstado({ semente }), eventos = [];
  for (let i = 0; i < limite * 60 && !e.fim; i++) {
    passo(e, bot(e), 1 / 60);
    eventos.push(...e.eventos.splice(0));
    assert.ok(e.jogador.vida <= DADOS.jogador.vida && Math.abs(e.jogador.x) <= DADOS.borda, `semente ${semente}: regra quebrada em ${e.tempo.toFixed(2)} s`);
  }
  assert.ok(e.fim, `semente ${semente}: a partida não terminou em ${limite} s de jogo`);
  return { estado: e, eventos };
}
```

```bash
node scripts/partida.mjs --partidas 1000   # joga as sementes 1 a 1000 e mostra vitórias, derrotas e a velocidade
```

Neste jogo mínimo saem cerca de 2.700 partidas por segundo, de 15 s de jogo cada (mediana de 10 rodadas do comando acima, Node 22, um núcleo de Xeon a 2,3 GHz). O seu jogo fará mais contas: meça com o mesmo comando antes de decidir quantas partidas o CI joga.

## Verifique

- Quebre uma regra de propósito: o comando da partida automática sai com código diferente de zero (`echo $?`).
- Uma busca por imports da engine dentro de `sim/` não devolve nada.
- A mesma semente com as mesmas entradas termina no mesmo estado.
- Apague a pasta `visual/`: os testes da simulação ainda passam.
- Acrescentar um inimigo novo mexe só em dados.
- `node scripts/partida.mjs --teste` confere o mesmo no jogo mínimo: cada evento é ouvido uma vez a 20, 60 e 144 FPS, e o estado final é igual nos três.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs game-architecture` e `node bancada/visual.mjs game-architecture`.

## Armadilhas

- **Limpar a fila no começo do passo.** No jogo mínimo, dos 59 eventos de uma partida, o visual ouve só 15 a 20 FPS, porque o passo seguinte apaga os do anterior. A 144 FPS ouve 137, porque relê a fila em quadros sem passo. A 60 FPS dá certo, e o defeito passa despercebido.
- **`console.assert` em teste de Node** só imprime: o processo termina com código 0 e o CI fica verde. Use `node:assert`.
- **Arquitetura demais, cedo demais.** Barramento, injeção e ECS em jogo de 200 linhas atrasam tudo.
- **Evento para tudo** esconde o fluxo. Dentro da simulação, prefira chamada direta.
- **`GameManager` que sabe de todos** é o arquivo único com outro nome.
- **Física da engine:** quando ela decide o jogo, parte da simulação não roda fora. Aceite e teste sem janela (`godot-workflow`).

## Skills vizinhas

`fixed-timestep` é a base do determinismo. `automated-playtest` aproveita a separação. `save-system` grava o estado.
