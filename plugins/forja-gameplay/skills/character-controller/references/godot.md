# Character controller no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: altura, subida, queda e toque curto a 30, 60 e 240 Hz de física, arrancada, virada, parada, borda, memória do botão, teto baixo, trampolim, blocos soltos, plataforma vazada e quina.

## 2D (testado em `demo/teste.gd`)

O controlador completo está em [demo/jogador.gd](../demo/jogador.gd). Correr e virar, com uma taxa para cada caso:

```gdscript demo/jogador.gd#andar
func _andar(dt: float) -> void:
	var alvo := direcao * velocidade
	if direcao * velocity.x < 0.0:
		_virando = true # continua virando até a máxima do outro lado, senão a segunda metade usaria a taxa da arrancada
	elif direcao == 0.0 or is_equal_approx(velocity.x, alvo):
		_virando = false
	var taxa := velocidade / tempo_ate_maxima
	if direcao == 0.0:
		taxa = velocidade / tempo_ate_parar
	elif _virando:
		taxa = 2.0 * velocidade / tempo_para_virar
	velocity.x = move_toward(velocity.x, alvo, taxa * dt)
```

Pular e cair:

```gdscript demo/jogador.gd#pular
func _pular_e_cair(dt: float) -> void:
	var g_subida := 2.0 * altura_pulo / (tempo_ate_topo * tempo_ate_topo)
	var g_queda := 2.0 * altura_pulo / (tempo_de_queda * tempo_de_queda)
	_borda = tolerancia_borda if is_on_floor() else _borda - dt
	_botao -= dt
	if is_on_floor():
		_pulando = false
	_descer_da_vazada()
	if _botao > 0.0 and _borda > 0.0:
		velocity.y = -g_subida * tempo_ate_topo
		_botao = 0.0 # sem isto, um aperto dá dois pulos embaixo de teto baixo
		_borda = 0.0 # sem isto, apertar de novo logo depois dá um pulo duplo
		_pulando = true
	if _pulando and not segurando and velocity.y < 0.0: # só no pulo: a subida de um trampolim não é cortada
		# Corta para a velocidade que ainda alcança a altura mínima.
		velocity.y = maxf(velocity.y, -sqrt(2.0 * g_subida * altura_minima))
	_desviar_da_quina(dt)
	# Metade da gravidade antes de mover e metade depois: a altura sai igual em qualquer taxa de física.
	var meio_passo := (g_subida if velocity.y < 0.0 else g_queda) * dt * 0.5
	velocity.y = minf(velocity.y + meio_passo, queda_maxima)
	move_and_slide()
	if not is_on_floor():
		velocity.y = minf(velocity.y + meio_passo, queda_maxima)
```

Descer da plataforma vazada. Para criá-la, ligue *One Way Collision* no `CollisionShape2D`, ou no polígono do tile dentro do TileSet: a engine já deixa subir por baixo e segura quem vem de cima. O que falta é a descida. Ponha `abaixado` em `true` enquanto o jogador segura para baixo, e o pulo vira descida:

```gdscript demo/jogador.gd#descer
const DENTRO := 2.0 # px: precisa passar da one_way_collision_margin da forma, que vem em 1

func _descer_da_vazada() -> void:
	if not (abaixado and _botao > 0.0 and is_on_floor()):
		return
	# Dois pixels para dentro de uma vazada, o caminho para baixo está livre. No chão cheio, ou com um pé nele, não.
	if test_move(global_transform.translated(Vector2(0, DENTRO)), Vector2.DOWN):
		return
	position.y += DENTRO
	velocity.y = 0.0
	_botao = 0.0 # o aperto foi gasto na descida: sem isto, ele também pularia
	_borda = 0.0
```

Funciona igual com `StaticBody2D` e com `TileMapLayer`, sem mexer em camada de colisão nem em temporizador. Com um pé no chão cheio, ele pula.

Desviar da quina, logo antes de mover:

```gdscript demo/jogador.gd#quina
## A cabeça vai raspar em um bloco? Se couber andando poucos pixels para um lado, anda, e o pulo continua.
func _desviar_da_quina(dt: float) -> void:
	if velocity.y >= 0.0:
		return
	var sobe := Vector2(0, velocity.y * dt)
	var anda := Vector2(velocity.x * dt, 0)
	if not test_move(global_transform.translated(anda), sobe): # só a subida conta: uma parede ao lado não é quina
		return
	for px in range(1, desvio_de_quina + 1): # o desvio mais curto primeiro
		for lado: int in [-1, 1]:
			var desvio := Vector2(px * lado, 0)
			if not test_move(global_transform, desvio) and not test_move(global_transform.translated(desvio), anda + sobe):
				position += desvio
				return
```

O teste joga sozinho: mede altura, subida, queda e toque curto a 30, 60 e 240 Hz, cronometra arrancada, virada e parada, pula depois de sair da borda, aperta antes de pousar e solta cedo. Depois aperta duas vezes seguidas, pula embaixo de teto baixo, cai de 4.000 px, sobe em um trampolim, anda sobre blocos soltos, atravessa e desce de plataformas vazadas e raspa a cabeça em quinas. Com 3 px de cabeça sob o bloco, o pulo sobe os 72 px; sem o desvio, para em 20.

## 3D

Não executado aqui; confirme na sua versão. Use `CharacterBody3D` com a mesma conta, em metros. O que muda:

- **Eixo:** para cima é positivo, então os sinais de `velocity.y` se invertem.
- **Direção relativa à câmera:** gire a entrada pelo ângulo da câmera no eixo Y e use `move_toward` em `Vector2(velocity.x, velocity.z)`, para a diagonal não ser mais rápida.
- **Rampa e degrau:** `floor_snap_length` de 0,2 a 0,3 evita que o personagem quique descendo. Degrau de até 30 cm precisa de uma sonda à frente, porque o Godot não sobe degrau sozinho.
- **Forma:** cápsula, nunca caixa.

## Só no Godot

- **`is_on_floor()` vale para o último `move_and_slide()`.** Leia antes de mover, como no código, e não no meio.
- **Forma retangular presa em emenda de blocos.** Blocos alinhados não prendem no Godot 4.8. Basta um ficar 0,1 px mais alto que o vizinho, e o retângulo para ali. Uma cápsula de 16 px de largura passa por diferenças de até 2 px.
- **Descida que não desce:** se você aumentou a *One Way Collision Margin* da forma, `DENTRO` precisa ser maior que ela.
- **`class_name` em projeto recém-criado** só vale depois de importar. Em teste, use `preload`.
