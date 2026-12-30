# trecho: morros
## Céu e três fileiras de morros por código. Cada fileira é desenhada uma vez, e quem anda é o nó.
extends Node2D

const RITMO := [0.05, 0.14, 0.3] ## quanto cada fileira anda com a câmera: longe é claro e lento, perto é escuro e rápido
const TOPO := [112.0, 74.0, 40.0] ## px: altura média
const ONDA := [26.0, 20.0, 13.0] ## px: quanto sobe e desce
const VOLTAS := [2, 3, 4] ## morros por largura. Número inteiro: é o que faz a emenda da repetição sumir

## chao: y do chão do jogo. largura: a do desenho, que se repete; use a da tela mais larga que o jogo aceita.
func montar(p: Dictionary, chao: float, largura := 1280.0) -> void:
	var atras := CanvasLayer.new()
	atras.layer = -10
	var ceu := TextureRect.new()
	ceu.texture = _degrade(p.ceu, 256.0) # esticado na tela inteira
	ceu.set_anchors_preset(Control.PRESET_FULL_RECT)
	ceu.mouse_filter = Control.MOUSE_FILTER_IGNORE # sem isto, o céu engole o clique
	atras.add_child(ceu)
	add_child(atras)
	for i in 3:
		var fileira := Parallax2D.new()
		fileira.scroll_scale = Vector2(RITMO[i], 1.0)
		fileira.repeat_size = Vector2(largura, 0.0)
		fileira.repeat_times = 3 # uma cópia de cada lado: a câmera pode afastar
		fileira.z_index = i - 10
		var morro := Polygon2D.new()
		var pontos := PackedVector2Array([Vector2(largura, chao + 400.0), Vector2(0, chao + 400.0)])
		for k in 161:
			var x := k / 160.0
			pontos.append(Vector2(x * largura, chao - TOPO[i] - sin(x * TAU * VOLTAS[i] + i * 2) * ONDA[i] - sin(x * TAU * VOLTAS[i] * 3 + i) * ONDA[i] * 0.3))
		morro.polygon = pontos
		morro.antialiased = true
		var alto: float = TOPO[i] + ONDA[i] * 1.3
		morro.texture = _degrade([p.morros[i], p.morros[i], p.nevoa if i < 2 else p.morros[i]], alto + 20.0) # a névoa no pé separa um plano do outro
		morro.texture_offset = Vector2(0.0, alto - chao)
		fileira.add_child(morro)
		add_child(fileira)

func _degrade(cores: Array, altura: float) -> GradientTexture2D:
	var g := GradientTexture2D.new()
	g.width = 4
	g.height = int(altura)
	g.fill_to = Vector2(0, 1) # o padrão vai da esquerda para a direita
	g.gradient = Gradient.new()
	g.gradient.offsets = PackedFloat32Array([0.0, 0.5, 1.0])
	g.gradient.colors = PackedColorArray(cores.map(func(c): return Color(c)))
	return g
# fim: morros
