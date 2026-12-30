# Game feel no Godot 2D

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: tremor medido na tela, pausa medida no relógio, achatamento e a volta de tudo ao lugar.

Um nó por cena, com a câmera ligada em `camera`. Tudo em pixels do jogo. O tremor sai da altura que a câmera mostra, então vale para qualquer resolução e qualquer zoom.

```gdscript demo/impacto.gd#impacto
## Tremor, pausa no golpe e achatamento em 2D, em pixels. Um nó por cena: no acerto, chame impacto(nivel, desenho_do_alvo).
extends Node

@export var camera: Camera2D
var forca := 1.0 ## opção do menu: 0 desliga o tremor, 1 é o normal
var ritmo := 1.0 ## câmera lenta do jogo. Mude aqui, e nunca em Engine.time_scale: com dois donos, o jogo congela
var _escala := 1.0 ## a escala com que este quadro começou
var _trauma := 0.0
var _resta := 0.0
var _t := 0.0
var _molas := {} ## desenho: [altura, velocidade, a escala que ele tinha parado]

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS # o golpe que mata pausa a árvore no mesmo quadro: sem isto, a tela de fim anda a 5% da velocidade
	camera.ignore_rotation = false # o padrão é true, e o giro do tremor não aparece, sem aviso

## nivel: 0 leve, 1 médio, 2 forte. desenho: o Sprite2D do alvo, com a origem no pé. O corpo, não: a colisão escalaria junto.
func impacto(nivel: int, desenho: Node2D) -> void:
	_trauma = minf(1.0, _trauma + [0.1, 0.3, 0.7][nivel])
	_resta = maxf(_resta, [0.0, 0.06, 0.12][nivel]) # o maior prazo, e não a soma
	if not _molas.has(desenho):
		_molas[desenho] = [1.0, 0.0, desenho.scale.abs()]
	_molas[desenho][1] += [-2.0, -5.0, -9.0][nivel]

func _process(delta: float) -> void:
	var real := minf(delta / _escala, 0.1) # o delta chega já multiplicado pela escala do tempo
	_escala = ritmo * (0.05 if _resta > 0.0 else 1.0)
	Engine.time_scale = _escala
	_resta -= real
	_t += real
	_trauma = maxf(0.0, _trauma - 1.6 * real)
	var s := _trauma * _trauma * forca
	var maximo := 0.035 * camera.get_viewport_rect().size.y / camera.zoom.y # 3,5% da altura que se vê
	camera.offset = Vector2(_onda(1.0), _onda(1.31)) * maximo * s # offset, e não position: ela é de quem segue o jogador
	camera.rotation = _onda(0.77) * 0.04 * s
	for desenho in _molas.keys():
		if not is_instance_valid(desenho): # o alvo morreu no golpe
			_molas.erase(desenho)
			continue
		var m: Array = _molas[desenho]
		var n := maxi(1, ceili(real * 240.0))
		for i in n:
			m[1] += (-320.0 * (m[0] - 1.0) - 16.0 * m[1]) * real / n
			m[0] += m[1] * real / n
		var altura := clampf(m[0], 0.5, 1.6)
		if absf(m[0] - 1.0) < 0.001 and absf(m[1]) < 0.01:
			altura = 1.0
			_molas.erase(desenho) # parou: a escala volta a ser do jogo
		desenho.scale = m[2] * Vector2(signf(desenho.scale.x) / sqrt(altura), altura) # o sinal guarda para que lado ele olha

func _onda(k: float) -> float: # contínua: sorteio a cada quadro parece defeito
	return (sin(_t * 37.0 * k) + sin(_t * 61.0 * k + k)) / 2.0

func _exit_tree() -> void:
	Engine.time_scale = 1.0 # a cena seguinte não pode nascer em câmera lenta
```

Copie [impacto.gd](../demo/impacto.gd). No acerto, no mesmo quadro: `impacto.impacto(1, $Desenho)`, com o nível de 0 a 2. `$Desenho` é o nó visual do alvo, com a origem no pé. Ele achata a partir da escala que o desenho tem na hora do golpe, e a devolve no fim. Enquanto dura, escreve em `scale`; se outra parte do código também escreve ali, como a `postura()` de `sprite-animation-2d`, ponha o sprite dentro de um `Node2D` e passe esse nó.

Em uma tela de 540 px de altura, o golpe médio moveu a imagem 1,0 px e o forte, 6,4 px. Com zoom 2, os mesmos 6,4 px na tela.

## Só no Godot

- **`ignore_rotation` nasce ligado** na `Camera2D`: o giro do tremor não aparece, e não há aviso.
- **Mexa em `offset`, e não em `position`.** A posição é de quem segue o jogador; somado nela, o tremor vira movimento da câmera. O `offset` chega inteiro à tela no mesmo quadro, também com *Position Smoothing* ligado (medido).
- **`delta` já vem multiplicado por `Engine.time_scale`.** Contando a pausa com ele, 0,12 s viram 2,4 s. O código divide pela escala com que o quadro começou, e não pela atual: quem lê a que acabou de mudar erra por 20 vezes.
- **`Engine.time_scale` segura também a física, os `Timer` e os `Tween`,** e o som continua no ritmo normal, que é o que se quer no golpe (não medido aqui).
- **Árvore pausada no meio do golpe,** como na morte do herói, prenderia `Engine.time_scale` em 0,05, e a tela de fim andaria 20 vezes mais devagar. Por isso o nó é `PROCESS_MODE_ALWAYS`.
- **Cena trocada no meio da pausa** deixa o jogo inteiro a 5% da velocidade. Devolva 1 no `_exit_tree`.
- **Pixel art:** arredonde o `offset` e deixe a rotação em 0, ou os pixels deixam de casar com a grade.

Em 3D, a conta é a mesma: aplique em `h_offset`, `v_offset` e na rotação do `Camera3D`, com a altura visível na distância do alvo, `2 × distância × tan(fov ÷ 2)`, no lugar da altura da tela (não executado aqui).
