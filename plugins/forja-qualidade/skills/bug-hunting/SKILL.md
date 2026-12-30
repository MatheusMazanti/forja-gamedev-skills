---
name: bug-hunting
description: Encontra a causa de defeito difícil de jogo com reprodução, hipótese, medição e bisseção, em vez de tentativa e erro. Use quando o erro é intermitente, "às vezes acontece", o agente já tentou corrigir duas vezes, o jogo fecha sozinho, há NaN, memória crescendo, ou quando pedirem "debug" ou "achar o bug".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento, script
---

# Bug hunting

Agentes têm um vício: leem o erro, imaginam a causa e já corrigem. Quando acertam, é ótimo. Quando erram, deixam um remendo e o defeito original. Depois da segunda tentativa, a regra muda: ninguém altera o código até conseguir provocar o erro por vontade própria.

## Quando usar

- A mesma correção falhou duas vezes.
- "Às vezes", "só no computador dele", "depois de um tempo".

**Não é esta skill:** achar defeitos desconhecidos (`automated-playtest`); lentidão (`performance-triage`).

## Peça assim

> O defeito: **[o personagem às vezes atravessa o chão ao pousar do elevador]**. Não corrija ainda. Primeiro reproduza com um teste que falhe em mais de 50% das vezes. Depois liste **[3]** hipóteses com o que cada uma prevê, e meça para descartar. Quando achar a causa, explique em uma frase, corrija na origem, mostre o teste passando e procure o mesmo erro em outros lugares.

## Como fazer

1. **Descreva com precisão:** o que se esperava, o que aconteceu, onde, versão e aparelho.
2. **Reproduza.** Fixe a semente, grave as entradas, aumente a chance (câmera lenta, 10 vezes mais objetos, FPS travado em 20).
3. **Reduza.** Corte metade da cena. O defeito continua? Corte de novo.
4. **Formule hipóteses que possam ser derrubadas:** "se for ordem de atualização, some ao trocar a ordem".
5. **Meça no ponto.** Um log com quadro, objeto e valor. Desenhe formas de colisão, vetores e estados na tela.
6. **Use a bisseção** quando antes funcionava: `git bisect start`, `git bisect bad`, `git bisect good <commit>` e `git bisect run <comando do teste>`.
7. **Corrija a causa,** não o sintoma. `if (x !== null)` em volta do erro só o esconde.
8. **Deixe o teste** no projeto e procure irmãos do defeito.

## Suspeitos comuns

| Sintoma | Olhe primeiro |
|---|---|
| Muda com o monitor ou o FPS | uso de `dt`, `lerp` por quadro (`fixed-timestep`) |
| Só na segunda partida | estado global, sinal conectado de novo, piscina suja (`object-pooling`) |
| Só no build final | caminho com maiúscula, asset não incluído, código removido |
| Atravessa parede | velocidade maior que a espessura por passo (`jolt-physics`) |
| Tudo some da tela | `NaN` na posição ou na câmera; procure divisão por zero e normalização de vetor nulo |
| Piora com o tempo | objetos, sinais ou texturas que não são liberados |
| Um quadro de atraso | ordem entre lógica, física, animação e câmera |
| Só em um celular | precisão do shader, memória, formato de textura |

O `NaN` nasce em um lugar e aparece em outro: a nave divide por zero, e quem some é a câmera. Esta armadilha para o jogo no quadro certo. Copie [scripts/checar.mjs](scripts/checar.mjs) para o projeto e use só no desenvolvimento:

```js scripts/checar.mjs#checar
const avisados = new Set();
// Chame depois de cada sistema que mexe no objeto: checar(nave.position, 'nave, depois da física')
export function checar(vetor, nome) {
  const ruim = ['x', 'y', 'z', 'w'].filter((k) => k in vetor && !Number.isFinite(vetor[k])); // em 2D não há z
  if (!ruim.length || avisados.has(nome)) return; // o NaN se espalha: só o primeiro aviso interessa
  avisados.add(nome);
  console.trace(`${nome}: ${ruim.map((k) => `${k} = ${vetor[k]}`).join(', ')}`);
  debugger; // com as ferramentas do navegador abertas, o jogo para nesta linha
}
```

No autoteste, a divisão por zero acontece no quadro 37 e é pega ali. Sem a armadilha, só se vê no quadro 60, quando a câmera passa a seguir a nave.

## Verifique

- O teste falha sem a correção e passa com ela.
- A causa cabe em uma frase, com o porquê.
- A correção é menor que a investigação.
- O defeito não voltou em 100 repetições.

## Armadilhas

- **Mudar três coisas de uma vez.** Funcionou, e ninguém sabe qual foi.
- **Reiniciar para resolver** apaga a pista.
- **Culpar a engine** antes de ter um projeto vazio que mostre o erro.
- **Log em todo quadro** esconde o que importa e altera o tempo.

## Skills vizinhas

`agent-build-loop` evita chegar aqui. `automated-playtest` entrega a semente. `game-architecture` torna o defeito reproduzível.
