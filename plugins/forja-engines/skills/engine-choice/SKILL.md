---
name: engine-choice
description: Escolhe a engine ou biblioteca do jogo (Godot, Unity, Unreal, three.js, Phaser ou outra) pelo tipo de jogo, plataforma, licença e pelo quanto um agente consegue trabalhar nela. Use no início do projeto, ou quando perguntarem "qual engine usar", "Godot ou Unity", "dá para fazer no navegador" ou "vale a pena migrar".
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento
---

# Engine choice

Com um agente escrevendo código, o critério muda. Além de gráficos e plataforma, conta se o projeto é texto, se roda sem janela e se dá para testar por comando. Uma engine em que o agente trabalha às cegas custa mais que uma com menos recursos.

Godot e three.js foram executados e medidos aqui. O que esta página diz de Unity e Unreal não foi executado aqui: confirme na sua versão.

## Quando usar

- Projeto novo, ou protótipo que vai virar projeto.
- Dúvida sobre migrar.

**Não é esta skill:** a engine já foi escolhida (vá ao fluxo dela: `godot-workflow`, `godot-csharp`, `threejs-workflow`, `phaser-workflow`, `unity-workflow`, `unreal-workflow`, `roblox-workflow`; em realidade virtual, some `xr-games`).

## Peça assim

> Recomende uma engine para **[corrida 3D de um jogador, PC e navegador, 2 pessoas, 6 meses]**. Já sabemos **[JavaScript]**. Dê uma recomendação, a segunda opção e o que me faria mudar de ideia. Considere licença, exportação para as plataformas e o quanto você consegue testar sozinho. Monte um teste de 1 dia que confirme a escolha.

## Recomendação por caso

| Caso | Comece por | Por quê |
|---|---|---|
| 2D ou 3D médio, PC e celular, equipe pequena | **Godot** | licença MIT, cenas em texto, roda sem janela |
| Jogo no navegador, abre com um link | **three.js** (3D) ou **Phaser** (2D) | sem instalação; o agente testa em Chromium |
| Celular com muitos SDKs, equipe que já usa | **Unity** | ecossistema de anúncios, lojas e plugins |
| 3D de ponta, console, equipe com artistas | **Unreal** | render, animação e ferramentas prontas |
| Jogo social, com muita gente e público jovem, sem montar servidor | **Roblox** | servidor, contas, rede e loja prontos; em troca, só sai na plataforma e segue as regras dela para menores |
| Jam de 48 h | a que você já sabe | aprender engine consome o prazo |

## Como o agente trabalha em cada uma

| | Godot 4.8 | three.js | Unity 6 | Unreal 5 |
|---|---|---|---|---|
| Cena em texto legível | sim (`.tscn`) | é o código | YAML com GUID, frágil | binário (`.uasset`) |
| Rodar sem janela | sim, `--headless` | sim, em Chromium | sim, `-batchmode` | sim, `-nullrhi` |
| Tempo de um ciclo | abre e fecha em 0,03 s; o teste de `godot-workflow`, com 23 aberturas e uma importação, gasta 11 s de processador | abre o Chromium, desenha a demo de `normal-maps` e captura em 1 s | não medido aqui | não medido aqui |
| Precisa do editor aberto | não | não | não para código, teste e script de editor; sim para montar cena à mão | sim para Blueprint e mapa |
| Controle por MCP | comunidade | desnecessário | oficial e comunidade | oficial da Epic, experimental |
| Custo | grátis | grátis | por assento acima de certo faturamento | royalty acima de certo faturamento |

Os tempos foram medidos em 29/12/2026 (o do teste de `godot-workflow`, em 30/12/2026), em Linux com 4 núcleos e sem placa de vídeo. Meça o ciclo da Unity e da Unreal no teste de 1 dia, com o seu projeto, antes de comparar.

Os limites de faturamento de Unity e Unreal mudam. Leia a página oficial de preços no dia da decisão.

## Outras engines

A Forja não tem fluxo próprio para estas. As skills de técnica, design e publicação valem em todas: leia o `SKILL.md`, siga os números e escreva o código da engine. O que esta tabela diz não foi executado aqui.

| Engine | Boa para | Como o agente trabalha | Cuidado |
|---|---|---|---|
| **Ren'Py** | visual novel, conversa com escolhas | tudo é texto (`.rpy`), e há [linha de comando](https://github.com/renpy/renpy/blob/master/sphinx/source/cli.rst) para rodar e empacotar | para outro gênero, atrapalha. Some `dialogue-quests` e `narrative-design` |
| **Defold** | 2D leve para celular e web | cenas e scripts em texto, em Lua | a [licença](https://github.com/defold/defold/blob/dev/LICENSE.txt) é própria: leia antes |
| **LÖVE** | 2D em Lua, protótipo, jam | código puro, como o Canvas: use `references/web.md` como modelo da lógica | sem editor nem interface pronta. Licença [zlib](https://github.com/love2d/love/blob/main/license.txt) |
| **pygame-ce** | aprender a programar, protótipo 2D | código puro em Python | celular e console ficam fora; na web, só com ferramenta à parte. Licença [LGPL](https://pypi.org/project/pygame-ce/) |
| **Bevy** | quem gosta de Rust e de ECS | código puro, que compila e testa por comando | o [próprio projeto](https://github.com/bevyengine/bevy) avisa que está no começo e quebra a API a cada 3 meses, mais ou menos |
| **GameMaker** | 2D com editor visual, equipe que já usa | projeto em arquivos de texto, que só o editor deveria mudar | licença comercial: veja o preço no dia |
| **RPG Maker** | RPG clássico com mapa e eventos prontos | mapas e eventos se fazem no editor; o agente ajuda em plugin JavaScript (MV e MZ) | licença comercial, e o jogo fica preso ao molde |

Páginas de Ren'Py, Defold, LÖVE, pygame-ce e Bevy abertas em 30/12/2026. GameMaker e RPG Maker são conhecimento da área.

- **Talos** (anunciada em 15/12/2026 como engine feita para agentes): não comece projeto nela. O acesso é por convite, o código é fechado e as reportagens se contradizem sobre preço e uso comercial ([AIGamer](https://www.aigamer.gg/news/talos-engine-rust-game-engine-ai-agents), [Gamemeca](https://www.gamemeca.com/en/view.php?gid=1785791); consultadas por busca em 27/12/2026, sem abrir o site oficial). O que ela promete, abrir rápido, simular sem janela e testar em paralelo, o Godot já faz hoje: veja `godot-workflow`. A documentação dela não é pública, então código da Talos escrito de memória é invenção.

## Como fazer

1. **Liste as restrições duras:** plataforma, prazo, o que a equipe sabe, modelo de negócio.
2. **Elimine** quem não atende a plataforma. Console exige acesso de desenvolvedor em qualquer engine; no Godot, a exportação é feita por empresas parceiras.
3. **Faça o teste de 1 dia:** o objeto principal se mexendo, exportado e rodando no aparelho alvo.
4. **Decida e registre** o motivo em `project-memory`.

## Verifique

- O teste de 1 dia rodou no aparelho alvo, não só no editor.
- O agente conseguiu rodar, ver e corrigir algo sem ajuda.
- A licença foi lida e o custo no melhor cenário de vendas foi calculado.

## Armadilhas

- **Escolher pelo trailer.** Seu gargalo será conteúdo, não render.
- **Migrar no meio.** Só vale se a plataforma alvo for impossível na atual. O custo é refazer o jogo.
- **Escrever a própria engine** é um ótimo projeto e um péssimo atalho.

## Skills vizinhas

`game-brief` dá as restrições. `engine-mcp` conecta o agente ao editor. `vertical-slice` começa pelo que é arriscado.
