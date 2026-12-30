# Fontes e julgamento das dicas

A Forja partiu de sete vídeos curtos. Este documento registra o que cada um diz, o que se confirmou e o que mudou. Os vídeos foram transcritos por reconhecimento de fala e lidos quadro a quadro. Os textos daqui são resumo próprio.

## Os vídeos

| Código | Assunto |
|---|---|
| `turbo` | corrida ao pôr do sol: 12 termos no lugar de "deixa realista" |
| `lag` | corrida urbana: 12 termos no lugar de "corrige o lag" |
| `hover` | rua cyberpunk na chuva: 6 termos |
| `rally` | rali na neve: 12 termos |
| `cinco-ferramentas` | cinco bibliotecas grátis para "jogo de estúdio grande" |
| `sculta` | modelagem 3D por texto, feita para agentes |
| `talos` | Talos Engine, engine para agentes criarem e testarem jogos |

Links recebidos (os arquivos chegaram sem dizer qual link era de qual vídeo): [1](https://www.instagram.com/reel/DhbFapateJF/) · [2](https://www.instagram.com/reel/DhakwusIGEz/) · [3](https://www.instagram.com/reel/Dha2gwVzMCY/) · [4](https://www.instagram.com/reel/DhZ5HlpAIuR/) · [5](https://www.instagram.com/reel/DhBn3aTO3iL/) · [6](https://www.instagram.com/reel/Dg2kTRYtRby/) · [7](https://www.instagram.com/reel/DhFwnQETaVa/)

Quatro deles prometem "os prompts" a quem comentar. Não tivemos acesso a esses textos: a seção **Peça assim** de cada skill é original.

## Veredito geral

A lição principal dos quatro vídeos de corrida tem fundamento: **nomear a técnica dá resultado melhor que descrever a vontade**. O que falta neles é quando usar, com que números, como conferir e o que dá errado. É isso que as skills acrescentam.

**✔ confirmada** · **◐ certa, com ressalva** · **✖ não se sustenta como foi dita**

## Visual (`turbo`, `hover`, `rally`)

| Dica | Veredito | O que medimos ou corrigimos | Skill |
|---|---|---|---|
| Ruído procedural transforma cor chapada em asfalto e neve | ✔ | sem nenhuma textura a mais | `procedural-noise` |
| Normal map cria rachadura e marca de pneu | ✔ | mesma contagem de triângulos; só aparece com luz de lado | `normal-maps` |
| Roughness map separa molhado de seco | ✔ | exige céu ou ambiente para refletir | `roughness-maps` |
| Ambient occlusion escurece cantos | ◐ | os passes prontos saíram do three.js para WebGL; foi preciso escrever um | `ambient-occlusion` |
| Sombra suave com sol baixo põe o carro no chão | ◐ | `PCFSoftShadowMap`, comum em tutoriais, foi removido | `soft-shadows` |
| Malha high poly transforma a caixa em carro | ◐ | o que conta é silhueta e chanfro no objeto de destaque, não polígono em tudo | `high-poly-hero` |
| Clear coat dá brilho à pintura | ✔ | quase invisível sem ambiente com contraste | `clear-coat` |
| Reflexo planar espelha carro e lago | ◐ | desenha a cena duas vezes: 20 → 41 chamadas | `planar-reflections` |
| Névoa e luz volumétrica dão profundidade | ✔ | densidade alta lava a imagem; a primeira versão reprovou | `volumetric-light` |
| Motion blur dá velocidade | ◐ | borra também o carro, se não houver máscara; precisa de opção para desligar | `motion-blur` |
| Emissivo com bloom acende letreiro e chama | ◐ | o limite fica 20% acima do branco mais iluminado da cena; em 1,0, uma parede ao sol também brilha. Raio alto cobriu a tela de névoa | `emissive-bloom` |
| ACES equilibra tudo | ◐ | reduz os pixels com um canal no máximo (27% → 1,4%, cada curva com a exposição calibrada), mas muda matiz; AgX e Neutral servem melhor a outros estilos | `tone-mapping` |
| HDRI traz a hora do dia | ✔ | o degrau que mais mudou a imagem antes do pós-processamento | `hdri-sky` |
| Subsurface faz a neve brilhar | ◐ | o three.js não traz pronto; usamos uma aproximação declarada | `subsurface-scattering` |
| Partículas saem das rodas | ✔ | 1.600 em uma chamada, no lugar de 400 malhas soltas | `particles` |
| Instancing povoa a rua | ✔ | cerca de 3 mil peças por 4 chamadas | `procedural-instancing` |
| Texturas PBR dão tijolo e ferrugem | ✔ | o ganho vem de os mapas concordarem entre si | `pbr-textures` |
| Color grading vira cinema | ✔ | só depois de luz e material resolvidos | `color-grading` |

## Desempenho (`lag`)

O vídeo mostra 16 → 60 FPS e 147 → 1,4 MB. São números daquela cena, e não foram reproduzidos aqui. Medimos o que não depende da placa de vídeo.

| Dica | Veredito | O que medimos ou corrigimos | Skill |
|---|---|---|---|
| Frustum culling remove o que está atrás | ◐ | já vem ligado; o ganho está em dividir lotes: 1,08 milhão → 298 mil triângulos | `frustum-culling` |
| Occlusion culling remove o que está atrás da parede | ✔ | 222 → 43 chamadas, 0,00% dos pixels | `occlusion-culling` |
| Batching envia a rua como um pedido | ✔ | 784 → 2 chamadas, imagem idêntica | `draw-call-batching` |
| LOD simplifica o carro distante | ✔ | 1,13 milhão → 31 mil triângulos | `level-of-detail` |
| Impostors transformam o skyline em cartolina | ✔ | 756 mil → 24 mil triângulos | `billboard-impostors` |
| Baking pinta as lâmpadas | ✔ | 25 → 0 luzes, 0,03% de diferença | `light-baking` |
| Pooling reaproveita faíscas | ◐ | menos coleta de lixo (58 → 14 ms), mas o pior quadro não melhorou com objetos simples em JavaScript | `object-pooling` |
| Quantização encolhe a malha | ✔ | 48 → 20 bytes por vértice, erro de 0,06 mm em 4 m | `mesh-quantization` |
| Trim sheet cobre a rua com uma imagem | ✔ | 6 → 1 textura, 10 → 1 chamada | `trim-sheets` |
| Tree shaking tira código morto | ◐ | `import * as THREE` não atrapalha; CommonJS custa 40% a mais; o piso é de 130 KB | `tree-shaking` |
| Síntese toca música por matemática | ◐ | ótima para efeito e estilo retrô; não substitui gravação | `audio-synthesis` |
| A cidade vira um número | ◐ | troca tamanho por tempo de geração, e exige validar que o mapa é jogável | `procedural-generation` |

Faltava ao vídeo o passo zero: descobrir o gargalo. Virou `performance-triage`.

## Ferramentas

| Dica | Veredito | O que encontramos em 27/12/2026 | Skill |
|---|---|---|---|
| Jolt é o motor de Horizon Forbidden West e Death Stranding 2 | ✔ | confirmado no repositório oficial. No Godot 4.8 já vem embutido, mas `DEFAULT` ainda ativa o motor antigo | `jolt-physics` |
| Terrain3D faz mapa gigante | ✔ | até 65,5 km de lado; na web, muito experimental | `terrain3d` |
| Effekseer cuida das explosões | ✔ | livre, com plugin para Godot 4; o editor é visual | `effekseer` |
| Voxel Tools deixa cavar e destruir | ✔ | o autor avisa que a versão em addon é menos testada | `voxel-tools` |
| Recast faz os inimigos acharem caminho, até em multidão | ✔ | já está dentro de Unity, Unreal e Godot; não é preciso instalar | `recast-navigation` |
| "Entrega as cinco ao Claude e ele monta o jogo" | ✖ | cada uma pede configuração, e várias só servem ao Godot. Juntar as cinco sem precisar piora o projeto | `engine-choice` |
| Sculta tem 1,7 MB e é 80 vezes mais rápido | ◐ | hoje são 5,7 a 7,2 MB; a velocidade é teste do próprio projeto | `sculta` |
| Com Sculta, o modelo barato vai de 4/6 a 6/6 | ◐ | está no README do projeto. Antes da correção eram 3/6; o 6/6 veio de um novo teste nas mesmas 6 peças | `sculta` |
| Sculta é grátis | ◐ | sim, sob GPL-3.0: cuidado ao embutir no jogo | `sculta` |
| 18 mil estrelas em 10 dias | não confirmada | | `sculta` |
| Talos deixa agentes criarem e testarem jogos | ◐ | acesso por convite, código fechado, termos comerciais contraditórios nas reportagens | `engine-choice` |
| Talos abre em 0,8 s | não verificada | o Godot sem janela abriu em 0,03 s (`godot --headless --quit`) | `engine-choice` |

## Outras consultas

- Documentação dos plugins do Claude Code e a [especificação Agent Skills](https://agentskills.io/specification).
- Código do three.js 0.188 e o executável do Godot 4.8, usados para confirmar nomes de API e limites dos renderizadores.
- [awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills) (Apache-2.0), a maior biblioteca parecida que encontramos: serviu para comparar cobertura. Nenhum texto ou código foi copiado.
- Buscas na web para Steam, itch.io, Unity e Talos. Onde a página oficial não pôde ser aberta, a skill avisa.
