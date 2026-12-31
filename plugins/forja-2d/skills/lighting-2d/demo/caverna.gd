# trecho: caverna
extends Node2D
# Clima de caverna: cena escura e fria, tocha quente que tremula, parede que faz sombra e relevo no sprite.

func escurecer(cor := Color(0.22, 0.26, 0.42)) -> void: # azul frio, nunca preto; um por cena
	var noite := CanvasModulate.new()
	noite.color = cor
	add_child(noite)

## Alcance em pixels: é onde a luz chega a zero.
func criar_tocha(alcance: float) -> PointLight2D:
	var brilho := GradientTexture2D.new()
	brilho.width = 256
	brilho.height = 256
	brilho.fill = GradientTexture2D.FILL_RADIAL
	brilho.fill_from = Vector2(0.5, 0.5) # o padrão é (0, 0): a luz sairia do canto da textura
	brilho.fill_to = Vector2(1.0, 0.5) # o raio vai do centro até a borda
	brilho.gradient = Gradient.new()
	brilho.gradient.set_color(0, Color.WHITE)
	brilho.gradient.set_color(1, Color.TRANSPARENT)
	var tocha := PointLight2D.new()
	tocha.texture = brilho
	tocha.texture_scale = alcance / 128.0 # metade da textura é o raio
	tocha.color = Color(1.0, 0.75, 0.45)
	tocha.energy = 1.4
	tocha.height = 24.0 # com 0, o padrão, sprite com normal map fica no escuro
	tocha.shadow_enabled = true
	tocha.shadow_filter = Light2D.SHADOW_FILTER_PCF5
	tocha.shadow_filter_smooth = 4.0 # com 0, o padrão, a borda da sombra continua dura
	tocha.add_to_group(&"tocha")
	add_child(tocha)
	return tocha

## Faz sombra, inclusive sobre o próprio desenho. Em mapa de blocos, use a camada de oclusão do TileSet.
func criar_parede(area: Rect2) -> void:
	var parede := LightOccluder2D.new()
	parede.occluder = OccluderPolygon2D.new()
	parede.occluder.polygon = PackedVector2Array([area.position, Vector2(area.end.x, area.position.y), area.end, Vector2(area.position.x, area.end.y)])
	add_child(parede)

## Junta cor e relevo em uma textura só, para usar em qualquer Sprite2D.
func com_relevo(cor: Texture2D, normal: Texture2D) -> CanvasTexture:
	var arte := CanvasTexture.new()
	arte.diffuse_texture = cor
	arte.normal_texture = normal
	return arte

func _process(_delta: float) -> void: # tremor contínuo: soma de senos, sem sorteio por quadro
	for tocha: PointLight2D in get_tree().get_nodes_in_group(&"tocha"):
		var t := Time.get_ticks_msec() * 0.001 + tocha.get_index() * 0.37 # cada uma fora de compasso com a vizinha
		tocha.energy = 1.4 + 0.1 * sin(t * 7.0) + 0.05 * sin(t * 19.0)
# fim: caverna
