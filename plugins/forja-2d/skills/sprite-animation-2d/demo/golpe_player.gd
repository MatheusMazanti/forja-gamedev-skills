## A mesma animação em um AnimationPlayer, que anda no passo da física.
extends RefCounted

# trecho: player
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
# fim: player
