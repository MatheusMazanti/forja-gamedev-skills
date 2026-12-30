---
name: character-controller
description: Cria movimento de personagem com resposta boa, com pulo definido por altura e tempo, tolerância de borda, memória do botão e pulo variável, em um controlador 2D testado. Use quando o pulo flutua, o personagem escorrega, "cai antes de pular", gruda na parede, ou quando pedirem "movimento", "plataforma", "coyote time" ou "controle do personagem".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Character controller

O jogador não mede física, mede obediência. Bons controladores mentem a favor dele: aceitam o pulo atrasado na borda, lembram o botão apertado cedo e caem mais rápido do que sobem. Ninguém percebe a ajuda, só a falta dela.

## Quando usar

- Personagem andando e pulando, em 2D ou 3D.
- O movimento funciona e ninguém gosta dele.

**Não é esta skill:** veículo (`vehicle-handling`); animação do corpo (`character-animation`); poeira e tremor no pouso (`game-feel`).

## Peça assim

> Crie o controlador de **[plataforma 2D no Godot 4.8]** com estes números de design: pulo de **[72 px]** em **[0,36 s]**, queda em **[0,28 s]**, velocidade de **[220 px/s]** alcançada em 0,10 s, virada de um lado ao outro em 0,08 s, pulo mínimo de 22 px, tolerância de borda de 0,10 s e memória do botão de 0,12 s. Calcule a gravidade a partir disso, com a mesma altura de pulo a 30, 60 e 240 Hz de física. Escreva um teste sem janela que confira cada número jogando.

## Como fazer

1. **Projete em altura e tempo**, e calcule o resto: `g = 2h / t²` e `v = g · t`. Ajustar a gravidade no escuro leva dias.
2. **Use duas gravidades.** Queda de 10 a 30% mais curta que a subida tira a sensação de lua.
3. **Some metade da gravidade antes de mover e metade depois.** É o que faz a conta do passo 1 dar a altura pedida em qualquer taxa de física.
4. **Acelere em tempo curto:** 0,05 a 0,12 s para chegar ao máximo, e menos ainda para parar ou virar. Virar é ir da máxima de um lado à máxima do outro: o dobro da mudança de velocidade, então pede uma taxa só dele.
5. **Dê tolerância de borda** de 0,08 a 0,12 s.
6. **Guarde o botão** por 0,1 a 0,15 s.
7. **Corte a subida** ao soltar o botão, para o pulo ter tamanho.
8. **Limite a velocidade de queda.** O jogador precisa enxergar onde vai cair.
9. **Desenhe a fase com esses números.** Mude o pulo e todas as distâncias mudam.

## Código

### Godot 4, 2D (testado em `demo/teste.gd`)

O controlador completo está em [demo/jogador.gd](demo/jogador.gd). Correr e virar, com uma taxa para cada caso:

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

### 3D

Não executado aqui; confirme na sua versão. Use `CharacterBody3D` (Godot), `CharacterController` (Unity) ou `CharacterMovementComponent` (Unreal), com a mesma conta. No Godot e na Unity é o seu código que soma a gravidade: use as duas metades. Some: direção relativa à câmera, `floor_snap_length` para não quicar em rampa, degrau de até 30 cm e cápsula, nunca caixa.

## Valores de partida

Pontos de partida: ajuste jogando.

| | Preciso (ação) | Pesado (aventura) |
|---|---|---|
| Tempo até o topo | 0,30 a 0,38 s | 0,40 a 0,50 s |
| Queda ÷ subida | 0,7 a 0,8 | 0,8 a 0,9 |
| Até a velocidade máxima | 0,05 a 0,10 s | 0,15 a 0,25 s |
| Virar de um lado ao outro | 0,04 a 0,08 s | 0,12 a 0,20 s |
| Controle no ar | 80 a 100% | 40 a 60% |

## Verifique

- Meça o pulo no seu jogo: guarde `position.y` ao sair do chão e o menor valor até pousar. A diferença bate com a altura pedida, com 2% de margem, a 30, 60 e 240 Hz (`Engine.physics_ticks_per_second`).
- Dê a alguém que nunca jogou e observe quantas vezes ele reclama do botão.
- Ande rente a paredes, quinas e rampas por 2 minutos: não prende nem treme.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs character-controller`.

## Armadilhas

- **Contador que sobra depois de pular.** Tolerância de borda que não zera vira pulo duplo: 96 px no lugar de 72. Memória do botão que não zera dá dois pulos com um aperto embaixo de teto baixo.
- **Forma retangular presa em emenda de blocos.** Blocos alinhados não prendem no Godot 4.8. Basta um ficar 0,1 px mais alto que o vizinho, e o retângulo para ali. Uma cápsula de 16 px de largura passa por diferenças de até 2 px.
- **Pulo mais baixo do que o pedido.** Somar a gravidade inteira antes de mover rouba altura, e mais em taxa baixa: com 72 px pedidos, medimos 65,5 px a 30 Hz, 68,8 a 60 Hz e 71,2 a 240 Hz. Com as duas metades, 72 px nas três.
- **Virada com a taxa da arrancada** leva o dobro do tempo dela, e o personagem parece escorregar.
- **Pulo que depende do FPS da tela:** veja `fixed-timestep`.
- **`class_name` em projeto recém-criado** só vale depois de importar. Em teste, use `preload`.

## Skills vizinhas

`input-handling` entrega a intenção. `level-design` usa as distâncias. `camera-systems` acompanha. `game-feel` dá peso ao pouso.
