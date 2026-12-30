# Forja

**Português** · [English](README.en.md)

Skills que ensinam agentes de IA a criar jogos: do primeiro protótipo ao lançamento, em Godot, Unity, Unreal, navegador e Roblox. Funciona como plugin do Claude Code e em qualquer agente que leia o formato aberto [Agent Skills](https://agentskills.io), como Cursor e Codex.

![Uma pista de corrida em nove quadros, de blocos coloridos a um pôr do sol com névoa, reflexos e chamas](plugins/forja-nucleo/skills/visual-upgrade-ladder/demo/antes-depois.jpg)

A imagem acima saiu da própria biblioteca: uma cena, oito técnicas aplicadas em ordem, sem nenhum arquivo de textura ou modelo.

"Deixa realista" e "corrige o lag" não dizem nada a uma IA. "Soft shadows com sol a 25° e shadow map de 2048 cobrindo 36 m" diz tudo. Cada skill traz o nome da técnica, um pedido pronto para copiar, os números de partida, o código e o jeito de provar que funcionou.

São **111 skills em 17 plugins**. 88 têm código executado nos testes do repositório.

## Primeira vez?

Você não precisa saber programar. Precisa de uma ideia e de paciência para testar.

1. **Instale um agente.** O [Claude Code](https://code.claude.com/docs/en/overview) é o caminho mais simples: um programa em que você conversa e ele mexe nos arquivos do jogo.
2. **Crie uma pasta vazia** para o jogo e abra o agente dentro dela.
3. **Cole estas três linhas,** uma de cada vez:

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-nucleo@forja
/plugin install forja-gameplay@forja
```

4. **Peça do seu jeito.** Um pedido que funciona bem para começar:

```text
Quero fazer um jogo de plataforma para o navegador, com um gato que pula em telhados.
Nunca fiz um jogo. Me ajude a começar pelo menor pedaço que já seja divertido.
```

5. **Jogue o que ele fizer** e diga o que sentiu: "o pulo está pesado", "não entendi para onde ir". O agente traduz isso em técnica e conserta.

Quer ver um jogo pronto antes? Há três logo abaixo, com o código aberto para copiar.

## Jogos feitos com estas skills

Três jogos pequenos e completos, feitos por agentes que só tinham as skills da Forja à mão. Toda a arte, a música e os efeitos são código: não há um arquivo de imagem, modelo ou som.

| | |
|---|---|
| ![Um cão caramelo pula em um besouro, e em volta dele a noite vira dia](examples/plataforma-web/captura.jpg) | **[Vira-Lua](examples/plataforma-web/LEIAME.md)**, plataforma no navegador. Cada pulo vira o dia em noite: de dia, a plataforma de sol segura; de noite, a de lua. |
| ![Zefa, repentista, duela com a Mula sem Cabeça, em xilogravura de cordel](examples/cartas-godot/captura.jpg) | **[Peleja](examples/cartas-godot/LEIAME.md)**, cartas no Godot. Um desafio de viola em cordel: a carta que rima com o verso anterior vale o dobro. |
| ![Um carro cruza uma poça que reflete o céu do entardecer e as bandeirinhas](examples/corrida-three/captura.jpg) | **[Lusco-Fusco](examples/corrida-three/LEIAME.md)**, corrida em three.js. Cada poça guarda um pedaço do céu: derrapar nela junta luz para o impulso. |

Os autores anotaram onde as skills não bastaram, e essas faltas viraram consertos. Robôs jogam os três do começo ao fim a cada mudança. Se são gostosos de jogar, só você pode dizer.

## Sua engine

| Você usa | Instale | A prova do código |
|---|---|---|
| **Godot** | `forja-engines`, `forja-gameplay` | executado no Godot 4.8 |
| **Navegador** (three.js, Phaser, Canvas) | `forja-engines`, `forja-gameplay` | executado no Chromium |
| **Unity** | `forja-unity`, `forja-engines`, `forja-gameplay` | compila contra a API conferida, e a lógica foi testada; não rodou no editor |
| **Unreal** | `forja-unreal`, `forja-engines`, `forja-gameplay` | compila contra a API conferida, e a lógica foi testada; não rodou no editor |
| **Roblox** | `forja-engines` | a lógica rodou no Luau oficial, contra serviços falsos; não rodou no Studio |
| **Ren'Py, Defold, LÖVE, pygame, Bevy, GameMaker, RPG Maker** | `forja-nucleo`, `forja-design` | sem código próprio: valem a técnica, a ordem e os números |
| Ainda não escolhi | `forja-nucleo`, `forja-engines` | peça ajuda à `engine-choice` |

O que cada skill cobre em cada engine está no fim do [catálogo](docs/CATALOGO.md). O plugin oficial da sua engine soma com a Forja: [docs/COMPLEMENTOS.md](docs/COMPLEMENTOS.md) diz qual, com a licença e o cuidado.

## Instalar

**Claude Code.** Adicione a Forja uma vez e instale só o que o projeto pede:

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-nucleo@forja
```

| Seu momento | Instale |
|---|---|
| Começando do zero | `forja-nucleo`, `forja-design`, `forja-engines` |
| Programando os sistemas | `forja-gameplay`, `forja-qualidade` |
| Melhorando o visual 3D | `forja-materiais`, `forja-iluminacao`, `forja-efeitos`, `forja-geometria` |
| Jogo 2D | `forja-2d`, `forja-gameplay` |
| Travando ou pesado | `forja-performance` |
| Bibliotecas prontas, ou IA ligada ao editor | `forja-ferramentas` |
| Som | `forja-audio` |
| Publicando na web, na Steam ou no celular | `forja-lancamento` |

**Cursor, Codex e outros agentes.** Na pasta do projeto, com o [Node](https://nodejs.org) instalado:

```bash
npx skills add MatheusMazanti/forja-gamedev-skills --list                 # mostra todas
npx skills add MatheusMazanti/forja-gamedev-skills --skill forja --skill character-controller
```

Conferido em 30/12/2026 com o `skills` 1.13.1, em Claude Code, Cursor e Codex. Sem o Node, copie as pastas de `plugins/<plugin>/skills/` para a pasta de skills do agente.

**Tudo de uma vez.** `/plugin install forja-completa@forja`. As descrições das 111 skills ocupam cerca de 12 mil tokens, medidos com `/context` em 30/12/2026, e o Claude Code reserva [1% da janela](https://code.claude.com/docs/en/skills) para a lista de todas as skills. O que não cabe fica sem descrição, e a skill deixa de abrir sozinha. Instalar por partes evita o problema. Se preferir tudo, aumente o espaço no `.claude/settings.json` do projeto: `0.02` em uma janela de 1 milhão de tokens, `0.08` em uma de 200 mil.

```json
{ "skillListingBudgetFraction": 0.02 }
```

## Usar

Fale normalmente. O agente escolhe a skill pela descrição:

```text
Os carros parecem flutuar na pista. Resolve?
O jogo engasga quando eu atiro.
Quero um jogo tipo Hollow Knight. Por onde começo?
A Apple recusou meu jogo. E agora?
```

Ou chame pelo nome:

```text
/forja-nucleo:forja  quero melhorar meu jogo, olha o projeto e me diz por onde começar
/forja-iluminacao:soft-shadows
```

## O que tem dentro

| Plugin | Cobre |
|---|---|
| **forja-nucleo** | roteador, receitas por gênero, tradução de pedido vago em técnica, escada visual, brief, marcos, ciclo do agente, memória do projeto |
| **forja-design** | core loop, fases, dificuldade, economia, tutorial, HUD, narrativa, acessibilidade, idiomas |
| **forja-gameplay** | arquitetura, passo fixo, física, input, menus, personagem, câmera, veículo, inimigos, combate, turnos, inventário, conversas e missões, impacto, save, rede |
| **forja-engines** | escolha de engine e fluxo em Godot, C# no Godot, three.js, Phaser, Unity, Unreal, Roblox e VR/AR |
| **forja-unity** | testes e builds no CI, Addressables e tamanho do build, Netcode |
| **forja-unreal** | personagem e Enhanced Input, IA, replicação, SaveGame |
| **forja-ferramentas** | Jolt, Terrain3D, Effekseer, Voxel Tools, Recast, Sculta, MCP |
| **forja-geometria** | malha de destaque, instancing, geração procedural, pipeline 3D, Blender por script, animação |
| **forja-materiais** | ruído, normal, roughness, PBR, clear coat, subsurface, trim sheets |
| **forja-iluminacao** | HDRI, sombras, oclusão, reflexos, luz volumétrica |
| **forja-efeitos** | bloom, motion blur, tone mapping, color grading, partículas, shaders |
| **forja-2d** | pixel art, animação de sprites, tilemaps, luz 2D |
| **forja-audio** | síntese por código, música adaptativa, mixagem |
| **forja-performance** | triagem, culling, batching, LOD, impostors, baking, pooling, compressão |
| **forja-qualidade** | bots, regressão visual, teste com pessoas, caça a bugs |
| **forja-lancamento** | web, Steam, Google Play, App Store, compra no app, classificação indicativa, CI, página de loja, licenças, telemetria |

Lista completa, com origem e prova de cada uma: [docs/CATALOGO.md](docs/CATALOGO.md).

### Alguns resultados

| | |
|---|---|
| ![Pista seca e pista com poças](plugins/forja-materiais/skills/roughness-maps/demo/antes-depois.jpg) `roughness-maps` | ![Parede e tambor antes e depois](plugins/forja-materiais/skills/pbr-textures/demo/antes-depois.jpg) `pbr-textures` |
| ![Rua vazia e rua povoada](plugins/forja-geometria/skills/procedural-instancing/demo/antes-depois.jpg) `procedural-instancing`: 3 mil peças, 4 chamadas | ![Floresta antes e depois dos impostors](plugins/forja-performance/skills/billboard-impostors/demo/antes-depois.jpg) `billboard-impostors`: 756 mil → 24 mil triângulos |

## Ferramentas que vêm junto

84 scripts, para o agente ou para você. Quase todos rodam só com Python ou Node, e todos aceitam `--help` e `--teste`. Alguns:

| Script | Faz |
|---|---|
| `automated-playtest/scripts/bot.mjs` | joga milhares de partidas e devolve a semente de cada defeito |
| `difficulty-balance/scripts/encontros.py` | simula iniciante, médio e experiente e acha saltos de dificuldade |
| `genre-recipes/scripts/progresso.mjs` | acha beco sem saída em metroidvania e puzzle |
| `mobile-release/scripts/conferir_pacote.py` | confere APK, AAB e IPA antes de a loja recusar |
| `localization/scripts/traducao.py` | acha plural perdido, variável trocada e texto que estoura |
| `blender-automation/scripts/exportar_glb.py` | exporta uma pasta de `.blend` para GLB, com LOD (precisa do Blender) |
| `asset-pipeline-3d/scripts/validar_glb.py` | reprova modelo gigante, deitado, pesado ou sem UV |
| `audio-synthesis/scripts/gerar_som.py` | cria efeitos, corda dedilhada e um loop musical em WAV |
| `sound-mix/scripts/volume.py` | mede os sons um contra o outro e o jogo inteiro em LUFS, e diz quanto subir ou baixar |
| `performance-triage/scripts/quadros.py` | diz se o problema é lentidão, engasgo ou vazamento |
| `web-publish/scripts/conferir_build.py` | acha a causa da tela branca antes do upload |
| `web-publish/scripts/abrir_no_quadro.mjs` | abre o build como no quadro de um portal, sem tamanho, controle nem armazenamento, e diz o que congelou |

## Até onde confiar

Cada skill declara de onde vem a confiança:

- **Executado:** three.js 0.188 em Chromium sem janela, Godot 4.8 e scripts com autoteste. Cada teste tem a prova contrária: o código estragado de propósito precisa reprovar.
- **Compila, com a lógica testada:** o C# de Unity e o C++ de Unreal. Os dois compilam contra as assinaturas da engine, conferidas uma a uma na documentação oficial (Unity 6.3 e 6.7, Unreal 5.9), e a lógica passa em testes. O Luau de Roblox roda no interpretador oficial, contra serviços falsos.
- **Lido na fonte:** código, pacote ou página oficial, com link e data.
- **Prática:** conselho da área, sem prova executável.

**Nada de Unity, Unreal e Roblox Studio rodou no editor**, e os trechos estão marcados assim. Testou em um deles? [Conte para nós](https://github.com/MatheusMazanti/forja-gamedev-skills/issues/new/choose): vale muito. Regras de loja e lei mudam: confirme na página oficial. Os números são pontos de partida, para ajustar no seu jogo.

## De onde veio

A biblioteca nasceu de sete vídeos curtos sobre jogos e IA. Cada dica foi transcrita, testada e julgada. A maioria se confirmou, e algumas precisaram de correção. A análise está em [docs/FONTES.md](docs/FONTES.md). O que mudou em cada versão: [CHANGELOG.md](CHANGELOG.md).

## Contribuir

Achou um erro, testou em um aparelho ou sentiu falta de algo? O [CONTRIBUTING.md](CONTRIBUTING.md) diz como, com ou sem código. Para rodar os testes:

```bash
npm --prefix bancada install && npx --prefix bancada playwright install chromium
python3 scripts/validar.py                     # estrutura, links e índice
node bancada/visual.mjs --todas                # demos, antes e depois
node bancada/scripts.mjs --todas               # autoteste dos scripts
GODOT=/caminho/godot node bancada/godot.mjs --todas  # Godot 4.8, com e sem janela
node bancada/csharp.mjs --todas                # C# de Unity, com o SDK do .NET 8
node bancada/cpp.mjs --todas                   # C++ de Unreal, com o clang
```

No Windows, defina `PYTHON=python` se não houver o comando `python3`. Como tudo se encaixa: [ARCHITECTURE.md](ARCHITECTURE.md). Como escrever uma skill: [docs/PADRAO-DE-SKILL.md](docs/PADRAO-DE-SKILL.md). Os defeitos já corrigidos, com o teste de cada um: [docs/DEFEITOS.md](docs/DEFEITOS.md).

## Licença

[MIT](LICENSE): use, altere e distribua, inclusive em jogo comercial, mantendo o aviso de autoria. O exemplo de código da skill `terrain3d` vem do projeto Terrain3D, também MIT, e traz o crédito no lugar. As ferramentas citadas nas skills têm licenças próprias.
