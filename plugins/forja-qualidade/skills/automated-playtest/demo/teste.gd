extends SceneTree
# mede: tempo
# O bot que procura vence onde quem só anda para a direita morre ou para na porta, e o plano se repete em uma partida nova.

const Procurar := preload("procurar.gd")
const Regras := preload("plataforma.gd")

var falhas := PackedStringArray()

func exigir(ok: bool, caso: String, detalhe: String) -> void:
	print("%s %s (%s)" % ["ok  " if ok else "FALHOU:", caso, detalhe])
	if not ok:
		falhas.append(caso)

## Fase sem pulo: ninguém pega a chave.
class SemPulo extends Regras:
	func acoes() -> Array[StringName]:
		return [&"nada", &"direita", &"esquerda"]

## Esquece o ciclo do raio na chave.
class SemCiclo extends Regras:
	func chave() -> Array:
		return super().slice(0, 5)

func partida(t: float, tipo: GDScript = Regras) -> RefCounted:
	var r: RefCounted = tipo.new()
	r.t = t
	return r

# trecho: conferir
## Procura o caminho e joga o plano em uma partida nova. nova: a função que cria a partida.
func vence(nova: Callable) -> bool:
	var plano := Procurar.procurar(nova.call())
	if plano.motivo != "achou":
		print("sem caminho: ", plano.motivo)
		return false
	var regras: RefCounted = nova.call()
	for acao in plano.acoes:
		regras.passo(acao)
	return regras.fim() == &"vitoria"
# fim: conferir

func _initialize() -> void:
	var venceu := 0
	var andando := 0
	var repetiu := 0
	var intacta := 0
	var simulados := []
	var inicio := Time.get_ticks_msec()
	for i in 6:
		var r := partida(i * 0.35)
		var antes: Array = r.chave()
		var plano := Procurar.procurar(r)
		simulados.append(plano.simulados)
		venceu += int(plano.motivo == "achou")
		intacta += int(r.chave() == antes)
		repetiu += int(vence(partida.bind(i * 0.35)))
	var ms := Time.get_ticks_msec() - inicio
	for i in 6:
		var r := partida(i * 0.35)
		for n in 1200:
			if r.fim() == &"":
				r.passo(&"pula-direita" if (r.x > 7.6 and r.x < 8.0) or (r.x > 16.6 and r.x < 17.0) else &"direita")
		andando += int(r.fim() == &"vitoria")
	exigir(venceu == 6, "o bot que procura vence todas", "%d de 6, com %s passos simulados em %d ms" % [venceu, simulados, ms])
	exigir(andando == 0, "quem só anda e pula não vence nenhuma", "%d de 6" % andando)
	exigir(repetiu == 6, "o plano se repete em uma partida nova", "%d de 6" % repetiu)
	exigir(intacta == 6, "a busca não mexe na partida de verdade", "%d de 6" % intacta)
	exigir(not vence(partida.bind(0.0, SemPulo)), "sem caminho, o teste reprova", "a fase sem pulo não passou")
	var sem_pulo := Procurar.procurar(partida(0.0, SemPulo))
	exigir(sem_pulo.motivo == "esgotou", "fase impossível: a busca diz que testou tudo", "%s, com %d passos simulados" % [sem_pulo.motivo, sem_pulo.simulados])
	var sem_ciclo := Procurar.procurar(partida(1.05, SemCiclo))
	exigir(sem_ciclo.motivo == "esgotou", "sem o ciclo na chave, o bot não sabe esperar", sem_ciclo.motivo)
	var curto := Procurar.procurar(partida(1.05), 8, 500)
	exigir(curto.motivo == "limite", "a busca para no limite e avisa", "%s, com %d passos simulados" % [curto.motivo, curto.simulados])
	print("FALHOU: " + ", ".join(falhas) if falhas else "OK")
	quit(1 if falhas else 0)
