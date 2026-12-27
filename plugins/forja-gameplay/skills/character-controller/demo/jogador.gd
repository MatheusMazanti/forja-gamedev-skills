class_name Jogador
extends CharacterBody2D
## Plataforma 2D com altura e tempo de pulo definidos em números de design, não em gravidade.

@export var velocidade := 220.0          ## px/s
@export var tempo_ate_maxima := 0.10     ## s para chegar à velocidade máxima
@export var tempo_ate_parar := 0.08
@export var altura_pulo := 72.0          ## px
@export var tempo_ate_topo := 0.36       ## s
@export var tempo_de_queda := 0.28       ## s: menor que a subida, para o pulo não flutuar
@export var altura_minima := 22.0        ## px, ao soltar o botão cedo
@export var tolerancia_borda := 0.10     ## s (coyote time)
@export var memoria_do_botao := 0.12     ## s (jump buffer)
@export var queda_maxima := 720.0

var direcao := 0.0
var segurando := false
var _borda := 0.0
var _botao := 0.0
var _pulando := false

func apertar_pulo() -> void:
	_botao = memoria_do_botao
	segurando = true

func soltar_pulo() -> void:
	segurando = false

func _physics_process(dt: float) -> void:
	var g_subida := 2.0 * altura_pulo / (tempo_ate_topo * tempo_ate_topo)
	var g_queda := 2.0 * altura_pulo / (tempo_de_queda * tempo_de_queda)
	var alvo := direcao * velocidade
	var taxa := velocidade / (tempo_ate_maxima if direcao != 0.0 else tempo_ate_parar)
	velocity.x = move_toward(velocity.x, alvo, taxa * dt)
	_borda = tolerancia_borda if is_on_floor() else _borda - dt
	_botao -= dt
	if is_on_floor():
		_pulando = false
	if _botao > 0.0 and _borda > 0.0:
		velocity.y = -g_subida * tempo_ate_topo
		_botao = 0.0
		_borda = 0.0
		_pulando = true
	if _pulando and not segurando and velocity.y < 0.0:
		# Corta a subida para a velocidade que ainda alcança a altura mínima.
		velocity.y = maxf(velocity.y, -sqrt(2.0 * g_subida * altura_minima))
	velocity.y = minf(velocity.y + (g_subida if velocity.y < 0.0 else g_queda) * dt, queda_maxima)
	move_and_slide()
