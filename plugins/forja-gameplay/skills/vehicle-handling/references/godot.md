# Vehicle handling no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: os números do carro contra os de `scripts/carro.mjs`, raspada, batida de frente, ré, carro contra carro e as ações do `Input`.

`VehicleBody3D` serve para protótipo. Para arcade, use estes dois arquivos sobre um `CharacterBody3D`:

| Arquivo | O que é |
|---|---|
| [demo/ajuste_de_carro.gd](../demo/ajuste_de_carro.gd) | os parâmetros e a conta, com os mesmos nomes e números do `SKILL.md`. É um `Resource`: cada carro é um `.tres`, e um piso é uma cópia com outra `aderencia` |
| [demo/carro.gd](../demo/carro.gd) | o corpo no mundo: anda, bate e lê o jogador |

**Na cena:** `CharacterBody3D` com `carro.gd`, a frente em -Z, e uma `CapsuleShape3D` deitada (girada 90° em X), de 0,95 m de raio e 4,1 m de comprimento. Crie as ações `gas`, `freio`, `esquerda`, `direita` e `mao` no *Input Map*, com *Deadzone* de 0,2.

## A conta (testado em `demo/teste.gd`)

```gdscript demo/ajuste_de_carro.gd#passo
## Fração da força lateral: cresce com o ângulo de escorregamento, chega ao pico e cai pouco.
func _curva_pneu(alfa: float, rig: float) -> float:
	return sin(1.45 * atan(alfa * rig))

## O pneu tem um limite só: o que ele gasta em fx, acelerando ou freando, falta para segurar de lado.
func _lateral(alfa: float, rig: float, fx: float, limite: float) -> float:
	return -_curva_pneu(alfa, rig) * sqrt(limite * limite - fx * fx)

## gas: -1 a 1 (negativo é ré). pedal: 0 a 1. Muda só a velocidade e o giro: a posição é de quem chama.
func passo(c: Estado, gas: float, pedal: float, direcao: float, mao: bool, dt: float) -> void:
	var v := absf(c.frente)
	var sentido := signf(c.frente) if c.frente != 0.0 else (-1.0 if gas < 0.0 else 1.0)
	var a := centro_frente
	var b := entre_eixos - a
	var desvio := deg_to_rad(deriva(c))
	c.esterco = move_toward(c.esterco, direcao * esterco_em(v) + ajuda * desvio, 3.2 * dt) # as rodas já viram para onde a traseira desliza
	var peso := massa * 9.81 / entre_eixos
	var lim_f := aderencia * peso * b
	var lim_t := aderencia * peso * a
	var uso := sqrt(1.0 - sobra * sobra)
	var motor := gas * minf(minf(tracao_max, potencia / maxf(v, 1.0)), minf(uso * lim_t / tracao_tras, uso * lim_f / (1.0 - tracao_tras)))
	if gas < 0.0:
		motor *= clampf(re + c.frente, 0.0, 1.0)
	var xf := clampf(motor * (1.0 - tracao_tras) - sentido * pedal * freio * freio_frente, -uso * lim_f, uso * lim_f)
	var xt := clampf(motor * tracao_tras - sentido * (pedal * freio * (1.0 - freio_frente) + (2500.0 if mao else 0.0)), -uso * lim_t, uso * lim_t)
	# Quanto cada roda anda de lado em relação a ela mesma. No mínimo 4 m/s na divisão: roda parada não empurra, e o carro lento não treme.
	var cosseno := cos(c.esterco)
	var seno := sin(c.esterco)
	var vf := c.lado + a * c.giro
	var af := atan2(vf * cosseno - c.frente * seno, maxf(absf(c.frente * cosseno + vf * seno), 4.0))
	var at := atan2(c.lado - b * c.giro, maxf(v, 4.0))
	var lf := _lateral(af, rigidez, xf, lim_f) * firmeza_frente
	var lt := _lateral(at, rigidez_tras, xt, lim_t) * (freio_mao if mao else 1.0)
	var zf := xf * seno + lf * cosseno
	var ax := (xf * cosseno - lf * seno + xt - sentido * (arrasto * v * v + rolamento)) / massa + c.lado * c.giro
	var az := (zf + lt) / massa - c.frente * c.giro
	var alinhar := alinha * aderencia * massa * 9.81 * (sin(desvio) + 0.6 * az / maxf(v, 5.0)) # leva o bico para onde o carro anda
	if Vector2(c.frente, c.lado).length() + absf(c.giro) < -ax * sentido * dt: # o freio para o carro, não o empurra para trás
		c.frente = 0.0
		c.lado = 0.0
		c.giro = 0.0
		return
	c.frente += ax * dt
	c.lado += az * dt
	c.giro += (a * zf - b * lt + alinhar) / inercia * dt
	if c.frente > 0.0:
		_arquear(c, desvio, dt)

## Derrapar fecha a curva: gira a velocidade para onde o bico aponta, sem tirar rapidez.
func _arquear(c: Estado, desvio: float, dt: float) -> void:
	var anda := Vector2(c.frente, c.lado)
	var g := arco * aderencia * maxf(0.0, absf(sin(desvio)) - 0.1) # o que ele soma ao pneu; abaixo de uns 6°, nada
	anda = Vector2.from_angle(move_toward(anda.angle(), 0.0, g * 9.81 * dt / maxf(anda.length(), 5.0))) * anda.length()
	c.frente = anda.x
	c.lado = anda.y
```

```gdscript demo/ajuste_de_carro.gd#comandar
## Do que a pessoa aperta para o que passo() recebe: devolve [gás, freio]. O freio vira ré, e o gás total não solta a traseira sem querer.
func comandar(c: Estado, gas: float, pedal: float, direcao: float, mao: bool) -> Array[float]:
	if gas > 0.0 or c.frente > 1.0:
		c.marcha = 1
	elif pedal > 0.0 and Vector2(c.frente, c.lado).length() < 1.0:
		c.marcha = -1 # só engata parado: rodando de costas, o freio ainda freia
	if c.marcha < 0:
		gas = -pedal
		pedal = 0.0
	if not mao and absf(deriva(c)) < 12.0: # já derrapando, o gás volta inteiro
		gas *= 1.0 - corte * absf(direcao) * minf(1.0, absf(c.frente) / 18.0)
	return [gas, pedal]
```

## O corpo e a batida (testado em `demo/teste.gd`)

```gdscript demo/carro.gd#carro
func _physics_process(dt: float) -> void:
	estado.frente = velocity.dot(-global_basis.z) # a batida mexe em velocity, nos eixos do mundo: o modelo lê daqui
	estado.lado = velocity.dot(global_basis.x)
	var pedais := ajuste.comandar(estado, gas, pedal, direcao, mao)
	ajuste.passo(estado, pedais[0], pedais[1], direcao, mao, dt)
	rotate_y(-estado.giro * dt)
	var queda := velocity.y + get_gravity().y * dt
	var antes := -global_basis.z * estado.frente + global_basis.x * estado.lado
	velocity = antes + Vector3.UP * queda
	move_and_slide()
	velocity = antes + Vector3.UP * velocity.y # move_and_slide() já tirou o que ia contra o muro: a conta da batida precisa da velocidade inteira
	for i in get_slide_collision_count():
		_tocar(get_slide_collision(i))

## Uma colisão só pode trazer pontos do chão e do muro juntos: vale o meio dos que são de lado. Com um do chão na conta, o carro giraria para dentro do muro.
func _tocar(toque: KinematicCollision3D) -> void:
	var onde := Vector3.ZERO
	var n := Vector3.ZERO
	var pontos := 0
	var outro: Carro = null
	for k in toque.get_collision_count():
		if absf(toque.get_normal(k).y) < 0.5:
			onde += toque.get_position(k)
			n += toque.get_normal(k)
			pontos += 1
			outro = toque.get_collider(k) as Carro
	if pontos > 0:
		_trombar(outro, onde / pontos, Vector3(n.x, 0.0, n.z).normalized())

## O toque fora do centro gira o carro, e é isso que o põe de volta paralelo ao muro. outro: null se for muro.
func _trombar(outro: Carro, onde: Vector3, n: Vector3) -> void:
	var contra := -_separam(outro, onde, n)
	if contra <= 0.0:
		return
	var j := (1.0 + volta) * contra / _cedem(outro, onde, n)
	_empurrar(outro, onde, n, j)
	var t := n.cross(Vector3.UP) # ao longo do muro
	_empurrar(outro, onde, t, clampf(-_separam(outro, onde, t) / _cedem(outro, onde, t), -raspa * j, raspa * j))
	bateu.emit(contra, onde)

func _separam(outro: Carro, onde: Vector3, u: Vector3) -> float: # com que velocidade os dois se afastam no ponto do toque
	return (velocity.dot(u) + estado.giro * _braco(onde, u)) - (outro.velocity.dot(u) + outro.estado.giro * outro._braco(onde, u) if outro else 0.0)

func _cedem(outro: Carro, onde: Vector3, u: Vector3) -> float:
	return 1.0 / ajuste.massa + _braco(onde, u) ** 2 / ajuste.inercia + (outro._cedem(null, onde, u) if outro else 0.0)

func _empurrar(outro: Carro, onde: Vector3, u: Vector3, j: float) -> void:
	velocity += u * j / ajuste.massa
	estado.giro += j * _braco(onde, u) / ajuste.inercia
	if outro:
		outro._empurrar(null, onde, u, -j)

func _braco(onde: Vector3, u: Vector3) -> float: # positivo gira para a direita
	var r := onde - global_position
	return r.x * u.z - r.z * u.x
```

## O jogador (testado em `demo/teste.gd`)

Chame `ler_jogador(delta)` no `_physics_process` do nó pai do carro, que roda antes do filho. O rival escreve `gas`, `pedal`, `direcao` e `mao` no lugar dela.

```gdscript demo/carro.gd#ler
## O jogador. Chame antes do passo de física do carro, com as ações do seu projeto. Tecla enche o volante aos poucos; analógico vai direto.
func ler_jogador(dt: float) -> void:
	gas = Input.get_action_strength("gas")
	pedal = Input.get_action_strength("freio")
	mao = Input.is_action_pressed("mao")
	var eixo := Input.get_axis("esquerda", "direita")
	if eixo != 0.0 and absf(eixo) < 1.0:
		direcao = signf(eixo) * absf(eixo) ** 1.4 # fino perto do centro
	else:
		direcao = move_toward(direcao, eixo, (4.2 if eixo * direcao > 0.0 or direcao == 0.0 else 8.0) * dt)
```

## Armadilhas

- **Chão e muro na mesma colisão.** Com o carro no chão, um `KinematicCollision3D` traz pontos dos dois, e `get_normal()` e `get_position()` sem número dão só o primeiro. Medido: com o ponto do chão na média, raspar a 20° girou o carro para dentro do muro até ele andar de costas. Percorra `get_collision_count()` e separe pela normal.
- **`move_and_slide()` apaga a pancada.** Depois dela, `velocity` já não tem o que ia contra o muro. Guarde a velocidade de antes e faça a conta com ela.
- **`BoxShape3D` só serve para raspada leve.** Até 45° contra o muro ela funcionou; a 55°, a quina fez o carro rodar, e a cápsula se endireitou.
- **Rampa e salto:** o modelo é de um plano, e no ar ele continua acelerando e virando. Medido em uma cena com rampa de 8°, fora do teste: um salto de 40 m foi de 38 a 42 m/s. Se a pista tem salto, chame `comandar` e `passo` só com `is_on_floor()`.
- **Aderência do piso:** um `RayCast3D` para baixo diz onde o carro está. Troque o `ajuste` pela cópia daquele piso; não mude `aderencia` do `.tres`, que é compartilhado por todos os carros.
- **Para o desenho não tremer** em tela rápida, ligue *Physics > Common > Physics Interpolation* no projeto.
- **A pista** de `scripts/pista.mjs` vira `Path3D`, com `Curve3D.sample_baked` no lugar de `ponto` e `get_closest_offset` no de `projetar` (não executado aqui; confirme na sua versão). `get_closest_offset` procura na pista inteira: em cruzamento, ele pula de trecho.
