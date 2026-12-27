---
name: game-architecture
description: Organiza o código do jogo separando simulação de desenho, com estados claros, eventos e dados fora do código, para o agente testar sem abrir o jogo. Use ao iniciar um projeto, quando tudo está em um arquivo só, um sistema quebra outro, ou quando pedirem "arquitetura", "ECS", "state machine", "singleton" ou "refatorar o jogo".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Game architecture

A decisão que mais paga em projeto com IA é uma só: as regras do jogo não sabem que existe tela. Assim o agente roda mil partidas em um segundo, encontra o erro e corrige sem adivinhar por captura. O resto é consequência.

## Quando usar

- Começo do projeto, ou quando cada mudança quebra algo longe dali.
- O agente não consegue testar nada sem abrir a engine.

**Não é esta skill:** só o laço de tempo (`fixed-timestep`); desempenho (`performance-triage`); jam de 48 h (um arquivo bagunçado que funciona está ótimo).

## Peça assim

> Reorganize **[jogo]** em três partes: `sim` (regras, sem importar a engine), `visual` (lê a simulação e desenha) e `entrada` (transforma botão em intenção). A simulação avança com `passo(estado, intencoes, dt)`, é determinística com semente e emite eventos. Faça em etapas pequenas, com o jogo rodando em cada uma. Comece por **[o combate]**. Escreva 3 testes que joguem sem tela.

## A forma

```text
entrada → intenções → SIMULAÇÃO (estado + regras, passo fixo) → eventos → som, partículas, interface
                             └── estado ──→ visual (interpola e desenha, nunca altera)
```

| Parte | Pode | Não pode |
|---|---|---|
| Simulação | mudar estado, sortear com semente, emitir evento | tocar som, ler teclado, olhar o relógio |
| Visual | ler estado, reagir a evento, animar | mudar vida, posição de jogo, pontuação |
| Entrada | ler dispositivo, guardar o botão | decidir se o pulo é válido |
| Dados | descrever inimigo, arma, fase | conter lógica |

## Como fazer

1. **Escreva o estado como dado simples:** números, listas, textos. Se dá para salvar em JSON, dá para testar, salvar e repetir.
2. **Uma função de passo**, com a ordem dos sistemas à vista: intenção, movimento, colisão, dano, morte, regras.
3. **Emita eventos** em vez de chamar outros sistemas: `{ tipo: 'dano', alvo, valor }`. Som e partícula escutam.
4. **Máquina de estados** para o fluxo (menu, jogando, pausado, fim) e para personagens. Se há três booleanos que não podem ser verdadeiros juntos, falta uma.
5. **Dados fora do código:** JSON, `Resource`, `ScriptableObject`. Ajustar o inimigo não pede programador.
6. **Escolha a estrutura pelo tamanho:**

| Escala | Estrutura |
|---|---|
| dezenas de objetos | classes simples ou nós da engine |
| centenas, com comportamentos combinados | componentes |
| milhares iguais | ECS ou vetores por campo |

7. **Refatore por partes**, com um teste protegendo cada uma.

## Exemplo

```js
export function passo(e, intencoes, dt) {
  e.eventos.length = 0;
  for (const s of [mover, colidir, aplicarDano, remover, conferirVitoria]) s(e, intencoes, dt);
  return e;
}
// Teste: uma partida inteira sem tela
let e = novoEstado({ semente: 7 });
for (let i = 0; i < 3600 && !e.fim; i++) passo(e, bot(e), 1 / 60);
console.assert(e.fim, 'a partida não termina em 1 minuto');
```

## Verifique

- Uma busca por imports da engine dentro de `sim/` não devolve nada.
- A mesma semente com as mesmas entradas termina no mesmo estado.
- Apague a pasta `visual/`: os testes da simulação ainda passam.
- Acrescentar um inimigo novo mexe só em dados.

## Armadilhas

- **Arquitetura demais, cedo demais.** Barramento, injeção e ECS em jogo de 200 linhas atrasam tudo.
- **Evento para tudo** esconde o fluxo. Dentro da simulação, prefira chamada direta.
- **`GameManager` que sabe de todos** é o arquivo único com outro nome.
- **Física da engine:** quando ela decide o jogo, parte da simulação não roda fora. Aceite e teste sem janela (`godot-workflow`).

## Skills vizinhas

`fixed-timestep` é a base do determinismo. `automated-playtest` aproveita a separação. `save-system` grava o estado.
