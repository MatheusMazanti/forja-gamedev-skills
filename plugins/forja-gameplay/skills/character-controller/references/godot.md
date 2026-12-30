# Character controller no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: altura, subida, queda e toque curto a 30, 60 e 240 Hz de física, arrancada, virada, parada, borda, memória do botão, teto baixo, trampolim e blocos soltos.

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
	if _botao > 0.0 and _borda > 0.0:
		velocity.y = -g_subida * tempo_ate_topo
		_botao = 0.0 # sem isto, um aperto dá dois pulos embaixo de teto baixo
		_borda = 0.0 # sem isto, apertar de novo logo depois dá um pulo duplo
		_pulando = true
	if _pulando and not segurando and velocity.y < 0.0: # só no pulo: a subida de um trampolim não é cortada
		# Corta para a velocidade que ainda alcança a altura mínima.
		velocity.y = maxf(velocity.y, -sqrt(2.0 * g_subida * altura_minima))
	# Metade da gravidade antes de mover e metade depois: a altura sai igual em qualquer taxa de física.
	var meio_passo := (g_subida if velocity.y < 0.0 else g_queda) * dt * 0.5
	velocity.y = minf(velocity.y + meio_passo, queda_maxima)
	move_and_slide()
	if not is_on_floor():
		velocity.y = minf(velocity.y + meio_passo, queda_maxima)
```

O teste joga sozinho: mede altura, subida, queda e toque curto a 30, 60 e 240 Hz, cronometra arrancada, virada e parada, pula depois de sair da borda, aperta antes de pousar e solta cedo. Depois aperta duas vezes seguidas, pula embaixo de teto baixo, cai de 4.000 px, sobe em um trampolim e anda sobre blocos soltos.

## 3D

Não executado aqui; confirme na sua versão. Use `CharacterBody3D` com a mesma conta, em metros. O que muda:

- **Eixo:** para cima é positivo, então os sinais de `velocity.y` se invertem.
- **Direção relativa à câmera:** gire a entrada pelo ângulo da câmera no eixo Y e use `move_toward` em `Vector2(velocity.x, velocity.z)`, para a diagonal não ser mais rápida.
- **Rampa e degrau:** `floor_snap_length` de 0,2 a 0,3 evita que o personagem quique descendo. Degrau de até 30 cm precisa de uma sonda à frente, porque o Godot não sobe degrau sozinho.
- **Forma:** cápsula, nunca caixa.

## Só no Godot

- **`is_on_floor()` vale para o último `move_and_slide()`.** Leia antes de mover, como no código, e não no meio.
- **Forma retangular presa em emenda de blocos.** Blocos alinhados não prendem no Godot 4.8. Basta um ficar 0,1 px mais alto que o vizinho, e o retângulo para ali. Uma cápsula de 16 px de largura passa por diferenças de até 2 px.
- **`class_name` em projeto recém-criado** só vale depois de importar. Em teste, use `preload`.
