class_name Jornada
extends RefCounted
## A corrida inteira: as lutas em ordem, o baralho e o prêmio entre elas. Também é só dado: guardar() é o save.

var e: Dictionary
var peleja: Peleja

static func nova(semente: int) -> Jornada:
	var j := Jornada.new()
	j.e = {"sorte": semente & 0xFFFFFFFF, "fase": "luta", "luta": 0, "vida": Peleja.dados.zefa.vida, "baralho": Peleja.dados.baralho.duplicate(), "ofertas": [], "turnos": 0, "rimas": 0}
	j._lutar()
	return j

func guardar() -> Dictionary:
	return e.merged({"peleja": peleja.e})

## Devolve null se o save é de outra montagem do jogo: falta um campo, ou ele cita carta, bicho ou jogada que não existe mais.
static func abrir(salvo: Dictionary) -> Jornada:
	var modelo := nova(0).guardar()
	if not salvo.has_all(modelo.keys()) or not salvo.peleja is Dictionary or not salvo.peleja.has_all(modelo.peleja.keys()):
		return null
	var j := Jornada.new()
	j.e = Peleja.inteiros(salvo.duplicate(true))
	j.peleja = Peleja.aberta(j.e.peleja)
	j.e.erase("peleja")
	var bichos: Array = Peleja.dados.inimigos
	if j.e.luta >= bichos.size() or j.peleja.e.jogada >= bichos[j.e.luta].jogadas.size() or not Peleja.dados.cartas.has_all(j.e.baralho + j.e.ofertas + j.peleja.e.cartas):
		return null
	return j

func _lutar() -> void:
	e.fase = "luta"
	peleja = Peleja.nova(e.luta, e.baralho, e.vida, Peleja.sortear(e))

## Chame quando peleja.e.fim deixar de ser "". Cada oferta traz uma carta de cada rima: escolher a carta é escolher a rima do baralho.
func acabou_a_luta() -> void:
	e.vida = peleja.e.zefa.vida
	e.turnos += peleja.e.turno
	e.rimas += peleja.e.rimas
	if peleja.e.fim == "bicho":
		e.fase = "derrota"
	elif e.luta == Peleja.dados.inimigos.size() - 1:
		e.fase = "vitoria"
	else:
		e.fase = "premio"
		e.vida = mini(Peleja.dados.zefa.vida, e.vida + Peleja.dados.zefa.aplauso) # a plateia anima quem ganhou
		e.ofertas = Peleja.RIMAS.map(func(r): return Peleja.dados.premios[r][Peleja.sortear(e) % Peleja.dados.premios[r].size()])

func pegar(carta: String) -> void:
	_seguir(e.baralho + [carta])

func cafe() -> void:
	e.vida = mini(Peleja.dados.zefa.vida, e.vida + Peleja.dados.zefa.cafe)
	_seguir(e.baralho)

func esquecer(i: int) -> void:
	_seguir(e.baralho.slice(0, i) + e.baralho.slice(i + 1))

func _seguir(baralho: Array) -> void:
	e.baralho = baralho
	e.luta += 1
	_lutar()
