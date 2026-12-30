---
name: talos-engine
description: Diz se vale adotar a Talos Engine, engine em Rust para agentes de IA, e como ter hoje em engines livres o que ela promete, com abertura rápida, simulação determinística e testes em paralelo. Use quando citarem "Talos Engine", "engine para IA", "vibe coding de jogos" ou quiserem que o agente teste o jogo sozinho.
metadata:
  forja-origem: reel
  forja-fontes: talos
  forja-verificacao: conhecimento
---

# Talos Engine

A Talos foi anunciada em 15/12/2026 por Sean Pinnock como engine feita para agentes criarem e testarem jogos. A ideia é boa e o acesso é fechado. O que segue sobre ela vem de três sites de notícia, lidos por busca; o site oficial e os termos não foram abertos. O mais útil do vídeo é a lista de qualidades que ajudam um agente, e quase todas estão disponíveis hoje, de graça.

## Quando usar

- Alguém pergunta se deve usar a Talos.
- O agente escreve o jogo, mas não consegue testá-lo sozinho.

**Não é esta skill:** escolher entre as engines disponíveis (`engine-choice`); montar o fluxo no Godot (`godot-workflow`).

## Situação em 27/12/2026

| Ponto | O que se sabe | Confiança |
|---|---|---|
| Acesso | por convite, com lista de espera | várias fontes concordam |
| Código | fechado; a empresa citada é a Cadarn Inc. | fonte secundária |
| Uso comercial | as reportagens se contradizem; uma diz que os termos do beta proíbem vender ou publicar comercialmente sem acordo por escrito | **confirme nos termos antes de começar** |
| Preço | também contraditório: gratuito até certo faturamento, ou por assento, a partir de março de 2027 | baixa |
| Plataformas | editor no Windows; exporta para Windows e Linux; web em prévia | fonte secundária |
| "2 a 3 vezes mais rápido" | teste interno, sem método publicado | alegação do autor |
| 174 MB e 0,8 s para abrir | texto do vídeo | não verificado |

**Recomendação:** entre na lista se quiser, e não coloque um projeto sério nela agora. Engine fechada, em beta, sem termos comerciais claros é risco de perder o jogo inteiro.

## Peça assim

> Monte em **[Godot 4.8]** um ciclo de teste que o agente rode sozinho: simulação sem janela, com passo fixo e semente, mais rápida que o tempo real; **[4]** instâncias em paralelo com sementes diferentes; saída em texto com resultado e código de erro; e a mesma semente dando o mesmo resultado. Mostre os tempos.

## Como fazer

O que torna uma engine boa para agentes, e como obter agora:

| Qualidade | No Godot 4.8 |
|---|---|
| Abre rápido | `godot --headless --path . --quit` em 0,03 s, medido aqui em 29/12/2026; o executável tem 133 MB |
| Simula mais rápido que o relógio | `--fixed-fps 60` solta a simulação do relógio; o teste de `godot-workflow` prova isso |
| Mesmo resultado sempre | passo fixo e semente; confira comparando dois resumos |
| Várias em paralelo | um processo por semente |
| Tudo em texto | cenas `.tscn`, scripts `.gd` e `project.godot` são texto |

O tempo de abertura é o da engine sem janela. O editor completo demora mais, e a comparação com o número do vídeo não é direta.

1. **Rode sem janela com passo fixo.** Sem `--fixed-fps`, 20 s de jogo levam 20 s. O arquivo de teste é seu. Use como modelo o `demo/teste.gd` de `godot-workflow`, que roda sem janela e sai com 0 ou 1; a semente e o resumo do estado são os passos 2 e 3:

```bash
godot --headless --fixed-fps 60 --path . --script <seu_teste.gd> -- <semente>
```

2. **Passe a semente por argumento** e leia com `OS.get_cmdline_user_args()`.
3. **Resuma o estado** no fim: um número calculado a partir das posições mostra na hora se algo mudou.
4. **Rode em paralelo**, um processo por semente.
5. **Devolva código de saída.** `quit(1)` quando falhar. Procure também por `SCRIPT ERROR` na saída, porque o Godot pode sair com 0 mesmo com erro no script.

Em three.js, o equivalente é Chromium sem janela com passo fixo (veja `automated-playtest`). Na Unity, `-batchmode -nographics`; na Unreal, `-nullrhi` (as duas, não executadas aqui: confirme na sua versão).

## Verifique

- A mesma semente, duas vezes, dá o mesmo resumo. Se não, procure `randf()` sem semente e lógica em `_process`.
- O teste roda em menos de 5 segundos. O agente precisa poder repetir dezenas de vezes.
- Quebre o jogo de propósito: o comando precisa sair com erro.

## Armadilhas

- **Confundir demonstração com produto.** O vídeo mostra trailers; não mostra quanto trabalho humano houve.
- **Inventar API.** A documentação da Talos não é pública. Se um agente escrever código dela de memória, está inventando.
- **Determinismo entre máquinas diferentes** é mais difícil que na mesma máquina. Teste antes de prometer replay.

## Skills vizinhas

`automated-playtest` constrói os testes. `fixed-timestep` garante o determinismo. `engine-choice` compara as opções.

Fontes: vídeo enviado; [AIGamer](https://www.aigamer.gg/news/talos-engine-rust-game-engine-ai-agents), [Gamemeca](https://www.gamemeca.com/en/view.php?gid=1785791) e [Digg](https://digg.com/ai/7iiwkwzh), consultadas por busca em 27/12/2026.
