---
name: name-the-technique
description: Traduz pedido vago ("deixa realista", "tá feio", "corrige o lag", "deixa mais divertido") no termo técnico que resolve, com alvo, número e prova. Use sempre que a pessoa descrever um sintoma ou uma vontade em vez de uma técnica, ou quando um pedido genérico à IA deu resultado genérico.
metadata:
  forja-origem: reel
  forja-fontes: turbo, lag, hover, rally
  forja-verificacao: conhecimento
---

# Name the technique

É a ideia central de quatro dos sete vídeos: "make it realistic" e "fix the lag" quase não informam nada, e o nome da técnica informa tudo. Quem escreve "soft shadows com sol a 25°" recebe um pedaço de engenharia conhecido, com parâmetros que dá para conferir. Esta skill é a ponte entre como a pessoa fala e o que o agente precisa fazer.

## Quando usar

- O pedido traz adjetivo no lugar de técnica: bonito, realista, vivo, leve, divertido.
- A primeira tentativa saiu genérica e a vontade é repetir o pedido com mais ênfase.

**Não é esta skill:** o pedido já é técnico (vá à skill); são muitas melhorias visuais de uma vez (`visual-upgrade-ladder` dá a ordem); lentidão sem medição (`performance-triage` antes de escolher o termo).

## Peça assim

> Não aplique nada ainda. O jogo **[corrida]** parece **[de brinquedo]**. Olhe a captura **[arquivo]** e liste as 5 maiores causas, cada uma com: o que se vê, o nome da técnica que resolve, onde aplicar e como provar que funcionou. Ordene por impacto dividido por esforço. Depois aplique só a primeira e me mostre antes e depois.

## Como fazer

1. **Olhe antes de responder.** Captura, vídeo ou o jogo rodando. Diagnóstico sem imagem é chute.
2. **Descreva o sintoma em uma frase visível:** "os carros parecem flutuar", e não "falta realismo".
3. **Ache o termo** na tabela. Se houver dois candidatos, escolha pela causa, não pelo efeito.
4. **Monte o pedido com cinco partes:** técnica + alvo + número + o que não mudar + prova.
5. **Aplique uma por vez.** Com doze mudanças juntas, ninguém sabe qual ajudou nem qual estragou.
6. **Confirme com a pessoa** quando a tradução mudar o estilo. "Bonito" pode ser estilizado.

## Dicionário: imagem

| A pessoa diz | O que costuma faltar | Skill |
|---|---|---|
| "parece papel", "chão liso" | variação de cor em várias escalas | `procedural-noise` |
| "parece plástico" | relevo fino, brilho variado | `normal-maps`, `roughness-maps` |
| "parece bloco de brinquedo" | materiais coerentes; silhueta | `pbr-textures`, `high-poly-hero` |
| "os carros flutuam" | sombra projetada e de contato | `soft-shadows`, `ambient-occlusion` |
| "a pintura não brilha" | segunda camada de verniz | `clear-coat` |
| "não parece molhado" | contraste de roughness e reflexo | `roughness-maps`, `planar-reflections` |
| "a neve parece gesso" | luz entrando no material | `subsurface-scattering` |
| "sem clima", "luz chapada" | céu HDR, sol baixo | `hdri-sky` |
| "sem profundidade" | névoa e luz no ar | `volumetric-light` |
| "o neon não brilha" | emissivo acima de 1 com bloom | `emissive-bloom` |
| "tudo estourado", "lavado" | curva de tom e exposição | `tone-mapping` |
| "falta cara de filme" | tom de sombra e luz separados | `color-grading` |
| "não parece rápido" | FOV, câmera baixa, borrão | `camera-systems`, `motion-blur` |
| "a rua está vazia" | peças instanciadas com regra | `procedural-instancing` |
| "a poeira parece bolinha" | partículas macias em camadas | `particles` |

## Dicionário: desempenho e peso

| A pessoa diz | Pergunta que decide | Skill |
|---|---|---|
| "tá travando" | é constante ou engasga? | `performance-triage`, sempre primeiro |
| "trava quando atiro" | cria objetos no disparo? | `object-pooling` |
| "pesa mesmo olhando a parede" | desenha o que está atrás? | `occlusion-culling` |
| "não melhora olhando para o chão" | lote grande demais? | `frustum-culling` |
| "cidade ao fundo pesa" | triângulo menor que pixel? | `level-of-detail`, `billboard-impostors` |
| "muitas lâmpadas" | elas se mexem? | `light-baking` |
| "o build está enorme" | imagem, malha, som ou código? | `texture-compression`, `mesh-quantization`, `audio-synthesis`, `tree-shaking` |

## Dicionário: jogar

| A pessoa diz | O que costuma faltar | Skill |
|---|---|---|
| "não é divertido" | o ciclo principal não recompensa | `core-loop` |
| "bater não tem peso" | pausa, som, reação do alvo | `game-feel` |
| "o pulo é ruim" | tolerâncias e curva de gravidade | `character-controller` |
| "o carro parece sabão" | curva de aderência | `vehicle-handling` |
| "ninguém entende o que fazer" | ensino por ação | `onboarding-tutorial` |
| "ficou fácil ou difícil demais" | simulação da curva | `difficulty-balance` |
| "o inimigo é burro" | percepção e aviso antes do ataque | `enemy-ai` |

## Exemplo

- Antes: "Deixa a pista mais realista."
- Depois: "Aplique **roughness map** na pista de `Pista.tsx`: poças em 0,06, seco de 0,78 a 0,92, transição de 5 cm, nos pontos baixos do height map. Não mude cor nem câmera. Mostre antes e depois contra a luz."

## Verifique

- O pedido final cita técnica, alvo, número, limite e prova. Se falta um, complete.
- Alguém que não viu a conversa conseguiria executar.
- O resultado atacou o sintoma descrito no passo 2.

## Armadilhas

- **Termo certo no problema errado.** "Bloom" em cena sem emissivo só embaça a imagem.
- **Lista de palavras mágicas.** Colar 12 termos no prompt faz a IA aplicar todos pela metade.
- **Confundir estilo com defeito.** Jogo low-poly pode estar certo do jeito que está.

## Skills vizinhas

`visual-upgrade-ladder` ordena várias melhorias. `agent-build-loop` define o ciclo de aplicar e conferir. `forja` é o índice completo.
