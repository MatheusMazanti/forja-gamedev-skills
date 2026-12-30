## Monta um SpriteFrames por código, a partir de uma folha em grade ou do JSON do Aseprite.
extends RefCounted

# trecho: folha
static func recorte(textura: Texture2D, area: Rect2, margem := Rect2()) -> AtlasTexture:
	var t := AtlasTexture.new()
	t.atlas = textura
	t.region = area
	t.margin = margem      # devolve o que o --trim cortou: sem isto, cada quadro tem um centro e o corpo treme
	t.filter_clip = true   # não deixa o filtro linear puxar a cor do quadro vizinho
	return t

static func _animacao(sf: SpriteFrames, nome: StringName, repete: bool) -> void:
	sf.add_animation(nome)
	sf.set_animation_speed(nome, 10.0) # 10 FPS: a duração 1.0 vale 100 ms
	sf.set_animation_loop_mode(nome, SpriteFrames.LOOP_LINEAR if repete else SpriteFrames.LOOP_NONE)

static func _nova() -> SpriteFrames:
	var sf := SpriteFrames.new()
	sf.remove_animation(&"default")
	return sf

## Uma animação por linha da folha: [{ nome = &"correr", ms = [80, 80, 80, 80], repete = true }, ...]
static func da_grade(textura: Texture2D, tamanho: Vector2, linhas: Array, margem := 0.0, espaco := 0.0) -> SpriteFrames:
	var sf := _nova()
	for y in linhas.size():
		_animacao(sf, linhas[y].nome, linhas[y].repete)
		for x in linhas[y].ms.size():
			var canto := Vector2(margem, margem) + Vector2(x, y) * (tamanho + Vector2(espaco, espaco))
			sf.add_frame(linhas[y].nome, recorte(textura, Rect2(canto, tamanho)), linhas[y].ms[x] / 100.0)
	return sf

## json: o resultado de JSON.parse_string() sobre o arquivo do Aseprite (json-hash ou json-array, com --list-tags).
static func do_aseprite(textura: Texture2D, json: Dictionary) -> SpriteFrames:
	var sf := _nova()
	var quadros: Array = json.frames.values() if json.frames is Dictionary else json.frames
	for tag in json.meta.frameTags:
		_animacao(sf, tag.name, not tag.has("repeat"))
		for i in _ordem(tag):
			var q: Dictionary = quadros[i]
			var area := Rect2(q.frame.x, q.frame.y, q.frame.w, q.frame.h)
			var inteiro := Vector2(q.sourceSize.w, q.sourceSize.h)
			var margem := Rect2(Vector2(q.spriteSourceSize.x, q.spriteSourceSize.y), inteiro - area.size)
			sf.add_frame(tag.name, recorte(textura, area, margem), q.duration / 100.0)
	return sf

static func _ordem(tag: Dictionary) -> Array:
	var ida := range(int(tag.from), int(tag.to) + 1)
	if tag.direction.ends_with("reverse"):
		ida.reverse()
	var volta := ida.duplicate()
	volta.reverse()
	var vaivem: bool = tag.direction.begins_with("pingpong")
	var ordem := ida.duplicate()
	if vaivem and not tag.has("repeat"):
		ordem += volta.slice(1, -1) # as pontas não se repetem
	for k in range(1, int(tag.get("repeat", 1))): # Repeat 1 no vaivém é só a ida
		ordem += (volta if k % 2 else ida).slice(1) if vaivem else ida
	return ordem

## O que está escrito no User Data de cada cel (--list-layers), no formato de heroi.eventos: { animação: { quadro: nome } }.
static func eventos_do_aseprite(json: Dictionary) -> Dictionary:
	var nomes := {}
	for camada in json.meta.get("layers", []):
		for cel in camada.get("cels", []):
			if cel.has("data"):
				nomes[int(cel.frame)] = StringName(cel.data)
	var saida := {}
	for tag in json.meta.frameTags:
		var ordem := _ordem(tag)
		var da_tag := {}
		for k in ordem.size():
			var nome: StringName = nomes.get(ordem[k], &"")
			if nome != &"" and (k == 0 or nomes.get(ordem[k - 1], &"") != nome): # cel ligado leva o mesmo texto a todo quadro que segura: vale o primeiro
				da_tag[k] = nome
		saida[StringName(tag.name)] = da_tag
	return saida
# fim: folha
