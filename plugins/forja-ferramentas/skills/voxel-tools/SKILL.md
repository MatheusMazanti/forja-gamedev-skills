---
name: voxel-tools
description: Cria terreno que o jogador cava, constrói e destrói no Godot com o Voxel Tools (godot_voxel), em blocos ou superfície lisa com cavernas. Use quando pedirem "tipo Minecraft", "voxel", "cavar", "terreno destrutível", "cavernas" ou "construir em blocos" no Godot.
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: fonte
---

# Voxel Tools

O módulo de Zylann para Godot (MIT) guarda o mundo em volume, não em altura. Por isso aceita túnel, caverna e buraco feitos durante o jogo. Faz terreno em blocos ou liso, carrega em pedaços em volta do jogador e gera colisão. A troca é complexidade: cavar mexe em malha, física, save e navegação ao mesmo tempo.

## Quando usar

- Cavar, construir ou destruir é a mecânica central.
- O mapa precisa de cavernas e saliências geradas.

**Não é esta skill:** terreno só para andar (`terrain3d`, mais simples e bonito); destruir um muro específico (troque a malha por pedaços); voxel como estilo visual sem edição (modele e use `procedural-instancing`).

## Peça assim

> Monte um protótipo no Godot com Voxel Tools: terreno **[liso, com cavernas]** gerado por ruído com semente **[7]**, visão de **[128 m]**, e uma ferramenta que cava esferas de **[2 m]** onde o jogador aponta. Só edite área carregada. Salve apenas as mudanças. Mostre o tempo de quadro ao cavar sem parar por 10 s.

## Como fazer

1. **Escolha a edição.** Existem duas:

| Edição | Prós | Contras |
|---|---|---|
| Módulo (Godot compilado com voxel) | a mais testada | exige editor e modelos de exportação próprios |
| GDExtension (addon) | usa o Godot oficial, 4.4.1 ou mais novo | mais recente e menos testada, segundo o próprio autor |

Para protótipo, comece pela GDExtension. Misturar as duas no mesmo projeto causa conflito de classes.

2. **Escolha o nó:** `VoxelTerrain` com `VoxelMesherBlocky` para blocos; `VoxelLodTerrain` com `VoxelMesherTransvoxel` para superfície lisa e distância grande.
3. **Escolha o gerador e o canal.** Blocos usam o canal `TYPE`; superfície lisa usa `SDF`. Canal errado gera um mundo vazio, sem mensagem de erro.
4. **Adicione um `VoxelViewer`** à câmera ou ao jogador. Sem ele, nada carrega em jogo.
5. **Edite com `VoxelTool`** e confira antes se a área está carregada.
6. **Salve as diferenças** com um `VoxelStream` (por exemplo, SQLite), não o mundo inteiro.
7. **Decida cedo como os inimigos acham caminho.** Não há solução pronta de navegação para terreno que muda; veja a tabela abaixo.

| Situação | Caminho |
|---|---|
| Blocos, personagem de 1 bloco de largura por 2 de altura | `VoxelAStarGrid3D`, do próprio Voxel Tools, com `VoxelTerrain`: busca na grade e pula 1 bloco. Limite a área: segundo a documentação, 50 voxels de lado já pesam |
| Terreno liso, poucos inimigos por perto | pontos soltos espalhados por raycast e ligados com `AStar3D`, mais desvio local; é barato e menos preciso |
| Navmesh (`NavigationRegion3D`) | sem suporte pronto. Cada escavação e cada pedaço carregado pede nova malha, e parte desse trabalho roda na thread principal e pode engasgar o jogo |

A documentação do projeto chama quase tudo isso de experimental. Se inimigos em terreno liso são o centro do jogo, faça esse protótipo antes de todo o resto.

## Código

API lida na documentação do repositório (versão 1.7), não executada aqui:

```gdscript
@onready var ferramenta: VoxelTool = $VoxelLodTerrain.get_voxel_tool() # guarde: cada chamada cria outro objeto

func cavar(ponto: Vector3, raio: float) -> void:
	ferramenta.channel = VoxelBuffer.CHANNEL_SDF      # CHANNEL_TYPE para blocos
	if not ferramenta.is_area_editable(AABB(ponto - Vector3.ONE * raio, Vector3.ONE * raio * 2)):
		return                                         # fora da área carregada, ou longe demais no LOD
	ferramenta.mode = VoxelTool.MODE_REMOVE
	ferramenta.do_sphere(ponto, raio)
```

Com `VoxelLodTerrain`, só o nível mais próximo pode ser editado. Cavar algo distante não tem efeito.

## Verifique

- Cave, afaste-se, volte: o buraco continua lá.
- Feche e abra o jogo: o buraco foi salvo, e o arquivo é pequeno.
- Com um inimigo perseguindo o jogador, cave o chão entre os dois. Ele acha outro caminho ou desiste; não anda no ar.
- Cave sem parar por 10 s e olhe o p99 do quadro com `quadros.py`, de `performance-triage`.
- Exporte cedo. A GDExtension cobre Windows, Linux, macOS, Android e iOS; a web não aparece na lista do projeto.

## Armadilhas

- **Personagem afunda** no instante da edição: a colisão nova chega alguns quadros depois. Empurre-o para cima ou edite fora dos pés.
- **Inimigo que anda pelo buraco novo ou para diante dele:** o caminho foi calculado antes da escavação. Recalcule os caminhos que passam pela área mexida, e só eles.
- **Refazer o navmesh a cada escavação** pode travar quadros. Se insistir nele, junte várias edições em um pedido só e meça o p99 enquanto alguém cava.
- **Multiplayer** é listado pelo projeto como área em desenvolvimento. Prototipe isso primeiro se o jogo depende disso.
- **Objetos flutuando** depois de cavar embaixo: teste o apoio ao editar.

## Skills vizinhas

`terrain3d` para mundo sem escavação. `recast-navigation` explica o navmesh e como refazê-lo. `save-system` guarda as diferenças. `procedural-generation` define o gerador.

Fontes: [github.com/Zylann/godot_voxel](https://github.com/Zylann/godot_voxel), lido em 27/12/2026, e a página de [navegação](https://github.com/Zylann/godot_voxel/blob/master/doc/source/navigation.md), lida em 29/12/2026.
