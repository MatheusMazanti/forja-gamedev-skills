# trecho: gravador
extends Node
## Ferramenta de desenvolvimento: F9 começa e F9 termina de gravar o que o jogador ouve, para medir com volume.py --jogo.

const ARQUIVO := "user://partida.wav"
var fita := AudioEffectRecord.new()

func _ready() -> void:
	AudioServer.add_bus_effect(0, fita) # no fim da fila do Master: depois do limitador

func _unhandled_key_input(evento: InputEvent) -> void:
	if evento.is_pressed() and not evento.is_echo() and (evento as InputEventKey).keycode == KEY_F9:
		alternar()

func alternar() -> void:
	if fita.is_recording_active():
		fita.set_recording_active(false)
		fita.get_recording().save_to_wav(ARQUIVO)
		print("gravado em ", ProjectSettings.globalize_path(ARQUIVO))
	else:
		fita.set_recording_active(true)
# fim: gravador
