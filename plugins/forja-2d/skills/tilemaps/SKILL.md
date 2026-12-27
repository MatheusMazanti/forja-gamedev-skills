---
name: tilemaps
description: Monta fases 2D em blocos com camadas, colisão, autotile e mapas em texto que o agente lê e escreve, com código de Godot testado. Use quando o personagem engancha entre blocos, aparecem linhas entre os tiles, o mapa é trabalhoso de editar, ou quando pedirem "tilemap", "tileset", "autotile", "Tiled", "LDtk" ou "fase 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Tilemaps

Um mapa em blocos é uma tabela, e tabela é texto: o agente desenha uma fase inteira em caracteres, você ajusta no editor, e um teste confere se dá para terminar. É o formato de fase mais produtivo para trabalhar com IA.

## Quando usar

- Plataforma, vista de cima, tático, masmorra em grade.

**Não é esta skill:** o que pôr na fase e em que ritmo (`level-design`); gerar por semente (`procedural-generation`); desenhar os blocos (`pixel-art`).

## Peça assim

> Crie a **[fase 1]** em texto, com **[60×17]** blocos de 16 px: `#` chão, `.` vazio, `^` espinho, `o` moeda, `P` início, `F` fim. Respeite o alcance do pulo do meu controlador (vão normal de até 6 blocos). Gere o `TileMapLayer` no Godot 4.8 a partir do texto, com colisão, e teste sem janela que o personagem pousa e que existe caminho até `F`.

## Como fazer

1. **Separe em camadas:** fundo, terreno com colisão, enfeite da frente, objetos. Só uma colide.
2. **Escreva o mapa em texto** no repositório. Diferença de fase vira diferença de linha.
3. **Deixe o autotile** escolher cantos e bordas: 47 peças no conjunto completo, 16 no simples.
4. **Objetos não são blocos.** `P`, `o` e inimigos viram cenas.
5. **Colisão contínua.** Junte blocos vizinhos em retângulos quando a engine não fizer.
6. **Valide:** início e fim existem, há caminho, nenhum objeto dentro da parede.
7. **Varie:** 2 ou 3 versões do bloco mais comum, sorteadas por posição.

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

`TileMap` com camadas é o antigo; agora é um nó `TileMapLayer` por camada.

```gdscript
const MAPA := ["............", "............", "....##......", "############"]

var tiles := TileSet.new()
tiles.tile_size = Vector2i(16, 16)
tiles.add_physics_layer()          # antes de definir os polígonos
tiles.add_source(fonte, 0)         # TileSetAtlasSource com textura e create_tile()
var dado := fonte.get_tile_data(Vector2i.ZERO, 0)
dado.add_collision_polygon(0)
dado.set_collision_polygon_points(0, 0, PackedVector2Array([Vector2(-8, -8), Vector2(8, -8), Vector2(8, 8), Vector2(-8, 8)]))

for y in MAPA.size():
	for x in MAPA[y].length():
		if MAPA[y][x] == "#":
			camada.set_cell(Vector2i(x, y), 0, Vector2i.ZERO)
```

As coordenadas do polígono têm origem no centro do bloco. O teste solta um corpo sobre o degrau e confere que ele pousa na altura exata.

### Outras engines

- **Phaser e web:** exporte do Tiled em JSON, ou leia o texto direto.
- **Unity:** *Tilemap* com *Composite Collider 2D*, que junta os blocos, e *Rule Tile* para autotile.
- **Editores:** Tiled e LDtk salvam em JSON, que o agente também lê.

## Verifique

- `node bancada/godot.mjs tilemaps` passa.
- Ande de ponta a ponta encostado no chão e nas paredes: não engancha.
- Mude o zoom e ande: nenhuma linha entre os blocos.
- O caminho do início ao fim existe com o alcance real do pulo.

## Armadilhas

- **Linhas finas entre blocos:** a textura vizinha vaza. Deixe 1 a 2 px de margem repetida no atlas, filtro *Nearest* e câmera em pixel inteiro.
- **Enganchar em emenda** de chão plano: use cápsula no personagem ou una a colisão.
- **Mapa enorme em um nó só:** divida em salas e carregue as próximas.
- **Editar o mesmo mapa no texto e no editor** gera conflito. Escolha um como fonte.

## Skills vizinhas

`level-design` calcula vãos com o mesmo bloco. `pixel-art` fornece os desenhos. `procedural-generation` pode gerar o texto.
