# Forja

Skills que ensinam agentes de IA a criar jogos: do primeiro protótipo ao lançamento, passando por visual, desempenho, sistemas e testes. Funciona como plugin do Claude Code e em qualquer agente que leia o formato aberto [Agent Skills](https://agentskills.io).

![Uma pista de corrida em nove quadros, de blocos coloridos a um pôr do sol com névoa, reflexos e chamas](plugins/forja-nucleo/skills/visual-upgrade-ladder/demo/antes-depois.jpg)

A imagem acima saiu da própria biblioteca: uma cena, oito técnicas aplicadas em ordem, sem nenhum arquivo de textura ou modelo. O código está em [`visual-upgrade-ladder`](plugins/forja-nucleo/skills/visual-upgrade-ladder/SKILL.md).

## A ideia

"Deixa realista" e "corrige o lag" não dizem nada a uma IA. "Soft shadows com sol a 25° e shadow map de 2048 cobrindo 36 m" diz tudo. Cada skill da Forja carrega o nome da técnica, um pedido pronto para copiar, os números de partida, o código e o jeito de provar que funcionou.

São **91 skills em 15 plugins**. 70 têm código executado nos testes do repositório.

## Instalar

No Claude Code:

```text
/plugin marketplace add MatheusMazanti/forja-gamedev-skills
/plugin install forja-nucleo@forja
```

Depois instale só o que o projeto pede:

| Seu momento | Instale |
|---|---|
| Começando do zero | `forja-nucleo`, `forja-design`, `forja-engines` |
| Programando os sistemas | `forja-gameplay`, `forja-qualidade` |
| Melhorando o visual 3D | `forja-materiais`, `forja-iluminacao`, `forja-efeitos`, `forja-geometria` |
| Jogo 2D | `forja-2d`, `forja-gameplay` |
| Travando ou pesado | `forja-performance` |
| Jogo na Unity: testes, tamanho do build e multiplayer | `forja-unity`, junto com `forja-gameplay` e `forja-engines` |
| Godot com bibliotecas prontas, ou IA ligada ao editor | `forja-ferramentas` |
| Som | `forja-audio` |
| Publicando | `forja-lancamento` |

Quer tudo? `/plugin install forja-completa@forja`. As descrições das 91 skills somam cerca de 13,2 mil tokens. O Claude Code reserva [1% da janela](https://code.claude.com/docs/en/skills) para essa lista e esconde as que não cabem. Instalar por partes evita o problema. Se preferir tudo, aumente o espaço no `.claude/settings.json` do projeto: em uma janela de 200 mil tokens, a lista inteira pede uns 7%.

```json
{ "skillListingBudgetFraction": 0.07 }
```

**Usa Unity, Unreal, Phaser, Roblox ou Blender?** Some o plugin oficial da sua engine: [docs/COMPLEMENTOS.md](docs/COMPLEMENTOS.md) traz o comando, a licença e o cuidado de cada um. A tabela do que a Forja cobre em cada engine está no fim do [catálogo](docs/CATALOGO.md).

**Outros agentes** (Cursor, Codex, Gemini CLI): copie as pastas de `plugins/<plugin>/skills/` que quiser para a pasta de skills do agente.

## Usar

Fale normalmente. O agente escolhe a skill pela descrição:

```text
Os carros parecem flutuar na pista. Resolve?
O jogo engasga quando eu atiro.
Quero um rali na neve em three.js. Por onde começo?
```

Ou chame pelo nome:

```text
/forja-nucleo:forja  quero melhorar meu jogo, olha o projeto e me diz por onde começar
/forja-iluminacao:soft-shadows
```

## O que tem dentro

| Plugin | Cobre |
|---|---|
| **forja-nucleo** | roteador, tradução de pedido vago em técnica, escada visual, brief, marcos, ciclo do agente, memória do projeto |
| **forja-design** | core loop, fases, dificuldade, economia, tutorial, HUD, narrativa, acessibilidade |
| **forja-gameplay** | arquitetura, passo fixo, input, personagem, câmera, veículo, inimigos, combate, impacto, save, rede |
| **forja-engines** | escolha de engine, fluxo em Godot, three.js, Unity e Unreal |
| **forja-ferramentas** | Jolt, Terrain3D, Effekseer, Voxel Tools, Recast, Sculta, MCP |
| **forja-geometria** | malha de destaque, instancing, geração procedural, pipeline 3D, animação |
| **forja-materiais** | ruído, normal, roughness, PBR, clear coat, subsurface, trim sheets |
| **forja-iluminacao** | HDRI, sombras, oclusão, reflexos, luz volumétrica |
| **forja-efeitos** | bloom, motion blur, tone mapping, color grading, partículas, shaders |
| **forja-2d** | pixel art, tilemaps, luz 2D |
| **forja-audio** | síntese por código, música adaptativa, mixagem |
| **forja-performance** | triagem, culling, batching, LOD, impostors, baking, pooling, compressão |
| **forja-qualidade** | bots, regressão visual, teste com pessoas, caça a bugs |
| **forja-lancamento** | web, Steam, CI, página de loja, licenças, telemetria |

Lista completa, com origem e prova de cada uma: [docs/CATALOGO.md](docs/CATALOGO.md).

### Alguns resultados

| | |
|---|---|
| ![Pista seca e pista com poças](plugins/forja-materiais/skills/roughness-maps/demo/antes-depois.jpg) `roughness-maps` | ![Parede e tambor antes e depois](plugins/forja-materiais/skills/pbr-textures/demo/antes-depois.jpg) `pbr-textures` |
| ![Rua vazia e rua povoada](plugins/forja-geometria/skills/procedural-instancing/demo/antes-depois.jpg) `procedural-instancing`: 3 mil peças, 4 chamadas | ![Floresta antes e depois dos impostors](plugins/forja-performance/skills/billboard-impostors/demo/antes-depois.jpg) `billboard-impostors`: 756 mil → 24 mil triângulos |

## Ferramentas que vêm junto

37 scripts sem dependências, para o agente ou para você. Todos aceitam `--help` e `--teste`. Alguns:

| Script | Faz |
|---|---|
| `automated-playtest/scripts/bot.mjs` | joga milhares de partidas e devolve a semente de cada defeito |
| `difficulty-balance/scripts/encontros.py` | simula iniciante, médio e experiente e acha saltos de dificuldade |
| `game-architecture/scripts/partida.mjs` | jogo mínimo com simulação separada do visual, para copiar a estrutura |
| `vehicle-handling/scripts/carro.mjs` | mede 0 a 100, freada e drift do carro em cada piso |
| `asset-pipeline-3d/scripts/validar_glb.py` | reprova modelo gigante, deitado, pesado ou sem UV |
| `audio-synthesis/scripts/gerar_som.py` | cria efeitos e um loop musical em WAV |
| `performance-triage/scripts/quadros.py` | diz se o problema é lentidão, engasgo ou vazamento |
| `web-publish/scripts/conferir_build.py` | acha a causa da tela branca antes do upload |

## Até onde confiar

Cada skill declara de onde vem a confiança:

- **Executado:** three.js 0.188 em Chromium sem janela, Godot 4.8 e scripts com autoteste.
- **Compila, com a lógica testada:** o C# de Unity. Ele compila contra as assinaturas da engine, conferidas na documentação das versões 6.3 e 6.7, e a lógica passa em testes. Nada rodou no editor.
- **Lido na fonte:** código, pacote ou repositório oficial, com a data.
- **Prática:** conselho da área, sem prova executável.

**Nada de Unity e Unreal rodou no editor**, e os trechos estão marcados assim. Os prazos da Steam foram lidos nas páginas da Valve em 29/12/2026, e as regras do itch.io vieram de busca. Os dois mudam: confirme na página oficial. Os números são pontos de partida, para ajustar no seu jogo.

## De onde veio

A biblioteca nasceu de sete vídeos curtos sobre jogos e IA. Cada dica foi transcrita, testada e julgada. A maioria se confirmou, e algumas precisaram de correção. A análise está em [docs/FONTES.md](docs/FONTES.md).

## Desenvolver

```bash
npm --prefix bancada install && npx --prefix bancada playwright install chromium
python3 scripts/validar.py                     # estrutura, links e índice
node bancada/visual.mjs --todas                # demos, antes e depois
node bancada/visual.mjs --todas --mutante      # as demos reprovam sem a técnica?
node bancada/scripts.mjs --todas               # autoteste dos scripts
GODOT=/caminho/godot node bancada/godot.mjs --todas  # Godot 4.8, com e sem janela
node bancada/csharp.mjs --todas               # C# de Unity, com o SDK do .NET 8
node bancada/defeitos.mjs --desfazer           # cada defeito corrigido ainda é pego pelo teste?
```

No Windows, defina `PYTHON=python` se não houver o comando `python3`. Os defeitos já corrigidos, com o teste de cada um: [docs/DEFEITOS.md](docs/DEFEITOS.md). O plano e o ponto em que o trabalho está: [docs/ETAPAS.md](docs/ETAPAS.md). Como tudo se encaixa: [ARCHITECTURE.md](ARCHITECTURE.md). Como escrever uma skill: [docs/PADRAO-DE-SKILL.md](docs/PADRAO-DE-SKILL.md).

## Licença

[MIT](LICENSE): use, altere e distribua, inclusive em jogo comercial, mantendo o aviso de autoria. O exemplo de código da skill `terrain3d` vem do projeto Terrain3D, também MIT, e traz o crédito no lugar. As ferramentas citadas nas skills têm licenças próprias.
