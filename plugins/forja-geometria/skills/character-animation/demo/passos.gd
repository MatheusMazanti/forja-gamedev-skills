# trecho: passos
extends Node
# Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
signal tocou(pe: String)
const INTERVALO := 0.15 # segundos: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
var ultimo := {}
var agora := 0.0

func _physics_process(delta: float) -> void:
	agora += delta # tempo do jogo, e não do relógio: em câmera lenta, o intervalo acompanha

func passo(pe: String) -> void: # chamado pela trilha de método dos clipes
	if agora - ultimo.get(pe, -INF) < INTERVALO:
		return
	ultimo[pe] = agora
	tocou.emit(pe)
# fim: passos
