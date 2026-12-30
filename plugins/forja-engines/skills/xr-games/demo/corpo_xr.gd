# trecho: corpo
class_name CorpoXR
extends XROrigin3D
## Locomoção mexe no XROrigin3D. A XRCamera3D é da cabeça da pessoa: o código nunca encosta nela.

@export var cabeca: XRCamera3D
@export var graus_por_passo := 30.0
@export var altura_do_jogo := 1.65  ## m dos olhos para os quais o jogo foi desenhado; usada só no modo sentado

var _armado := true
var _subida := 0.0  # m que quem joga sentado está acima do chão do jogo


## Um passo por empurrão do analógico. Chame a cada quadro com o Vector2 de "primary".
func girar_em_passos(analogico: Vector2) -> void:
	if analogico.length() < 0.3:
		_armado = true
	if not _armado or absf(analogico.x) < 0.7 or absf(analogico.x) < absf(analogico.y):
		return
	_armado = false
	girar(-signf(analogico.x) * graus_por_passo)


## Gira em volta da CABEÇA. Girar o nó direto arrasta para o lado quem andou pela sala.
func girar(graus: float) -> void:
	var eixo := cabeca.global_position
	var giro := Basis(Vector3.UP, deg_to_rad(graus))
	global_transform = Transform3D(giro * global_basis, eixo + giro * (global_position - eixo))


## Põe a cabeça em cima do destino, que é um ponto do chão. Quem joga sentado continua na altura do jogo.
func teleportar(destino: Vector3) -> void:
	var desvio := cabeca.global_position - global_position
	global_position = destino + Vector3(-desvio.x, _subida, -desvio.z)


## Quem joga sentado vê da altura do jogo. Chame com a pessoa olhando para a frente, e de novo no pose_recentered.
func ajustar_altura(sentado: bool, chao: float) -> void:
	_subida = maxf(0.0, altura_do_jogo - cabeca.position.y) if sentado else 0.0
	global_position.y = chao + _subida
# fim: corpo
