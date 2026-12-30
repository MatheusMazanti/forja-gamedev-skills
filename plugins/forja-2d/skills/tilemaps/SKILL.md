---
name: tilemaps
description: Monta fases 2D em blocos, com camadas, colisão e mapa em letras que o agente escreve, em código testado de Godot e de Canvas 2D. Use quando o personagem engancha entre blocos, aparecem linhas entre os tiles, ou quando pedirem "tilemap", "tileset", "autotile", "Tiled", "LDtk" ou "fase 2D".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, demo, script
---

# Tilemaps

Um mapa em blocos é uma tabela, e tabela é texto: o agente desenha uma fase inteira em caracteres, você ajusta no editor, e um teste confere se dá para terminar. É o formato de fase mais produtivo para trabalhar com IA.

## Quando usar

- Plataforma, vista de cima, tático, masmorra em grade.

**Não é esta skill:** o que pôr na fase e em que ritmo (`level-design`); gerar por semente (`procedural-generation`); desenhar os blocos (`pixel-art`).

## Peça assim

> Crie a **[fase 1]** em texto, com **[60×17]** blocos de 16 px: `#` chão, `.` vazio, `^` espinho, `o` moeda, `P` início, `F` fim. Respeite o alcance do pulo do meu controlador (vão normal de até 6 blocos). Gere a fase a partir do texto, com colisão, no **[`TileMapLayer` do Godot 4.8 / Canvas 2D]**. Linha torta ou letra desconhecida para tudo, com o número da linha. Teste sem janela que o personagem pousa e que existe caminho até `F`.

## Como fazer

1. **Separe em camadas:** fundo, terreno com colisão, enfeite da frente, objetos. Só uma colide.
2. **Escreva o mapa em texto** no repositório. Diferença de fase vira diferença de linha.
3. **Deixe o autotile** escolher cantos e bordas: 47 peças no conjunto completo, 16 no simples.
4. **Objetos não são blocos.** `P`, `o` e inimigos saem da grade e nascem com o pé no meio do bloco.
5. **Colisão contínua.** Junte blocos vizinhos em retângulos grandes. O Godot junta sozinho, mas em pedaços de 16×16 blocos.
6. **Valide antes de montar:** toda linha com o mesmo tamanho, toda letra na legenda, início e fim uma vez só. Depois, que há caminho.
7. **Varie:** 2 ou 3 versões do bloco mais comum, sorteadas por posição.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | a seção abaixo | executado |
| Navegador, sem biblioteca | [references/web.md](references/web.md): o leitor de [scripts/mapa.mjs](scripts/mapa.mjs) e o desenho em pedaços guardados | executado |

### Godot 4.8 (testado em `demo/teste.gd` e `demo/teste_render.gd`)

`TileMap` com camadas é o antigo; agora é um nó `TileMapLayer` por camada. Este script fica no nó que colide. Em `cenas`, cada letra que não é `#` nem `.` aponta para uma cena:

```gdscript demo/fase.gd#fase
extends TileMapLayer
# Monta a fase a partir do texto: "#" é chão com colisão, "." é vazio, e cada outra letra vira uma cena. Ponha em um nó TileMapLayer e preencha no Inspector.

@export var textura: Texture2D # o bloco do chão é o primeiro, no canto de cima à esquerda
@export var cenas: Dictionary[String, PackedScene] # letra e cena: "P" o herói, "o" a moeda. A origem da cena fica no pé, no meio do bloco
@export var unicas := "" # letras que precisam aparecer uma vez só, como "PF": o herói e o fim
@export_multiline var mapa := "............\n............\n....##......\n############"

## Todos os problemas do mapa, com linha e coluna a partir de 1. Vazio quando está certo. Use também no teste da fase.
static func conferir(texto: String, letras: Array, uma_vez := "") -> String:
	var linhas := separar(texto)
	var erros := PackedStringArray()
	for letra in uma_vez:
		if texto.count(letra) != 1:
			erros.append("a letra '%s' aparece %d vezes, e precisa ser 1" % [letra, texto.count(letra)])
	for y in linhas.size():
		if linhas[y].length() != linhas[0].length():
			erros.append("linha %d: tem %d letras, e a primeira tem %d" % [y + 1, linhas[y].length(), linhas[0].length()])
		for x in linhas[y].length():
			if linhas[y][x] not in ["#", "."] + letras:
				erros.append("linha %d, coluna %d: letra '%s' desconhecida" % [y + 1, x + 1, linhas[y][x]])
	return "\n".join(erros)

static func separar(texto: String) -> PackedStringArray:
	return texto.replace("\r", "").strip_edges().split("\n") # o Windows põe um \r no fim de cada linha

func _ready() -> void:
	var erros := conferir(mapa, cenas.keys(), unicas)
	if erros:
		push_error("mapa de %s:\n%s" % [name, erros]) # sem isto, a letra trocada some da fase, e ninguém sabe por quê
		return
	var bloco := Vector2i(16, 16)
	var fonte := TileSetAtlasSource.new()
	fonte.texture = textura
	fonte.texture_region_size = bloco
	fonte.create_tile(Vector2i.ZERO)
	tile_set = TileSet.new()
	tile_set.tile_size = bloco
	tile_set.add_physics_layer()  # estas duas linhas vêm antes do polígono: depois dele, o bloco fica sem colisão
	tile_set.add_source(fonte, 0)
	var dado := fonte.get_tile_data(Vector2i.ZERO, 0)
	var m := bloco / 2.0
	dado.add_collision_polygon(0)
	dado.set_collision_polygon_points(0, 0, PackedVector2Array([-m, Vector2(m.x, -m.y), m, Vector2(-m.x, m.y)])) # a origem é o centro do bloco
	physics_quadrant_size = 128   # em blocos: os vizinhos viram uma forma só. Com 16, o padrão, uma caixa ainda engancha nas divisas
	var linhas := separar(mapa)
	for y in linhas.size():
		for x in linhas[y].length():
			if linhas[y][x] == "#":
				set_cell(Vector2i(x, y), 0, Vector2i.ZERO)
			elif linhas[y][x] in cenas:
				var objeto: Node2D = cenas[linhas[y][x]].instantiate()
				objeto.position = map_to_local(Vector2i(x, y)) + Vector2(0, m.y)
				add_child(objeto)
```

Com uma linha torta ou uma letra fora da legenda, a fase não monta, e o erro diz a linha e a coluna.

O teste solta corpos sobre o degrau e sobre o chão e confere que eles pousam na altura exata. Depois empurra 24 caixas (`RigidBody2D`) por 120 blocos em linha reta e conta as que param sozinhas em uma emenda:

| `physics_quadrant_size` | Corpos de física | Caixas presas |
|---|---|---|
| 1, um corpo por bloco | 120 | 22 |
| 16, o padrão | 8 | 4 |
| 128, como no código | 1 | 0 |

O `CharacterBody2D`, com `move_and_slide()`, não enganchou em nenhum dos três. Trocar o retângulo por uma cápsula também resolve no valor padrão: nenhuma das 24 ficou presa. O preço do pedaço grande é que `get_coords_for_body_rid()` deixa de apontar o bloco exato da batida; use `local_to_map()` com o ponto de contato.

### Outras engines

Não executado aqui; confirme na sua versão.

- **Phaser:** `tilemap` do Tiled em JSON, ou o texto lido por `scripts/mapa.mjs` (`phaser-workflow`).
- **Unity:** *Tilemap* com *Composite Collider 2D*, que junta os blocos, e *Rule Tile* para autotile.
- **Editores:** Tiled e LDtk salvam em JSON, que o agente também lê.

## Verifique

- Ande de ponta a ponta encostado no chão e nas paredes, e empurre uma caixa pelo mesmo caminho: nada engancha.
- Mude o zoom e ande: nenhuma linha entre os blocos.
- O caminho do início ao fim existe com o alcance real do pulo.
- Apague uma letra do meio de uma linha: o jogo para e diz qual linha é.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs tilemaps`, `node bancada/scripts.mjs tilemaps` e `node bancada/visual.mjs tilemaps`.

## Armadilhas

- **Linhas finas entre blocos:** a textura vizinha vaza quando o filtro é linear. No Godot 4.8 isso só acontece com `use_texture_padding` desligado na fonte do TileSet: medido com zoom quebrado, dá zero pixel vazado com ele ligado, que é o padrão, ou com o filtro *Nearest*. Em engine sem esse ajuste, repita a borda de cada bloco 1 a 2 px para fora no atlas. Em Canvas 2D elas vêm da posição quebrada, até com cor lisa: desenhe em pedaços (`references/web.md`).
- **Caixa ou inimigo com física engancha no chão plano:** é a emenda entre dois corpos. Suba o `physics_quadrant_size`, ou use cápsula no lugar do retângulo.
- **Mapa enorme em um nó só:** divida em salas e carregue as próximas.
- **Editar o mesmo mapa no texto e no editor** gera conflito. Escolha um como fonte.

## Skills vizinhas

`level-design` calcula vãos com o mesmo bloco. `pixel-art` fornece os desenhos. `procedural-generation` pode gerar o texto.
