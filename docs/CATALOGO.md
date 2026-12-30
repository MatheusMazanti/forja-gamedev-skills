# Catálogo

Arquivo gerado por `scripts/gerar_catalogo.py`. Não edite à mão.

111 skills: 38 vieram dos vídeos e 73 completam a biblioteca. 88 têm código executado nos testes.

**Prova** diz de onde vem a confiança: *demo* renderiza antes e depois; *Godot* mede o efeito em teste no Godot 4.8; *só API* confere que as propriedades existem no Godot 4.8, sem medir o efeito; *C#* compila contra assinaturas da Unity e tem a lógica testada, sem rodar no editor; *script* tem autoteste; *fonte* foi conferida no código ou repositório oficial; *prática* é conselho da área, sem prova executável.

## forja-nucleo

Comece aqui: roteador que escolhe a skill certa, tradução de pedido vago em técnica, receitas por gênero, planejamento e ciclo de trabalho do agente.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`agent-build-loop`](../plugins/forja-nucleo/skills/agent-build-loop/SKILL.md) | Define o ciclo do agente ao construir jogo, com passo pequeno, execução real, captura de tela, leitura de erros e só então a próxima mudança. | complementar | prática |
| [`forja`](../plugins/forja-nucleo/skills/forja/SKILL.md) | Porta de entrada da Forja. | complementar | prática |
| [`game-brief`](../plugins/forja-nucleo/skills/game-brief/SKILL.md) | Transforma uma ideia solta de jogo em um documento de uma página com fantasia, ciclo, pilares, escopo e o que fica de fora. | complementar | prática |
| [`genre-recipes`](../plugins/forja-nucleo/skills/genre-recipes/SKILL.md) | Dá a receita de cada gênero, com a primeira versão jogável, a ordem dos sistemas, os dados e o que costuma matar o projeto. | complementar | script, prática |
| [`name-the-technique`](../plugins/forja-nucleo/skills/name-the-technique/SKILL.md) | Traduz pedido vago ("deixa realista", "tá feio", "corrige o lag", "deixa mais divertido") no termo técnico que resolve, com alvo, número e prova. | vídeo: turbo, lag, hover, rally | prática |
| [`project-memory`](../plugins/forja-nucleo/skills/project-memory/SKILL.md) | Mantém o agente coerente entre sessões com um arquivo de contexto do jogo, contendo comandos, convenções, valores ajustados e decisões tomadas. | complementar | prática, fonte |
| [`vertical-slice`](../plugins/forja-nucleo/skills/vertical-slice/SKILL.md) | Planeja o projeto em marcos jogáveis, do protótipo cinza ao lançamento, com critério de corte e de parada em cada um. | complementar | prática |
| [`visual-upgrade-ladder`](../plugins/forja-nucleo/skills/visual-upgrade-ladder/SKILL.md) | Leva uma cena 3D de "cara de protótipo" a visual de jogo pronto em degraus, na ordem que evita retrabalho, com captura a cada passo. | vídeo: turbo, hover, rally | demo |

## forja-materiais

Superfícies convincentes: ruído procedural, normal, roughness, PBR, verniz, subsurface e trim sheets.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`clear-coat`](../plugins/forja-materiais/skills/clear-coat/SKILL.md) | Adiciona a camada de verniz transparente sobre a tinta, com reflexo nítido por cima de uma base fosca ou metálica. | vídeo: turbo | demo, Godot, fonte |
| [`normal-maps`](../plugins/forja-materiais/skills/normal-maps/SKILL.md) | Cria relevo fino (rachaduras, sulcos de pneu, poros, costuras) sem adicionar polígonos, gerando e aplicando normal maps. | vídeo: turbo, rally | demo, Godot |
| [`pbr-textures`](../plugins/forja-materiais/skills/pbr-textures/SKILL.md) | Monta um conjunto coerente de mapas PBR (cor, normal, roughness, metal, oclusão) para tijolo, ferrugem, concreto, madeira ou metal riscado, com espaço de cor certo e empacotamento ORM. | vídeo: hover | demo, Godot |
| [`procedural-noise`](../plugins/forja-materiais/skills/procedural-noise/SKILL.md) | Quebra superfícies de cor chapada com ruído em várias escalas, calculado no shader ou assado em textura, sem baixar nenhuma imagem. | vídeo: turbo, rally | demo, Godot |
| [`roughness-maps`](../plugins/forja-materiais/skills/roughness-maps/SKILL.md) | Varia o brilho dentro da mesma superfície para separar pista molhada de seca, gelo de borracha, metal gasto de tinta. | vídeo: turbo, rally | demo, Godot |
| [`subsurface-scattering`](../plugins/forja-materiais/skills/subsurface-scattering/SKILL.md) | Faz a luz parecer entrar no material e sair em outro ponto, dando vida a neve, pele, cera, folha, mármore e gelatina. | vídeo: rally | demo, Godot |
| [`trim-sheets`](../plugins/forja-materiais/skills/trim-sheets/SKILL.md) | Cobre uma rua, prédio ou nave inteira com uma única textura dividida em faixas, posicionando a UV de cada peça na faixa certa. | vídeo: lag | demo |

## forja-geometria

Modelos e mundo: malha de destaque, instancing, geração procedural, animação, Blender por script e pipeline de assets 3D.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`asset-pipeline-3d`](../plugins/forja-geometria/skills/asset-pipeline-3d/SKILL.md) | Leva modelos 3D do Blender, de loja ou de gerador de IA até a engine com escala, eixo, pivô, nomes e peso certos, e traz um script que reprova GLB com defeito. | complementar | script |
| [`blender-automation`](../plugins/forja-geometria/skills/blender-automation/SKILL.md) | Roda o Blender por script, sem abrir a janela, para exportar uma pasta de .blend com LOD, renderizar ícones com fundo transparente e relatar defeitos de modelo. | complementar | script, fonte |
| [`character-animation`](../plugins/forja-geometria/skills/character-animation/SKILL.md) | Faz personagens se moverem com peso, com máquina de estados, transições, pés que não patinam, IK em rampa e animação procedural quando não há clipes. | complementar | script, Godot, C# |
| [`high-poly-hero`](../plugins/forja-geometria/skills/high-poly-hero/SKILL.md) | Gasta polígonos onde o olho está, na silhueta, nos chanfros e no recorte de peças do objeto principal, com orçamento por tamanho na tela. | vídeo: turbo | demo |
| [`procedural-generation`](../plugins/forja-geometria/skills/procedural-generation/SKILL.md) | Gera mapas, cidades, masmorras e fases a partir de uma semente, com regras, validação automática de que dá para jogar e o mesmo resultado em qualquer máquina. | vídeo: lag | demo, script |
| [`procedural-instancing`](../plugins/forja-geometria/skills/procedural-instancing/SKILL.md) | Povoa ruas, florestas e fachadas com milhares de peças variadas em poucas chamadas de desenho, usando InstancedMesh ou MultiMesh e regras de distribuição. | vídeo: hover | demo, Godot |

## forja-2d

Jogos 2D: pixel art, animação de sprites, fases em blocos e luz com clima.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`lighting-2d`](../plugins/forja-2d/skills/lighting-2d/SKILL.md) | Dá clima e profundidade a jogo 2D com luz pontual, sombra projetada, normal map em sprite, parallax e cor por hora do dia. | complementar | demo, Godot |
| [`pixel-art`](../plugins/forja-2d/skills/pixel-art/SKILL.md) | Cria e prepara pixel art nítida, com paleta limitada, tamanho único de pixel, escala inteira e limpeza de sprite gerado por IA, com um verificador de PNG. | complementar | script |
| [`sprite-animation-2d`](../plugins/forja-2d/skills/sprite-animation-2d/SKILL.md) | Anima sprites com âncora no pé, golpe no quadro certo e troca de estados, e desenha personagem e cenário 2D por código, sem imagem. | complementar | demo, script, Godot, C# |
| [`tilemaps`](../plugins/forja-2d/skills/tilemaps/SKILL.md) | Monta fases 2D em blocos, com camadas, colisão e mapa em letras que o agente escreve, em código testado de Godot e de Canvas 2D. | complementar | Godot, demo, script |

## forja-iluminacao

Luz e atmosfera: céu HDRI, sombras suaves, oclusão, reflexos planares e luz volumétrica.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`ambient-occlusion`](../plugins/forja-iluminacao/skills/ambient-occlusion/SKILL.md) | Escurece cantos, frestas e o encontro entre objetos, onde a luz ambiente chega menos, por SSAO na tela ou assado em textura. | vídeo: turbo, rally | demo, Godot |
| [`hdri-sky`](../plugins/forja-iluminacao/skills/hdri-sky/SKILL.md) | Ilumina a cena com um céu HDR, que dá luz ambiente, reflexo e hora do dia de uma vez, e alinha o sol da engine com o sol do céu. | vídeo: rally, turbo | demo, Godot, C# |
| [`planar-reflections`](../plugins/forja-iluminacao/skills/planar-reflections/SKILL.md) | Reflete o cenário em piso molhado, lago, gelo ou espelho, com máscara de poça, ondulação e reforço em ângulo raso. | vídeo: turbo, hover, rally | demo, Godot |
| [`soft-shadows`](../plugins/forja-iluminacao/skills/soft-shadows/SKILL.md) | Prende os objetos ao chão com sombra direcional de borda macia, sol baixo e shadow map bem enquadrado. | vídeo: turbo, rally | demo, Godot, C# |
| [`volumetric-light`](../plugins/forja-iluminacao/skills/volumetric-light/SKILL.md) | Torna visível a luz no ar com névoa baixa, facho de farol, raio de sol entre árvores e profundidade atmosférica. | vídeo: turbo, hover, rally | demo, Godot |

## forja-efeitos

Efeitos e pós-processamento: bloom, motion blur, tone mapping, color grading, partículas e shaders.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`color-grading`](../plugins/forja-efeitos/skills/color-grading/SKILL.md) | Dá identidade e clima à imagem final com uma LUT de cor, separando o tom das sombras e das luzes, e traz um script que gera o arquivo .cube. | vídeo: hover, rally | demo, Godot, script |
| [`custom-shaders`](../plugins/forja-efeitos/skills/custom-shaders/SKILL.md) | Escreve shaders de jogo próprios, como dissolver, contorno, água com espuma, escudo e holograma, sem perder a luz do material padrão. | complementar | demo, Godot |
| [`emissive-bloom`](../plugins/forja-efeitos/skills/emissive-bloom/SKILL.md) | Faz letreiros, faróis, chamas, lava e magia brilharem de verdade, com emissivo acima de 1,0 e bloom só no que passa do limite. | vídeo: turbo, hover | demo, Godot |
| [`motion-blur`](../plugins/forja-efeitos/skills/motion-blur/SKILL.md) | Passa sensação de velocidade borrando o cenário na direção do movimento, com o veículo ou personagem nítido. | vídeo: turbo, rally | demo |
| [`particles`](../plugins/forja-efeitos/skills/particles/SKILL.md) | Cria neve, poeira, faísca, fumaça e fogo em 3D e em 2D, com milhares de partículas em poucas chamadas de desenho e bordas macias. | vídeo: rally | demo, script, Godot |
| [`tone-mapping`](../plugins/forja-efeitos/skills/tone-mapping/SKILL.md) | Comprime a luz HDR para caber na tela sem estourar céu, sol e fogo, escolhendo entre ACES, AgX e Neutral e acertando a exposição. | vídeo: turbo | demo, Godot |

## forja-performance

Mais FPS e build menor: diagnóstico, culling, batching, LOD, impostors, baking, pooling e compressão.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`billboard-impostors`](../plugins/forja-performance/skills/billboard-impostors/SKILL.md) | Substitui árvores, prédios e plateia distantes por retângulos com fotos do objeto em vários ângulos, cortando mais de 95% dos triângulos. | vídeo: lag | demo |
| [`draw-call-batching`](../plugins/forja-performance/skills/draw-call-batching/SKILL.md) | Junta centenas de objetos em poucas chamadas de desenho com BatchedMesh, instancing, fusão de malhas e material compartilhado. | vídeo: lag | demo, Godot |
| [`frustum-culling`](../plugins/forja-performance/skills/frustum-culling/SKILL.md) | Evita desenhar o que está fora do campo de visão, corrigindo os casos em que o culling automático falha, como lote instanciado gigante, malha única e bounding box errada. | vídeo: lag | demo, Godot |
| [`level-of-detail`](../plugins/forja-performance/skills/level-of-detail/SKILL.md) | Troca modelos distantes por versões mais simples com base no tamanho em pixels, sem salto visível. | vídeo: lag | demo, Godot |
| [`light-baking`](../plugins/forja-performance/skills/light-baking/SKILL.md) | Calcula a luz do cenário uma vez e guarda em textura, trocando dezenas de luzes dinâmicas por nenhuma. | vídeo: lag | demo, Godot |
| [`mesh-quantization`](../plugins/forja-performance/skills/mesh-quantization/SKILL.md) | Reduz o peso das malhas trocando números de 32 bits por inteiros de 8 e 16 bits e aplicando meshopt, com erro medido em milímetros. | vídeo: lag | script, fonte |
| [`object-pooling`](../plugins/forja-performance/skills/object-pooling/SKILL.md) | Reaproveita balas, faíscas, inimigos e textos de dano em vez de criar e destruir, eliminando engasgos de coleta de lixo e de instanciação. | vídeo: lag | script, Godot, C#, C++ |
| [`occlusion-culling`](../plugins/forja-performance/skills/occlusion-culling/SKILL.md) | Deixa de desenhar o que está escondido atrás de paredes e prédios, com PVS calculado antes, portais ou oclusores da engine. | vídeo: lag | demo, Godot |
| [`performance-triage`](../plugins/forja-performance/skills/performance-triage/SKILL.md) | Descobre por que o jogo está lento antes de otimizar, separando CPU, GPU, memória, engasgos e tamanho de build, e aponta a técnica certa. | complementar | script, C# |
| [`texture-compression`](../plugins/forja-performance/skills/texture-compression/SKILL.md) | Reduz a memória de vídeo e o download das texturas escolhendo entre KTX2, BC7, ASTC, ETC2 e WebP conforme a plataforma. | complementar | demo, script, fonte |
| [`tree-shaking`](../plugins/forja-performance/skills/tree-shaking/SKILL.md) | Remove do build web o código que o jogo não usa, com números medidos em three.js 0.188 e as causas reais de o bundler não conseguir cortar. | vídeo: lag | script, fonte |

## forja-ferramentas

Bibliotecas prontas: Jolt, Terrain3D, Effekseer, Voxel Tools, Recast, Sculta e conexão com engines via MCP.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`effekseer`](../plugins/forja-ferramentas/skills/effekseer/SKILL.md) | Usa o editor livre Effekseer para explosões, magias, golpes e rastros em camadas, tocando o efeito em Godot, Unity, Unreal ou web. | vídeo: cinco-ferramentas | fonte |
| [`engine-mcp`](../plugins/forja-ferramentas/skills/engine-mcp/SKILL.md) | Conecta o agente ao editor de Godot, Unity, Unreal ou Blender por MCP, decidindo quando vale a pena e limitando o estrago possível. | complementar | fonte |
| [`jolt-physics`](../plugins/forja-ferramentas/skills/jolt-physics/SKILL.md) | Ativa e ajusta o motor de física Jolt no Godot ou na web para pilhas estáveis, veículos, ragdolls e muitos corpos. | vídeo: cinco-ferramentas | Godot, fonte |
| [`recast-navigation`](../plugins/forja-ferramentas/skills/recast-navigation/SKILL.md) | Faz inimigos e multidões acharem caminho e desviarem uns dos outros com navmesh do Recast, já embutido em Godot, Unity e Unreal e disponível na web. | vídeo: cinco-ferramentas | Godot, C#, C++, fonte |
| [`sculta`](../plugins/forja-ferramentas/skills/sculta/SKILL.md) | Avalia e usa o Sculta, motor de modelagem 3D em Rust feito para agentes, para gerar por texto peças rígidas como caixas, engrenagens, armas e props mecânicos em GLB. | vídeo: sculta | fonte |
| [`terrain3d`](../plugins/forja-ferramentas/skills/terrain3d/SKILL.md) | Cria mapas abertos grandes no Godot com o addon Terrain3D, com escultura, pintura de texturas, vegetação instanciada e LOD automático. | vídeo: cinco-ferramentas | fonte |
| [`voxel-tools`](../plugins/forja-ferramentas/skills/voxel-tools/SKILL.md) | Cria terreno que o jogador cava, constrói e destrói no Godot com o Voxel Tools (godot_voxel), em blocos ou superfície lisa com cavernas. | vídeo: cinco-ferramentas | fonte |

## forja-engines

Escolha de engine e fluxo de trabalho do agente em Godot, C#, three.js, Phaser, Unity, Unreal, Roblox e realidade virtual.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`engine-choice`](../plugins/forja-engines/skills/engine-choice/SKILL.md) | Escolhe a engine ou biblioteca do jogo (Godot, Unity, Unreal, three.js, Phaser ou outra) pelo tipo de jogo, plataforma, licença e pelo quanto um agente consegue trabalhar nela. | complementar | prática |
| [`godot-csharp`](../plugins/forja-engines/skills/godot-csharp/SKILL.md) | Guia o Godot 4.8 em C#, do SDK do .NET 10 ao jogo exportado, com as falhas que a engine não acusa. | complementar | Godot, script, fonte |
| [`godot-workflow`](../plugins/forja-engines/skills/godot-workflow/SKILL.md) | Mostra como um agente cria, roda e testa jogos no Godot 4 pela linha de comando, sem quebrar cenas e sem inventar API antiga. | complementar | Godot, fonte |
| [`phaser-workflow`](../plugins/forja-engines/skills/phaser-workflow/SKILL.md) | Monta, conserta e prova jogos 2D em Phaser 4 ou 3, do projeto com Vite à troca de cena, ao celular e ao build. | complementar | script, fonte |
| [`roblox-workflow`](../plugins/forja-engines/skills/roblox-workflow/SKILL.md) | Orienta jogos de Roblox em Luau, no Studio com MCP ou com Rojo, e traz projeto pronto de remote, DataStore e compra com Robux. | complementar | Luau, script, fonte |
| [`threejs-workflow`](../plugins/forja-engines/skills/threejs-workflow/SKILL.md) | Mostra como um agente estrutura, roda e confere jogos three.js no navegador, com a API da versão instalada, laço de passo fixo, descarte de memória e captura por Playwright. | complementar | fonte |
| [`unity-workflow`](../plugins/forja-engines/skills/unity-workflow/SKILL.md) | Orienta o agente em projetos Unity 6, com o que editar por texto e o que fazer pelo editor, Unity CLI, .asmdef, APIs de cada versão e cuidados com GUID e .meta. | complementar | C#, script, fonte |
| [`unreal-workflow`](../plugins/forja-engines/skills/unreal-workflow/SKILL.md) | Orienta o agente em projetos Unreal Engine 5, com comandos de compilar, testar e empacotar, divisão entre C++ e Blueprint e o MCP oficial da Epic. | complementar | C++, script, fonte |
| [`xr-games`](../plugins/forja-engines/skills/xr-games/SKILL.md) | Faz jogos em VR e AR que não enjoam, com teleporte, giro em passos, vinheta, escala real, pegar e arremessar, menu legível e teste sem headset, em WebXR, Godot e Unity. | complementar | script, demo, Godot, C#, fonte |

## forja-unity

Só o que é exclusivo da Unity: testes e builds no CI, Addressables com tamanho do build e multiplayer com Netcode.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`unity-addressables-build-size`](../plugins/forja-unity/skills/unity-addressables-build-size/SKILL.md) | Emagrece o build da Unity medindo antes de cortar, e usa Addressables para carregar e soltar conteúdo sem deixar memória presa. | complementar | C#, fonte |
| [`unity-netcode`](../plugins/forja-unity/skills/unity-netcode/SKILL.md) | Monta multiplayer na Unity com Netcode for GameObjects, com servidor que manda, previsão no cliente, RPC e NetworkVariable no lugar certo e partida por código. | complementar | C#, fonte |
| [`unity-tests-ci`](../plugins/forja-unity/skills/unity-tests-ci/SKILL.md) | Escreve testes de Edit Mode e Play Mode na Unity e monta o CI no GitHub Actions, com GameCI ou Unity CLI, licença em segredo, cache e build para web e Windows. | complementar | C#, script, fonte |

## forja-unreal

Só o que é exclusivo da Unreal: personagem com Enhanced Input, inimigos com IA da engine, replicação e SaveGame, em C++.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`unreal-ai`](../plugins/forja-unreal/skills/unreal-ai/SKILL.md) | Monta a IA da Unreal em C++, com AI Perception, Behavior Tree ou State Tree, EQS e equipes. | complementar | C++, fonte |
| [`unreal-character-input`](../plugins/forja-unreal/skills/unreal-character-input/SKILL.md) | Monta o personagem na Unreal, em C++, com Enhanced Input, pausa, foco no menu e pulo que não teleporta em rede. | complementar | C++, script, fonte |
| [`unreal-replication`](../plugins/forja-unreal/skills/unreal-replication/SKILL.md) | Monta partida em rede na Unreal, com variável replicada, RPC, morte e renascer, Fast Array, salas e troca de fase. | complementar | C++, fonte |
| [`unreal-savegame`](../plugins/forja-unreal/skills/unreal-savegame/SKILL.md) | Salva fases inteiras na Unreal com USaveGame, slots e o estado de cada ator. | complementar | C++, fonte |

## forja-design

Design de jogo: core loop, níveis, dificuldade, economia, tutorial, HUD, narrativa, acessibilidade e idiomas.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`accessibility`](../plugins/forja-design/skills/accessibility/SKILL.md) | Torna o jogo jogável para mais gente, com contraste, daltonismo, legendas, remapeamento, redução de movimento e flashes, e traz um verificador de cores. | complementar | script |
| [`core-loop`](../plugins/forja-design/skills/core-loop/SKILL.md) | Projeta e testa o ciclo principal do jogo (agir, ver consequência, decidir, repetir) antes de gastar com arte e conteúdo. | complementar | prática, script |
| [`difficulty-balance`](../plugins/forja-design/skills/difficulty-balance/SKILL.md) | Ajusta a curva de dificuldade com simulação de jogadores iniciante, médio e experiente, achando saltos e trechos sem tensão antes do teste com pessoas. | complementar | script |
| [`economy-progression`](../plugins/forja-design/skills/economy-progression/SKILL.md) | Projeta moedas, preços, níveis e desbloqueios com simulação do tempo entre recompensas, sem muro no meio nem dinheiro sobrando no fim. | complementar | script |
| [`hud-ux`](../plugins/forja-design/skills/hud-ux/SKILL.md) | Projeta o HUD e o fluxo de telas que se leem de relance, com informação por urgência, âncoras e área segura em qualquer resolução. | complementar | Godot, prática |
| [`level-design`](../plugins/forja-design/skills/level-design/SKILL.md) | Projeta fases com medidas tiradas do personagem, ensino sem texto, ritmo de tensão e descanso e caminho legível, com um script que calcula vãos e alturas possíveis. | complementar | script |
| [`localization`](../plugins/forja-design/skills/localization/SKILL.md) | Prepara o jogo para vários idiomas desde o primeiro dia, com chave no lugar do texto, plural certo, fonte com todas as letras e um script que confere as traduções. | complementar | Godot, script, C#, fonte |
| [`narrative-design`](../plugins/forja-design/skills/narrative-design/SKILL.md) | Conta história pelo que o jogador faz, com premissa curta, diálogo enxuto e ramificação que cabe no orçamento, e traz um validador de diálogos. | complementar | script |
| [`onboarding-tutorial`](../plugins/forja-design/skills/onboarding-tutorial/SKILL.md) | Ensina o jogo jogando, com a primeira ação em segundos, uma regra por vez e sem parede de texto. | complementar | prática |

## forja-gameplay

Sistemas de jogo: arquitetura, tempo fixo, física, input, menus, personagem, câmera, veículo, IA, combate, turnos, inventário, conversas e missões, save e rede.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`camera-systems`](../plugins/forja-gameplay/skills/camera-systems/SKILL.md) | Cria câmera que acompanha sem tremer nem enjoar, com zona morta, antecipação, amortecimento que não depende do FPS, colisão e FOV por velocidade. | complementar | script, Godot, C#, C++ |
| [`character-controller`](../plugins/forja-gameplay/skills/character-controller/SKILL.md) | Cria movimento de personagem com resposta boa, com pulo definido por altura e tempo, tolerância de borda, memória do botão e pulo variável, em um controlador 2D testado. | complementar | Godot, script, C#, C++ |
| [`combat-system`](../plugins/forja-gameplay/skills/combat-system/SKILL.md) | Estrutura combate com quadros de preparo, ativo e recuperação, dano, defesa e atordoamento, e traz um analisador que aponta golpe sem resposta ou dominante. | complementar | script |
| [`dialogue-quests`](../plugins/forja-gameplay/skills/dialogue-quests/SKILL.md) | Roda conversa com escolhas e missões, com objetivos contados, prêmio uma vez só, diário e save no meio. | complementar | Godot, script, C#, fonte |
| [`enemy-ai`](../plugins/forja-gameplay/skills/enemy-ai/SKILL.md) | Cria inimigos que parecem espertos e são justos, com percepção gradual, aviso antes do golpe, vez de atacar em grupo e estados testados sem tela. | complementar | script, C#, C++ |
| [`fixed-timestep`](../plugins/forja-gameplay/skills/fixed-timestep/SKILL.md) | Faz o jogo se comportar igual a 30, 60 ou 144 FPS, com passo de simulação fixo, interpolação no desenho e proteção contra travadas. | complementar | script |
| [`game-architecture`](../plugins/forja-gameplay/skills/game-architecture/SKILL.md) | Organiza o código do jogo separando regra de desenho, para testar sem abrir o jogo, e traz um jogo web 2D pronto para copiar. | complementar | script, demo |
| [`game-feel`](../plugins/forja-gameplay/skills/game-feel/SKILL.md) | Dá peso às ações com pausa no golpe, tremor de câmera controlado, mola de escala, som e partículas no mesmo quadro, na dose certa. | complementar | script, Godot, C#, C++ |
| [`game-ui`](../plugins/forja-gameplay/skills/game-ui/SKILL.md) | Constrói menus que não quebram, com pilha de telas, foco por controle, escala do celular ao ultrawide, lista longa e opções que salvam. | complementar | demo, Godot, script, C# |
| [`input-handling`](../plugins/forja-gameplay/skills/input-handling/SKILL.md) | Trata teclado, mouse, controle e toque como ações, com zona morta, botão guardado, remapeamento e troca automática de dispositivo. | complementar | Godot, script, C#, C++ |
| [`inventory-items`](../plugins/forja-gameplay/skills/inventory-items/SKILL.md) | Faz a lógica do inventário, com pilhas, itens únicos, equipamento, craft, loja e loot com garantia, sem duplicar nem perder nada. | complementar | Godot, script, C# |
| [`multiplayer-netcode`](../plugins/forja-gameplay/skills/multiplayer-netcode/SKILL.md) | Escolhe e implementa o modelo de rede do jogo, com servidor que manda, previsão no cliente, reconciliação e interpolação, e traz um simulador de ping e perda. | complementar | script, C++ |
| [`physics-fundamentals`](../plugins/forja-gameplay/skills/physics-fundamentals/SKILL.md) | Monta a base da física em qualquer engine, com corpo certo, camadas, força, sono e consulta, cada número medido no Godot. | complementar | Godot, script, C#, fonte |
| [`save-system`](../plugins/forja-gameplay/skills/save-system/SKILL.md) | Salva o progresso sem corromper, com cópia de segurança, versão e migração, em código testado de Godot e de navegador. | complementar | Godot, C#, C++, demo, script |
| [`turn-based-systems`](../plugins/forja-gameplay/skills/turn-based-systems/SKILL.md) | Monta jogo por turnos, tático em grade ou de cartas com a regra separada da animação, e com desfazer, reação, prévia do golpe e máquina que joga. | complementar | Godot, script, C# |
| [`vehicle-handling`](../plugins/forja-gameplay/skills/vehicle-handling/SKILL.md) | Faz carro, moto ou nave ter dirigibilidade boa, com curva de aderência, direção que endurece em alta velocidade, derrapagem controlável e pisos diferentes, com um simulador que mede tudo. | complementar | script |

## forja-audio

Som: síntese por código, música adaptativa e mixagem.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`adaptive-music`](../plugins/forja-audio/skills/adaptive-music/SKILL.md) | Faz a trilha acompanhar o jogo com camadas sincronizadas e trocas no compasso, sem corte brusco nem loop cansativo. | complementar | Godot, demo, C# |
| [`audio-synthesis`](../plugins/forja-audio/skills/audio-synthesis/SKILL.md) | Cria efeitos sonoros e música em loop por código, sem banco de sons, com um script que gera WAV ou síntese em tempo real no navegador. | vídeo: lag | script, demo, Godot |
| [`sound-mix`](../plugins/forja-audio/skills/sound-mix/SKILL.md) | Equilibra música, efeitos, voz e ambiente para o jogador ouvir o que importa, com grupos, prioridade, abafamento automático e medição dos arquivos. | complementar | script, Godot, demo |

## forja-qualidade

Prova de que o jogo funciona: playtest automático, regressão visual, caça a bugs e teste com pessoas.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`automated-playtest`](../plugins/forja-qualidade/skills/automated-playtest/SKILL.md) | Põe bots para jogar milhares de partidas sem tela e devolve a semente de cada travamento, regra quebrada ou beco sem saída, e testa o build real no navegador. | complementar | script, Godot |
| [`bug-hunting`](../plugins/forja-qualidade/skills/bug-hunting/SKILL.md) | Encontra a causa de defeito difícil de jogo com reprodução, hipótese, medição e bisseção, em vez de tentativa e erro. | complementar | prática, script |
| [`human-playtest`](../plugins/forja-qualidade/skills/human-playtest/SKILL.md) | Organiza teste com pessoas de verdade, com roteiro, o que observar, perguntas que não induzem e como transformar o que se viu em mudanças. | complementar | prática |
| [`visual-regression`](../plugins/forja-qualidade/skills/visual-regression/SKILL.md) | Compara capturas de tela com imagens aprovadas e aponta a região que mudou, para o visual não piorar sem ninguém notar. | complementar | script |

## forja-lancamento

Do projeto à loja: build automático, web, Steam, Google Play, App Store, compra dentro do app, classificação indicativa, página de loja, licenças e telemetria.

| Skill | O que faz | Origem | Prova |
|---|---|---|---|
| [`age-rating-compliance`](../plugins/forja-lancamento/skills/age-rating-compliance/SKILL.md) | Prepara a classificação indicativa e as regras para menores, com Brasil primeiro, loot box, chat, anúncio e dados de criança, e um script que lista riscos e perguntas ao advogado. | complementar | script, fonte, prática |
| [`asset-licensing`](../plugins/forja-lancamento/skills/asset-licensing/SKILL.md) | Controla a origem de cada imagem, som, fonte, modelo e conteúdo de IA, aponta licença incompatível e gera os créditos do jogo. | complementar | script, prática |
| [`ci-builds`](../plugins/forja-lancamento/skills/ci-builds/SKILL.md) | Automatiza teste, exportação e entrega do jogo a cada envio, com modelos de GitHub Actions para web e Godot e orientação para Unity e Unreal. | complementar | prática |
| [`game-telemetry`](../plugins/forja-lancamento/skills/game-telemetry/SKILL.md) | Mede onde os jogadores param, morrem e desistem com poucos eventos, respeitando privacidade, e traz um analisador de funil. | complementar | script |
| [`mobile-release`](../plugins/forja-lancamento/skills/mobile-release/SKILL.md) | Leva o jogo pronto ao Google Play e à App Store, com conta, teste fechado, assinatura, privacidade, calendário e um script que reprova o pacote errado antes do envio. | complementar | script, fonte, prática |
| [`monetization-iap`](../plugins/forja-lancamento/skills/monetization-iap/SKILL.md) | Vende dentro do jogo sem perder nem duplicar compra, com Google Play Billing, StoreKit, Steam, assinatura e anúncio com prêmio. | complementar | script, Godot, C#, fonte, prática |
| [`steam-release`](../plugins/forja-lancamento/skills/steam-release/SKILL.md) | Conduz o lançamento na Steam com prazos, página, envio do build, revisão, demo e lista final, contando os períodos obrigatórios de trás para a frente. | complementar | fonte |
| [`store-page-trailer`](../plugins/forja-lancamento/skills/store-page-trailer/SKILL.md) | Prepara página de loja, capsule, capturas e trailer que mostram o jogo em segundos, com os tamanhos aceitos pela Steam. | complementar | prática |
| [`web-publish`](../plugins/forja-lancamento/skills/web-publish/SKILL.md) | Publica jogo no navegador, em itch.io ou site próprio, com build que abre rápido, caminhos certos, compressão, tela de carregamento e verificação automática. | complementar | script, prática |

## Cobertura por engine

Calculada a partir dos blocos de código de cada skill:

- **executado**: o código rodou nos testes do repositório;
- **compila**: compila contra assinaturas da engine e a lógica foi testada; não rodou no editor;
- código: está escrito, e não foi executado aqui;
- orientação: diz o que fazer na engine, sem código;
- vazio: nada sobre ela.

Godot: 49 executado, 0 compila, 3 código, 11 orientação · Web: 62 executado, 0 compila, 1 código, 4 orientação · Unity: 0 executado, 26 compila, 2 código, 34 orientação · Unreal: 0 executado, 14 compila, 0 código, 33 orientação.

| Skill | Godot | Web | Unity | Unreal |
|---|---|---|---|---|
| `agent-build-loop` | orientação | **executado** | orientação |  |
| `genre-recipes` |  | **executado** |  |  |
| `clear-coat` | **executado** | **executado** | orientação | orientação |
| `normal-maps` | **executado** | **executado** | orientação | orientação |
| `pbr-textures` | **executado** | **executado** | orientação | orientação |
| `procedural-noise` | **executado** | **executado** |  |  |
| `roughness-maps` | **executado** | **executado** | orientação | orientação |
| `subsurface-scattering` | **executado** | **executado** | orientação | orientação |
| `trim-sheets` | orientação | **executado** | orientação | orientação |
| `character-animation` | **executado** | **executado** | **compila** | orientação |
| `high-poly-hero` |  | **executado** |  |  |
| `procedural-generation` |  | **executado** |  |  |
| `procedural-instancing` | **executado** | **executado** | orientação | orientação |
| `lighting-2d` | **executado** | **executado** | orientação |  |
| `sprite-animation-2d` | **executado** | **executado** | **compila** |  |
| `tilemaps` | **executado** | **executado** | orientação |  |
| `ambient-occlusion` | **executado** | **executado** | orientação | orientação |
| `hdri-sky` | **executado** | **executado** | **compila** |  |
| `planar-reflections` | **executado** | **executado** |  | orientação |
| `soft-shadows` | **executado** | **executado** | **compila** |  |
| `volumetric-light` | **executado** | **executado** | orientação | orientação |
| `color-grading` | **executado** | **executado** | orientação | orientação |
| `custom-shaders` | **executado** | **executado** | orientação | orientação |
| `emissive-bloom` | **executado** | **executado** | orientação | orientação |
| `motion-blur` | orientação | **executado** | orientação | orientação |
| `particles` | **executado** | **executado** | orientação | orientação |
| `tone-mapping` | **executado** | **executado** | orientação | orientação |
| `billboard-impostors` | orientação | **executado** | orientação | orientação |
| `draw-call-batching` | **executado** | **executado** | orientação | orientação |
| `frustum-culling` | **executado** | **executado** | orientação | orientação |
| `level-of-detail` | **executado** | **executado** | orientação | orientação |
| `light-baking` | **executado** | **executado** | orientação | orientação |
| `mesh-quantization` | orientação | **executado** | orientação | orientação |
| `object-pooling` | **executado** | **executado** | **compila** | **compila** |
| `occlusion-culling` | **executado** | **executado** | orientação | orientação |
| `performance-triage` | orientação | **executado** | **compila** | orientação |
| `texture-compression` | orientação | **executado** | orientação | orientação |
| `effekseer` | código |  | orientação | orientação |
| `jolt-physics` | **executado** |  | orientação | orientação |
| `recast-navigation` | **executado** | orientação | **compila** | **compila** |
| `terrain3d` | código |  |  |  |
| `voxel-tools` | código |  |  |  |
| `godot-csharp` | **executado** | orientação |  |  |
| `godot-workflow` | **executado** |  |  |  |
| `phaser-workflow` |  | **executado** |  |  |
| `threejs-workflow` |  | **executado** |  |  |
| `unity-workflow` |  |  | **compila** |  |
| `unreal-workflow` |  | orientação | código | **compila** |
| `xr-games` | **executado** | **executado** | **compila** |  |
| `unity-addressables-build-size` |  |  | **compila** |  |
| `unity-netcode` |  |  | **compila** |  |
| `unity-tests-ci` |  | orientação | **compila** |  |
| `unreal-ai` |  |  |  | **compila** |
| `unreal-character-input` |  |  |  | **compila** |
| `unreal-replication` |  |  | código | **compila** |
| `unreal-savegame` |  |  |  | **compila** |
| `hud-ux` | **executado** |  | orientação | orientação |
| `localization` | **executado** | **executado** | **compila** |  |
| `camera-systems` | **executado** | **executado** | **compila** | **compila** |
| `character-controller` | **executado** | **executado** | **compila** | **compila** |
| `dialogue-quests` | **executado** | **executado** | **compila** |  |
| `enemy-ai` |  | **executado** | **compila** | **compila** |
| `fixed-timestep` | orientação | **executado** | orientação | orientação |
| `game-architecture` |  | **executado** |  |  |
| `game-feel` | **executado** | **executado** | **compila** | **compila** |
| `game-ui` | **executado** | **executado** | **compila** |  |
| `input-handling` | **executado** | **executado** | **compila** | **compila** |
| `inventory-items` | **executado** | **executado** | **compila** |  |
| `multiplayer-netcode` | orientação | **executado** | orientação | **compila** |
| `physics-fundamentals` | **executado** | **executado** | **compila** |  |
| `save-system` | **executado** | **executado** | **compila** | **compila** |
| `turn-based-systems` | **executado** | **executado** | **compila** |  |
| `vehicle-handling` | orientação | **executado** | orientação | orientação |
| `adaptive-music` | **executado** | **executado** | **compila** |  |
| `audio-synthesis` | **executado** | **executado** |  |  |
| `sound-mix` | **executado** | **executado** | orientação | orientação |
| `automated-playtest` | **executado** | **executado** |  |  |
| `bug-hunting` |  | **executado** |  |  |
| `monetization-iap` | **executado** | **executado** | **compila** | orientação |
| `web-publish` | orientação | código | orientação |  |

Sem bloco de código de engine (método, design, ferramentas e fluxos de trabalho): `forja`, `game-brief`, `name-the-technique`, `project-memory`, `vertical-slice`, `visual-upgrade-ladder`, `asset-pipeline-3d`, `blender-automation`, `pixel-art`, `tree-shaking`, `engine-mcp`, `sculta`, `engine-choice`, `roblox-workflow`, `accessibility`, `core-loop`, `difficulty-balance`, `economy-progression`, `level-design`, `narrative-design`, `onboarding-tutorial`, `combat-system`, `human-playtest`, `visual-regression`, `age-rating-compliance`, `asset-licensing`, `ci-builds`, `game-telemetry`, `mobile-release`, `steam-release`, `store-page-trailer`.
