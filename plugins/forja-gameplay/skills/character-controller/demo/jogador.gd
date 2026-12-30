class_name Jogador
extends CharacterBody2D
## Plataforma 2D com altura e tempo de pulo definidos em números de design, não em gravidade.

@export var velocidade := 220.0          ## px/s
@export var tempo_ate_maxima := 0.10     ## s, de parado à velocidade máxima
@export var tempo_ate_parar := 0.08      ## s, da máxima até parar
@export var tempo_para_virar := 0.08     ## s, da máxima de um lado à máxima do outro: menor que a arrancada
@export var altura_pulo := 72.0          ## px
@export var tempo_ate_topo := 0.36       ## s
@export var tempo_de_queda := 0.28       ## s: menor que a subida, para o pulo não flutuar
@export var altura_minima := 22.0        ## px, ao soltar o botão cedo
@export var tolerancia_borda := 0.10     ## s (coyote time)
@export var memoria_do_botao := 0.12     ## s (jump buffer)
@export var queda_maxima := 720.0
@export var desvio_de_quina := 4         ## px que a cabeça pode raspar em um bloco e ainda passar ao lado dele: um quarto do corpo

var direcao := 0.0
var segurando := false
var abaixado := false ## baixo + pulo desce da plataforma vazada
var _borda := 0.0
var _botao := 0.0
var _pulando := false
var _virando := false

func apertar_pulo() -> void:
	_botao = memoria_do_botao
	segurando = true

func soltar_pulo() -> void:
	segurando = false

func _physics_process(dt: float) -> void:
	_andar(dt)
	_pular_e_cair(dt)

# trecho: andar
func _andar(dt: float) -> void:
	var alvo := direcao * velocidade
	if direcao * velocity.x < 0.0:
		_virando = true # continua virando até a máxima do outro lado, senão a segunda metade usaria a taxa da arrancada
	elif direcao == 0.0 or is_equal_approx(velocity.x, alvo):
		_virando = false
	var taxa := velocidade / tempo_ate_maxima
	if direcao == 0.0:
		taxa = velocidade / tempo_ate_parar
	elif _virando:
		taxa = 2.0 * velocidade / tempo_para_virar
	velocity.x = move_toward(velocity.x, alvo, taxa * dt)
# fim: andar

# trecho: pular
func _pular_e_cair(dt: float) -> void:
	var g_subida := 2.0 * altura_pulo / (tempo_ate_topo * tempo_ate_topo)
	var g_queda := 2.0 * altura_pulo / (tempo_de_queda * tempo_de_queda)
	_borda = tolerancia_borda if is_on_floor() else _borda - dt
	_botao -= dt
	if is_on_floor():
		_pulando = false
	_descer_da_vazada()
	if _botao > 0.0 and _borda > 0.0:
		velocity.y = -g_subida * tempo_ate_topo
		_botao = 0.0 # sem isto, um aperto dá dois pulos embaixo de teto baixo
		_borda = 0.0 # sem isto, apertar de novo logo depois dá um pulo duplo
		_pulando = true
	if _pulando and not segurando and velocity.y < 0.0: # só no pulo: a subida de um trampolim não é cortada
		# Corta para a velocidade que ainda alcança a altura mínima.
		velocity.y = maxf(velocity.y, -sqrt(2.0 * g_subida * altura_minima))
	_desviar_da_quina(dt)
	# Metade da gravidade antes de mover e metade depois: a altura sai igual em qualquer taxa de física.
	var meio_passo := (g_subida if velocity.y < 0.0 else g_queda) * dt * 0.5
	velocity.y = minf(velocity.y + meio_passo, queda_maxima)
	move_and_slide()
	if not is_on_floor():
		velocity.y = minf(velocity.y + meio_passo, queda_maxima)
# fim: pular

# trecho: descer
const DENTRO := 2.0 # px: precisa passar da one_way_collision_margin da forma, que vem em 1

func _descer_da_vazada() -> void:
	if not (abaixado and _botao > 0.0 and is_on_floor()):
		return
	# Dois pixels para dentro de uma vazada, o caminho para baixo está livre. No chão cheio, ou com um pé nele, não.
	if test_move(global_transform.translated(Vector2(0, DENTRO)), Vector2.DOWN):
		return
	position.y += DENTRO
	velocity.y = 0.0
	_botao = 0.0 # o aperto foi gasto na descida: sem isto, ele também pularia
	_borda = 0.0
# fim: descer

# trecho: quina
## A cabeça vai raspar em um bloco? Se couber andando poucos pixels para um lado, anda, e o pulo continua.
func _desviar_da_quina(dt: float) -> void:
	if velocity.y >= 0.0:
		return
	var sobe := Vector2(0, velocity.y * dt)
	var anda := Vector2(velocity.x * dt, 0)
	if not test_move(global_transform.translated(anda), sobe): # só a subida conta: uma parede ao lado não é quina
		return
	for px in range(1, desvio_de_quina + 1): # o desvio mais curto primeiro
		for lado: int in [-1, 1]:
			var desvio := Vector2(px * lado, 0)
			if not test_move(global_transform, desvio) and not test_move(global_transform.translated(desvio), anda + sobe):
				position += desvio
				return
# fim: quina
