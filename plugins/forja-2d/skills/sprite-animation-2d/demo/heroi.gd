# trecho: heroi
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
# fim: heroi

# trecho: acerto
## Quem está no alcance do golpe agora e sabe apanhar. alcance: ShapeCast2D filho deste nó,
## com enabled = false, target_position = Vector2.ZERO e collision_mask só da camada dos inimigos.
func atingidos(alcance: ShapeCast2D, metodo := &"apanhar") -> Array:
	if get_parent() is CollisionObject2D:
		alcance.add_exception(get_parent()) # exclude_parent só tira o pai direto, que é este sprite: o herói bateria em si mesmo
	alcance.force_shapecast_update() # na hora: ligar um Area2D só valeria no próximo passo da física
	var todos := range(alcance.get_collision_count()).map(func(i): return alcance.get_collider(i))
	return todos.filter(func(quem): return quem.has_method(metodo)) # chão e parede não apanham
# fim: acerto
