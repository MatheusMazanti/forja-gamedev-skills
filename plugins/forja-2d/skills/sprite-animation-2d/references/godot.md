# Sprite animation 2D no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd` (tempo e física) e `demo/teste_render.gd` (pixels, no Forward+ e no Compatibility).

O `AnimatedSprite2D` já guarda a sobra do relógio e emite `frame_changed` uma vez por quadro, mesmo quando a tela trava. Falta a ele: camadas de estado, âncora e um evento confiável no quadro 0. É o que `heroi.gd` acrescenta.

Copie [folha.gd](../demo/folha.gd) e [heroi.gd](../demo/heroi.gd). Na cena: `CharacterBody2D` → nó com `heroi.gd`, na altura do chão → `ShapeCast2D` do golpe, com *Collision Mask* só na camada dos inimigos.

## Montar o SpriteFrames por código

```gdscript demo/folha.gd#folha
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
```

Com `const Folha := preload("res://folha.gd")`, a chamada é `sprite.sprite_frames = Folha.do_aseprite(preload("res://heroi.png"), load("res://heroi.json").data)`, no `_enter_tree()` do personagem: no `_ready()` é tarde, porque o do sprite, que é filho, roda antes. Os eventos saem do mesmo arquivo: `sprite.eventos = Folha.eventos_do_aseprite(load("res://heroi.json").data)`. O `.json` é um recurso do Godot 4 e vai junto no jogo exportado. Para editar o resultado no painel, grave uma vez com `ResourceSaver.save(sf, "res://heroi.tres")`.

## Estados, eventos e âncora

```gdscript demo/heroi.gd#heroi
## Estados, eventos e âncora por cima do AnimatedSprite2D. A origem deste nó é o pé do personagem.
extends AnimatedSprite2D

signal evento(nome: StringName) ## o nome que está na tabela de eventos
signal acabou(acao: StringName) ## a ação terminou ou foi cortada: desligue aqui o que ela ligou

@export var ancora := Vector2(16, 24) ## o pé, em pixels, contado do canto do quadro inteiro
var eventos := { &"correr": { 1: &"passo", 4: &"passo" }, &"golpe": { 2: &"golpe" } }
var prioridade := { &"golpe": 1, &"dano": 2, &"morte": 3 }
var fica := [&"morte"] ## segura o último quadro, em vez de voltar

var _fundo := &"parado"
var _acao := &""
var _trocando := false

func _ready() -> void:
	centered = false
	offset = -ancora
	frame_changed.connect(_entrou_no_quadro) # sai uma vez por quadro, mesmo quando a tela atrasa
	animation_finished.connect(_terminou)
	_tocar(_fundo)

## O que o corpo está fazendo. Chame todo passo: o mesmo nome não recomeça, só muda o ritmo.
func base(nome: StringName, ritmo := 1.0) -> void:
	_fundo = nome
	if _acao == &"":
		if animation != nome: # não chame play() sempre: ele recomeça a animação que já terminou, e o pulo fica em laço
			_tocar(nome)
		speed_scale = ritmo

## Golpe, dano, morte: toca uma vez por cima da base e volta sozinho. Devolve false se já toca algo de prioridade igual ou maior.
func agir(nome: StringName) -> bool:
	var antes := _acao
	if antes != &"" and prioridade.get(nome, 0) <= prioridade.get(antes, 0): # ação fora da tabela vale 0
		return false
	_acao = nome
	speed_scale = 1.0 # o golpe não herda o ritmo da corrida
	sprite_frames.set_animation_loop_mode(nome, SpriteFrames.LOOP_NONE) # ação que repete nunca acaba, e o personagem trava nela
	if antes != &"":
		acabou.emit(antes) # antes de tocar: o fim do golpe não pode apagar o que o quadro 0 do dano ligou
	_tocar(nome)
	return true

## Depois da morte, que segura o último quadro para sempre: devolve o controle à base.
func renascer() -> void:
	_acao = &""
	_tocar(_fundo)

## Vira e achata em torno do pé, porque a origem do nó está nele. Nunca escale o CharacterBody2D.
func postura(esquerda: bool, achatar := Vector2.ONE) -> void:
	scale = Vector2(-achatar.x if esquerda else achatar.x, achatar.y)

func _tocar(nome: StringName) -> void:
	_trocando = true # play() só emite frame_changed se o número do quadro mudar: o evento do quadro 0 ora sairia, ora não
	play(nome)
	_trocando = false
	_entrou_no_quadro()

func _entrou_no_quadro() -> void:
	if not _trocando and eventos.get(animation, {}).has(frame):
		evento.emit(eventos[animation][frame])

func _terminou() -> void:
	var foi := _acao
	if foi == &"":
		return # a base que não repete, como o pulo, segura o último quadro
	if foi not in fica:
		_acao = &""
	acabou.emit(foi)
	if _acao == &"": # quem ouviu o fim pode ter emendado outro golpe
		_tocar(_fundo)
```

No corpo, a cada `_physics_process`: `heroi.base(&"correr", absf(velocity.x) / 96.0)`, e `heroi.agir(&"golpe")` no botão. Ação que não está em `prioridade` vale 0 e cede a todas as da tabela. `velocity.x` de 96 px/s é a velocidade em que o pé da sua corrida não desliza; troque pela sua.

## Acertar no quadro do golpe

```gdscript demo/heroi.gd#acerto
## Quem está no alcance do golpe agora e sabe apanhar. alcance: ShapeCast2D filho deste nó,
## com enabled = false, target_position = Vector2.ZERO e collision_mask só da camada dos inimigos.
func atingidos(alcance: ShapeCast2D, metodo := &"apanhar") -> Array:
	if get_parent() is CollisionObject2D:
		alcance.add_exception(get_parent()) # exclude_parent só tira o pai direto, que é este sprite: o herói bateria em si mesmo
	alcance.force_shapecast_update() # na hora: ligar um Area2D só valeria no próximo passo da física
	var todos := range(alcance.get_collision_count()).map(func(i): return alcance.get_collider(i))
	return todos.filter(func(quem): return quem.has_method(metodo)) # chão e parede não apanham
```

Ligue assim: `heroi.evento.connect(func(nome): if nome == &"golpe": for alvo in heroi.atingidos($Heroi/Alcance): alvo.apanhar())`. Quem não tem o método `apanhar` fica de fora, como o chão; para outro nome, passe-o em `metodo`. Como o `ShapeCast2D` é filho do sprite, vira junto com ele: o teste acerta quem está à esquerda só quando o herói olha para a esquerda.

## Quando preferir o AnimationPlayer

| Use `AnimatedSprite2D` | Use `AnimationPlayer` |
|---|---|
| a animação só troca de imagem e avisa um evento | a mesma linha do tempo mexe em hitbox, som, partícula, posição ou cor |
| inimigos simples, efeitos, moedas | o evento decide partida: rede, replay, jogo de luta |
| folha exportada do Aseprite, sem mais nada | várias partes separadas (corpo, arma) andando juntas |

O `AnimatedSprite2D` anda com a tela. O `AnimationPlayer` pode andar no passo da física, e aí o evento cai sempre no mesmo passo. No teste, um golpe de 150 ms acertou no passo 9 em todas as vezes, com e sem travada. Não use os dois ao mesmo tempo no mesmo sprite.

```gdscript demo/golpe_player.gd#player
## Copia uma animação do SpriteFrames para um AnimationPlayer, com os eventos em uma trilha de método.
## sprite é o caminho do AnimatedSprite2D, e dono o do nó que tem o método _no_evento(nome), contados do root_node do player.
static func copiar(sf: SpriteFrames, nome: StringName, eventos: Dictionary, sprite: NodePath, dono: NodePath) -> Animation:
	var a := Animation.new()
	var qual := a.add_track(Animation.TYPE_VALUE)
	a.track_set_path(qual, "%s:animation" % sprite)
	a.track_insert_key(qual, 0.0, nome)
	var quadro := a.add_track(Animation.TYPE_VALUE) # depois da trilha do nome: trocar o nome zera o quadro
	a.track_set_path(quadro, "%s:frame" % sprite)
	a.value_track_set_update_mode(quadro, Animation.UPDATE_DISCRETE)
	var chamadas := a.add_track(Animation.TYPE_METHOD)
	a.track_set_path(chamadas, dono)
	var t := 0.0
	for i in sf.get_frame_count(nome):
		a.track_insert_key(quadro, t, i)
		if eventos.has(i):
			a.track_insert_key(chamadas, t, { method = &"_no_evento", args = [eventos[i]] })
		t += sf.get_frame_duration(nome, i) / sf.get_animation_speed(nome)
	a.length = t
	return a

static func no_passo_da_fisica(player: AnimationPlayer) -> void:
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_PHYSICS
	player.callback_mode_method = AnimationMixer.ANIMATION_CALLBACK_MODE_METHOD_IMMEDIATE
```

## Conferir

- *Debug → Visible Collision Shapes*: o alcance vira com o personagem.
- Ponha `OS.delay_msec(300)` no `_process` por um instante: o golpe ainda acerta uma vez.

## Só no Godot

- **`flip_h` não vira o `offset`.** Com o pé fora do meio do quadro, virar andou 8 px no teste. Escalar o nó cuja origem é o pé resolve isso e o achatamento juntos.
- **`scale.x = -1` no `CharacterBody2D`** funciona uma vez. Depois de um passo da física, a engine o lê como rotação de 180° com `y` negativo, e o próximo `scale.x = -1` desvira o personagem. Vire só o nó visual.
- **`frame_changed` cala no quadro 0** quando a animação anterior também estava no 0. O passo ou a voz do primeiro quadro ora saem, ora não.
- **`play()` recomeça a animação que terminou.** Chamado a cada passo, põe o pulo em laço. `base()` só toca quando o nome muda.
- **`filter_clip` desligado** deixa a cor do quadro vizinho entrar com filtro linear: 120 pixels em um quadro de 16 px ampliado 5,37×. Com ele, nenhum.
- **`set_animation_loop`** está obsoleto na 4.8: use `set_animation_loop_mode`, que também tem vaivém.
