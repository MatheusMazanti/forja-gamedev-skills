extends Node
# Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
signal tocou(pe: String)
const INTERVALO := 0.15 # segundos: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
var ultimo := {}

func passo(pe: String) -> void: # chamado pela trilha de método dos clipes
	var agora := Engine.get_physics_frames() / float(Engine.physics_ticks_per_second)
	if agora - ultimo.get(pe, -INF) < INTERVALO:
		return
	ultimo[pe] = agora
	tocou.emit(pe)
