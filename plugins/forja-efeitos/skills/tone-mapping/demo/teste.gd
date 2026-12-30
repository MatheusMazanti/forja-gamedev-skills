extends SceneTree

func _initialize() -> void:
	var env := Environment.new()

	env.tonemap_mode = Environment.TONE_MAPPER_AGX
	env.tonemap_exposure = 1.0
	env.tonemap_agx_white = 16.29   # brilho que vira branco
	env.tonemap_agx_contrast = 1.25

	var ok := env.tonemap_mode == Environment.TONE_MAPPER_AGX
	print("OK" if ok else "FALHOU")
	quit(0 if ok else 1)
