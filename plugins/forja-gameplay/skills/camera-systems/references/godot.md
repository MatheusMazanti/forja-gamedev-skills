# Camera systems no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`, só a câmera 2D: zona morta, antecipação, virada, pulo, pouso mais alto, queda de 1.600 px e trampolim, a 30, 60 e 240 Hz. O 3D não foi executado.

## Plataforma 2D (testado em `demo/teste.gd`)

Leve [demo/camera_de_lado.gd](../demo/camera_de_lado.gd) para o projeto e ponha-o em uma `Camera2D` **ao lado** do personagem, e não como filha dele. Preencha `alvo`, `velocidade_maxima` e `pe`. As outras medidas são fração da tela: servem a qualquer *zoom*.

A `Camera2D` sozinha não faz isto. Com *Position Smoothing* ligado, na velocidade de fábrica (5), ela fica 40 px **atrás** de quem corre a 220 px/s: a tela mostra menos do lado para onde se corre. As margens de arrasto seguem o pulo assim que ele passa delas.

Na horizontal, com a tela de 480 px, a câmera mostra 13% dela a mais para a frente:

```gdscript demo/camera_de_lado.gd#horizontal
func _andar(tela: float, dt: float) -> void:
	var maximo := frente * tela
	var falta := alvo.global_position.x + clampf(alvo.velocity.x / velocidade_maxima, -1.0, 1.0) * maximo - _onde.x
	falta = signf(falta) * maxf(absf(falta) - morta * tela, 0.0) # só o que passou da zona morta
	var meta := _onde.x + falta + alvo.velocity.x * tempo # a mola fica velocidade × tempo para trás: isto devolve
	var m := mola(_onde.x, meta, _v.x, tempo, dt)
	_onde.x = m.x
	_v.x = m.y
```

Na vertical, espera o pouso, menos abaixo do último chão. Aí ela desce junto, e o pé continua perto dos 66% da altura da tela em vez de sair por baixo:

```gdscript demo/camera_de_lado.gd#vertical
func _subir_e_descer(tela: float, dt: float) -> void:
	var y := alvo.global_position.y + pe
	var folga := 0.4 * tela # precisa ser mais que a altura do pulo
	var caindo := not alvo.is_on_floor() and y > _chao # passou do último chão
	var voando := y < _chao - folga # trampolim, elevador: subiu mais que um pulo
	if voando:
		_chao = y + folga
	elif alvo.is_on_floor() or caindo:
		if y < _chao - 0.01 * tela: # a folga é porque o pé treme uma fração de pixel ao pousar
			_tempo_y = calma # pousou mais alto: a tela sobe devagar
		_chao = y
	var junto := 0.0
	if caindo or voando: # sem isto, ele sai da tela
		_tempo_y = rapida
		junto = alvo.velocity.y * rapida
	var m := mola(_onde.y, _chao + junto, _v.y, _tempo_y, dt)
	_onde.y = m.x
	_v.y = m.y
```

A mola das duas:

```gdscript demo/camera_de_lado.gd#mola
## Mola com amortecimento crítico, igual em qualquer taxa. Devolve a posição em x e a velocidade em y.
static func mola(atual: float, meta: float, v: float, segundos: float, dt: float) -> Vector2:
	var w := 2.0 / maxf(0.0001, segundos)
	var x := w * dt
	var cai := 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x)
	var falta := atual - meta
	var anda := (v + w * falta) * dt
	return Vector2(meta + (falta + anda) * cai, (v - w * anda) * cai)
```

- **Beira da fase:** *Limit Left*, *Right*, *Top* e *Bottom* da própria `Camera2D` valem por cima do código.
- **Teleporte:** ela corta sozinha acima de 2 telas de distância. Mais perto que isso, chame `cortar()`.
- **Tremor de tela a 144 Hz:** ligue *Physics Interpolation* em *Project Settings > Physics > Common* e deixe o código em `_physics_process`, como está. Movida em `_process`, a câmera anda em um ritmo, e o personagem, em outro.

## Conferir no projeto

Rode `print(($Camera2D.get_screen_center_position() - $Jogador.global_position) * $Camera2D.zoom)` a cada passo e corra para um lado: o `x` para em 13% da largura da janela, do lado para onde se corre. Caia de um lugar alto: o `y` quase não muda.

## 3D

Não executado aqui; confirme na sua versão. `SpringArm3D` cuida da colisão, com a câmera como filha. A pé, porte `acompanhar`, uma vez por eixo; atrás de um veículo, `perseguir`. As duas estão em [scripts/camera.mjs](../scripts/camera.mjs), em `y` para cima e metros.
