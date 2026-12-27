---
name: project-memory
description: Mantém o agente coerente entre sessões com um arquivo de contexto do jogo, contendo comandos, convenções, valores ajustados e decisões tomadas. Use ao iniciar um projeto, quando o agente repete erros, desfaz ajustes, inventa pastas, ou quando pedirem "CLAUDE.md", "AGENTS.md" ou "documentar o projeto".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Project memory

Cada sessão do agente começa sem saber que a gravidade é 28 porque 9,8 deixava o pulo flutuante. Sem registro, ele "corrige" para 9,8. A memória do projeto é um arquivo curto com o que não dá para descobrir lendo o código.

## Quando usar

- No primeiro dia do projeto, e sempre que uma decisão custar tempo para ser tomada.
- O agente cometeu o mesmo erro duas vezes.

**Não é esta skill:** o que o jogo é (`game-brief`); guardar o progresso do jogador (`save-system`).

## Peça assim

> Crie o arquivo de contexto do projeto em **[CLAUDE.md]**, com até **[80]** linhas: como rodar, testar e exportar; mapa das pastas; regras do código que você não adivinharia; valores ajustados à mão, com o motivo; e decisões com data. Só escreva o que verificou no repositório. Aponte para o JOGO.md em vez de repetir. Depois, a cada decisão nova, proponha a linha a acrescentar.

## O que entra e o que não entra

| Entra | Não entra |
|---|---|
| comando exato para rodar e testar | o que o código já mostra |
| número ajustado e o porquê | lista de todos os arquivos |
| o que já foi tentado e falhou | regras genéricas ("escreva código limpo") |
| versão da engine e dos addons | tutorial da engine |
| unidade, eixo, escala, taxa de física | histórico de tarefas |

## Modelo

```markdown
# <Jogo>: contexto para agentes
Leia JOGO.md antes de propor mecânica nova.

## Comandos
- Rodar: `...`   Testar: `...` (12 s)   Exportar: `...`

## Mapa
- `src/sim/`: regras do jogo, sem desenho. Testável sem janela.
- `src/visual/`: só lê a simulação. Nunca altera estado.

## Convenções
- 1 unidade = 1 m. Y para cima. Física a 60 Hz.
- Todo sorteio passa por `rng`. `Math.random()` é proibido em `sim/`.

## Valores ajustados jogando (não "corrigir")
| O quê | Valor | Motivo |
|---|---|---|
| gravidade | 28 m/s² | com 9,8 o pulo flutua |
| tolerância de pulo | 0,1 s | testado com 4 pessoas em 12/01 |

## Decisões
- 2026-01-14: sem multiplayer. Dobra o prazo (ver JOGO.md).

## Já tentamos
- Sombra em cascata no celular: 9 ms. Voltamos para luz assada.
```

## Como fazer

1. **Rode os comandos antes de escrevê-los.** Comando errado aqui custa em toda sessão.
2. **Escreva o motivo junto do valor.** Sem motivo, o próximo agente muda.
3. **Mantenha curto.** O arquivo entra no contexto inteiro, sempre. Mova detalhe para `docs/` e aponte.
4. **Um arquivo só.** Claude Code lê `CLAUDE.md`; outros agentes leem `AGENTS.md`. Deixe o conteúdo em um e, no outro, só a referência.
5. **Atualize no mesmo commit** da mudança.
6. **Pode mensalmente.** Apague o que deixou de valer.

## Verifique

- Abra uma sessão nova e peça: "rode os testes e diga a gravidade e por quê". Ela acerta sem procurar.
- Todo comando do arquivo funciona em uma cópia limpa do repositório.
- Menos de 100 linhas.

## Armadilhas

- **Segredos no arquivo.** Chave de API não entra, nem em repositório privado.
- **Arquivo gerado inteiro pela IA** descreve o óbvio. Corte tudo que ela descobriria lendo o código.
- **Regra sem exceção escrita** vira obstáculo. Diga quando não vale.

## Skills vizinhas

`game-brief` define o jogo. `agent-build-loop` usa os comandos. `game-architecture` explica a separação entre simulação e visual.
