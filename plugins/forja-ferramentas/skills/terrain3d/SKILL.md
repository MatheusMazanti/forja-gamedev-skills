---
name: terrain3d
description: Cria mapas abertos grandes no Godot com o addon Terrain3D, com escultura, pintura de texturas, vegetação instanciada e LOD automático. Use quando pedirem "terreno", "mundo aberto", "montanha", "heightmap", "Terrain3D" ou quando o chão do mapa for uma malha gigante e lenta no Godot.
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: fonte
---

# Terrain3D

Terrain3D é um addon de terreno em C++ para Godot 4 (licença MIT). A malha fica densa perto da câmera e rala ao longe, acompanhando o jogador, então o custo não cresce com o tamanho do mapa. O mapa vai até 65,5 km de lado, em regiões que só ocupam memória onde existem.

## Quando usar

- Mapa ao ar livre com mais de uns 200 m no Godot.
- É preciso esculpir e pintar no editor, ou gerar o relevo por código.

**Não é esta skill:** cavernas, túneis e chão que o jogador cava (`voxel-tools`: aqui cada ponto tem uma altura só); fase pequena (malha comum basta); three.js, Unity ou Unreal (as duas últimas têm terreno próprio).

## Peça assim

> Instale o Terrain3D **[1.1.0]** em **[projeto]** e crie um terreno de **[2×2 km]** a partir de ruído com semente **[7]**: altura máxima de **[150 m]**, grama em área plana e rocha em inclinação forte (auto shader), grama instanciada só até **[60 m]** do jogador. Gere a navegação da área jogável. Diga o FPS e a memória de vídeo no aparelho alvo.

## Como fazer

1. **Confira a versão.** A 1.1.0 declara compatibilidade a partir do Godot 4.6. Veja as notas da versão antes de atualizar a engine.
2. **Instale:** pela AssetLib do editor, ou copie `addons/terrain_3d` da release do GitHub para o projeto. Ative em *Project Settings → Plugins* e reinicie o editor.
3. **Defina a pasta de dados** (*Data Directory*) no nó `Terrain3D`. Sem ela, o trabalho não é salvo.
4. **Comece pelo relevo grande:** montanha, vale e linha de visão. Detalhe vem depois.
5. **Importe ou gere a altura** em 32 bits. PNG de 8 bits tem 256 níveis e vira escada.
6. **Pinte com poucas texturas**, de 4 a 6, e deixe o auto shader cuidar de inclinação.
7. **Espalhe vegetação** com o instanciador do addon, com distância de corte.
8. **Asse navegação por área**, não o mapa inteiro.

## Código

Trecho condensado do exemplo oficial `demo/src/CodeGenerated.gd` (licença MIT, © 2023-2026 Cory Petkovsek, Roope Palmroos e colaboradores), não executado aqui:

```gdscript
var terrain := Terrain3D.new()
add_child(terrain, true)
terrain.material.auto_shader_enabled = true
terrain.assets.set_texture_asset(0, grama)   # Terrain3DTextureAsset
terrain.assets.set_texture_asset(1, terra)

var ruido := FastNoiseLite.new()
ruido.frequency = 0.0005
var img := Image.create_empty(2048, 2048, false, Image.FORMAT_RF) # altura em 32 bits
for x in 2048:
	for y in 2048:
		img.set_pixel(x, y, Color(ruido.get_noise_2d(x, y), 0, 0, 1))
terrain.region_size = Terrain3D.SIZE_1024
terrain.data.import_images([img, null, null], Vector3(-1024, 0, -1024), 0.0, 150.0)

var y := terrain.data.get_height(Vector3(10, 0, 20)) # altura do chão em um ponto
```

## Plataformas

Tirado do [guia de plataformas](https://github.com/TokisanGames/Terrain3D/blob/main/doc/docs/platforms.md) do projeto, aberto em 30/12/2026:

| Alvo | Situação |
|---|---|
| Windows, Linux | completo |
| macOS | funciona; a assinatura dos binários exige passos extras |
| Android, iOS | relatado como funcional; limitar regiões e usar ETC2/ASTC |
| Web | muito experimental |
| Renderizadores | Forward+, Mobile e Compatibility |

Se o alvo é a web, decida isso antes de construir o mapa.

## Verifique

- Reabra o projeto: o relevo continua lá.
- Ande até a borda de uma região. Não há degrau nem buraco.
- `get_height` devolve a mesma altura em que o personagem pisa.
- Meça o FPS com a vegetação completa, que costuma pesar mais que o terreno.

## Armadilhas

- **Fora das regiões não há colisão.** O jogador cai no infinito. Bloqueie com relevo ou limite.
- **Agente editando arquivos `.res` do terreno** corrompe dados. Mexa pela API do addon ou pelo editor.
- **Atualizar o addon** pode converter os dados. Faça commit antes.

## Skills vizinhas

`level-design` decide o que há no mapa. `procedural-noise` cria o relevo. `recast-navigation` cuida do caminho dos inimigos.

Fonte: [github.com/TokisanGames/Terrain3D](https://github.com/TokisanGames/Terrain3D).
