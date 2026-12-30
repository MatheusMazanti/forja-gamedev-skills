extends SceneTree
# mede: tempo, arquivo
# Partidas sorteadas com desfazer, a tela que acompanha só pelos fatos, save em arquivo e uma partida inteira com a máquina e os Tweens. Os números de ouro são os da versão web.

const Mesa := preload("res://demo/mesa.gd") # class_name só vale depois de importar o projeto
const Maquina := preload("res://demo/maquina.gd")
const FilaDaTela := preload("res://demo/fila_da_tela.gd")
const Partida := preload("res://demo/partida.gd")
const OURO := {"tatico": "1 1496560271", "hex": "1 1164710854", "cartas": "9 1849169277", "maquina": "738005003"}
var falhas: Array[String] = []
var ex: Dictionary
var _s := 1

func conferir(certo: bool, texto: String) -> void:
	if not certo and falhas.size() < 8 and not falhas.has(texto):
		falhas.append(texto)

func _initialize() -> void:
	ex = carregar("res://demo/exemplos.json")
	if typeof(ex.tatico.mapa.custo[0]) != TYPE_INT:
		print("FALHOU: os números do JSON continuaram com vírgula")
		quit(1)
		return
	grades()
	no_tilemap()
	sorteadas()
	duelos()
	ordem_e_sorte()
	maquina()
	arquivo()
	await na_cena()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: em 1.800 comandos sorteados, desfazer devolveu cada estado, e a partida é a mesma da versão web")
	quit(0 if falhas.is_empty() else 1)

# trecho: carregar
func carregar(caminho: String) -> Dictionary:
	return Mesa.inteiros(JSON.parse_string(FileAccess.get_file_as_string(caminho)))
# fim: carregar

func acaso() -> int: # o sorteio do teste, separado da sorte do jogo e igual nas três engines
	_s = (_s * 16807) % 2147483647
	return _s

func qualquer(m) -> Dictionary:
	var r := acaso()
	var todos: Array = m.comandos()
	var lista := todos.filter(func(c): return c.tipo != "mover") if r & 1 else todos
	return lista[(r >> 1) % lista.size()]

func casas(texto: String) -> Array:
	return Array(texto.replace(" ", "").split("")).map(func(x): return int(x))

func grades() -> void:
	_s = 5
	for forma in ["quadrada", "diagonal", "hex"]:
		var lisa := Mesa.Grade.new({"forma": forma, "largura": 9, "custo": range(72).map(func(_c): return 1)})
		for de in [0, 8, 40, 71]:
			var ate: Dictionary = lisa.alcance(de, 99).custo
			for c in 72:
				conferir(ate[c] == lisa.distancia(de, c) and lisa.ve(de, c), "%s: a distância de %d a %d não é a de andar" % [forma, de, c])
		for k in 8:
			var g := Mesa.Grade.new({"forma": forma, "largura": 8, "custo": range(56).map(func(_c): return [0, 0, 1, 1, 1, 1, 2, 3][acaso() % 8])})
			var de := acaso() % 56
			var pontos := 1 + acaso() % 9
			var r := g.alcance(de, pontos)
			var bruta := range(56).map(func(c): return 0 if c == de else 9999)
			for volta in 56:
				for c in 56:
					for v in g.vizinhos[c]:
						bruta[v] = mini(bruta[v], bruta[c] + g.custo[v])
			for c in 56:
				conferir(r.custo.get(c, 9999) == (bruta[c] if bruta[c] <= pontos else 9999), "%s: o alcance errou o custo de uma casa" % forma)
				var caminho := Mesa.Grade.caminho(r.veio, c)
				conferir(not r.custo.has(c) or caminho.reduce(func(s, x): return s + g.custo[x], 0) == r.custo[c], "%s: o caminho não gasta o que o alcance prometeu" % forma)
				for d in c:
					conferir(g.ve(c, d) == g.ve(d, c), "%s: um vê o outro, e o outro não vê ele" % forma)
	for caso in [["110 111", true], ["111 101", true], ["101 101", false]]:
		conferir(Mesa.Grade.new({"largura": 3, "custo": casas(caso[0])}).ve(0, 5) == caso[1], "na divisa de duas casas, com o mapa %s, a visão deveria ser %s" % caso)
	var muro := Mesa.Grade.new({"forma": "diagonal", "largura": 5, "custo": casas("11111 11011 10111 11111")})
	conferir(not muro.vizinhos[6].has(12) and not muro.ve(6, 8), "andou por cima da quina de uma parede, ou viu através dela")
	conferir(not Mesa.Grade.new({"largura": 5, "custo": casas("11111 11111")}).vizinhos[4].has(5), "saiu pela direita e entrou na linha de baixo")

## O mapa hexagonal do TileMapLayer com os ajustes padrão: vizinho na grade é vizinho no desenho.
func no_tilemap() -> void:
	var camada := TileMapLayer.new()
	camada.tile_set = TileSet.new()
	camada.tile_set.tile_shape = TileSet.TILE_SHAPE_HEXAGON
	camada.tile_set.tile_size = Vector2i(64, 74)
	root.add_child(camada)
	var p = Partida.new()
	p.camada = camada
	p.mesa = Mesa.nova(ex.hex, 1)
	var g: Mesa.Grade = p.mesa.grade
	for a in g.custo.size():
		for b in g.custo.size():
			if a != b and g.custo[a] > 0 and g.custo[b] > 0:
				conferir((p._lugar(a).distance_to(p._lugar(b)) < 66.0) == g.vizinhos[a].has(b), "no TileMapLayer, as casas %d e %d não são vizinhas como na grade" % [a, b])
	p.free()
	camada.free()

func sorteadas() -> void:
	var tortos := [{}, {"tipo": "mover"}, {"tipo": "agir", "quem": "a1", "acao": "voar", "alvo": "b1"}, {"tipo": "agir", "quem": "a1", "acao": "espada", "alvo": 7}, {"tipo": "agir", "quem": "h1", "carta": 99, "alvo": "m1"}, {"tipo": "mover", "quem": "a1", "para": -1}, {"tipo": "voar", "quem": "a1"}]
	for nome in ex:
		for semente in [1, 2]:
			_s = semente
			var m = Mesa.nova(ex[nome], semente)
			var tela := FilaDaTela.new(m.inicio, func(_f, _v) -> float: return 0.0)
			conferir(nome != "cartas" or tela.visto.h1.mao.is_empty(), "a primeira mão apareceu antes de ser comprada")
			tela.receber(m.fatos)
			var fotos := [str(m.e)]
			for i in 300:
				var antes := str(m.e)
				var torto: Dictionary = tortos[i % tortos.size()]
				if m.validar(torto) != "":
					conferir(not m.fazer(torto).ok and str(m.e) == antes, "aceitou o comando torto %s" % torto)
				var cmd := qualquer(m)
				m.prever(cmd)
				conferir(str(m.e) == antes, "%s: a prévia mudou a partida" % nome)
				tela.receber(m.fazer(cmd).fatos)
				tela.quadro(1.0)
				conferir(str(tela.visto) == str(m.e.unidades), "%s: a tela, só com os fatos, ficou diferente do estado depois de %s" % [nome, cmd.tipo])
				conferir(m.e.fim != "" or m.vivo(m.e.espera.quem if m.e.espera else m.e.vez[0]), "%s: a vez ficou com quem morreu" % nome)
				fotos.append(str(m.e))
				if m.e.fim != "" or i == 299:
					var feitos: Array = m.historico.map(func(h): return h.cmd)
					for k in range(feitos.size() - 1, -1, -1):
						m.desfazer()
						conferir(str(m.e) == fotos[k], "%s: desfazer o comando %s não devolveu o estado de antes" % [nome, feitos[k].tipo])
					for k in feitos.size():
						m.fazer(feitos[k])
						conferir(str(m.e) == fotos[k + 1], "%s: refazer o comando %s deu outro resultado" % [nome, feitos[k].tipo])
					m = Mesa.nova(ex[nome], semente + 1000 * (i + 1))
					tela.igualar(m.e.unidades)
					fotos = [str(m.e)]
		_s = 7
		var p = Mesa.nova(ex[nome], 7)
		var partidas := 1
		for i in 300:
			p.fazer(qualquer(p))
			if p.e.fim != "":
				p = Mesa.nova(ex[nome], 7 + 1000 * partidas)
				partidas += 1
		conferir("%d %d" % [partidas, p.resumo()] == OURO[nome], "%s: 300 comandos sorteados deram uma partida diferente da versão web: %d %d" % [nome, partidas, p.resumo()])

## Dois bonecos em campo aberto. ajuste mexe nos dados antes de começar.
func duelo(a: String, b: String, casa_a := 27, casa_b := 28, ajuste := func(_d): pass):
	var d: Dictionary = ex.tatico.duplicate(true)
	d.mapa.custo.fill(1)
	d.unidades = [{"id": "a", "tipo": a, "lado": "azul", "em": casa_a}, {"id": "b", "tipo": b, "lado": "rubro", "em": casa_b}]
	ajuste.call(d)
	return Mesa.nova(d, 3)

func duelos() -> void:
	var espada := {"tipo": "agir", "quem": "a", "acao": "espada", "alvo": "b"}
	var certeiro := func(d) -> void:
		d.acoes.espada.faz[0].merge({"chance": 100, "dano": [4, 4]}, true)
		d.tipos.cavaleiro.reacoes.revidar.faz[0].merge({"chance": 100, "dano": [2, 2]}, true)
	var m = duelo("cavaleiro", "cavaleiro", 27, 28, certeiro)
	m.fazer(espada)
	conferir(m.e.espera.get("quem") == "b" and m.fazer({"tipo": "passar", "quem": "a"}).motivo == "espera" and not m.pode_desfazer(), "a pergunta não parou a partida")
	var outra = m.copia()
	m.fazer({"tipo": "responder", "quem": "b", "reacao": "aparar"})
	conferir(m.e.unidades.b.vida == 11 and m.e.unidades.a.vida == 12, "aparar deveria deixar passar 1 de 4, e gastar a reação: vida %d e %d" % [m.e.unidades.b.vida, m.e.unidades.a.vida])
	outra.fazer({"tipo": "responder", "quem": "b", "reacao": ""})
	outra.fazer({"tipo": "responder", "quem": "a", "reacao": ""})
	conferir(outra.e.unidades.b.vida == 8 and outra.e.unidades.a.vida == 10, "recusar a pergunta deveria dar 4 de dano e levar 2 de volta: %d e %d" % [outra.e.unidades.b.vida, outra.e.unidades.a.vida])
	m = duelo("cavaleiro", "bruxa")
	m.fazer(espada)
	m.fazer({"tipo": "responder", "quem": "b", "reacao": "contramagia"})
	conferir(m.e.unidades.b.vida == 7 and m.e.pilha.is_empty(), "a contramagia não anulou o golpe que interrompeu")
	m = duelo("cavaleiro", "cavaleiro", 27, 28, func(d) -> void:
		d.iniciativa = "velocidade"
		d.unidades.append({"id": "c", "tipo": "bruxa", "lado": "azul", "em": 0})
		d.tipos.cavaleiro.reacoes = {"revidar": {"quando": "depois", "alcance": 1, "faz": [{"tipo": "golpe", "chance": 100, "dano": [50, 50]}]}})
	m.fazer({"tipo": "passar", "quem": "c"})
	m.fazer(espada)
	conferir(not m.vivo("a") and m.e.vez == ["b"] and m.e.fim == "", "morreu no contra-ataque, e a vez ficou com %s" % [m.e.vez])
	m = duelo("cavaleiro", "arqueiro", 24, 28, func(d) -> void:
		d.tipos.cavaleiro.erase("reacoes")
		d.tipos.arqueiro.reacoes.vigiar.faz[0].merge({"chance": 100, "dano": [50, 50]}, true))
	var andou: Array = m.fazer({"tipo": "mover", "quem": "a", "para": 27}).fatos.filter(func(f): return f.tipo == "andou")
	conferir(andou.size() == 1 and m.e.fim == "rubro", "andou %d casas depois de cair na primeira" % andou.size())
	m = duelo("arqueiro", "cavaleiro", 0, 63)
	conferir(m.ameaca(m.e.unidades.a).size() == 36, "a ameaça do arqueiro no canto deu %d casas, e não 36" % m.ameaca(m.e.unidades.a).size())
	for caso in [["o campo", 27, 28, 30, 12], ["a parede", 27, 28, 29, 10], ["fora do mapa", 30, 31, 31, 10]]:
		m = duelo("cavaleiro", "cavaleiro", caso[1], caso[2], func(d) -> void:
			d.acoes.espada.faz = [{"tipo": "empurrar", "n": 2}]
			d.mapa.custo[30] = 0 if caso[0] == "a parede" else 1)
		var previsto: Dictionary = m.prever(espada)
		m.fazer(espada)
		conferir(m.e.unidades.b.em == caso[3] and m.e.unidades.b.vida == caso[4] and previsto.has("b") == (caso[4] < 12), "empurrar para %s parou na casa %d com vida %d, e a prévia disse %s" % [caso[0], m.e.unidades.b.em, m.e.unidades.b.vida, previsto])
	m = duelo("cavaleiro", "cavaleiro", 27, 28, func(d) -> void: d.acoes.defender.faz.append({"tipo": "soma", "campo": "blokeio", "n": 1}))
	var antes := str(m.e)
	var r: Dictionary = m.fazer({"tipo": "agir", "quem": "a", "acao": "defender", "alvo": ""})
	conferir(not r.ok and "blokeio" in r.motivo and str(m.e) == antes, "um erro no meio do comando deixou meia jogada")
	var tiro := {"tipo": "agir", "quem": "a", "acao": "arco", "alvo": "b"}
	m = duelo("arqueiro", "cavaleiro", 27, 30, func(d) -> void:
		d.tipos.cavaleiro.vida = 3
		d.tipos.cavaleiro.erase("reacoes"))
	var p: Dictionary = m.prever(tiro).b
	var acertos := 0
	for s in 3000:
		var n = m.copia()
		n.e.sorte = s * 7919
		n.fazer(tiro)
		acertos += int(n.e.unidades.b.vida < 3)
	m.fazer(tiro)
	conferir(not m.pode_desfazer(), "viu o resultado do tiro e pôde desfazer")
	conferir(is_equal_approx(p.chance, 0.7) and is_equal_approx(p.cai, 1.4 / 3.0) and p.min == 2 and p.max == 3 and absf(acertos / 3000.0 - p.chance) < 0.03, "a prévia promete %s, e em 3 mil tiros acertou %.3f" % [p, acertos / 3000.0])

func ordem_e_sorte() -> void:
	var m = duelo("bruxa", "cavaleiro", 0, 63, func(d) -> void:
		d.iniciativa = "linha"
		d.acoes.defender.tempo = 100
		d.tipos.bruxa.acoes = ["defender"])
	var ordem: Array = m.ordem(100)
	var vezes := {"a": 0, "b": 0}
	for quem in ordem:
		conferir(m.e.vez == [quem], "a barra de ordem mostrou uma vez que não aconteceu")
		vezes[quem] += 1
		m.fazer({"tipo": "agir", "quem": quem, "acao": "defender", "alvo": ""})
		m.fazer({"tipo": "passar", "quem": quem})
	conferir(absf(vezes.a / float(vezes.b) - 1.5) < 0.05, "vel 12 deveria agir 1,5 vez o que age vel 8: %s" % vezes)
	conferir(Mesa.nova(ex.tatico, 1).ordem(7) == ["a1", "a2", "a3", "b1", "b2", "b3", "a1"], "a ordem por lado saiu errada")
	m = duelo("arqueiro", "cavaleiro", 0, 28)
	m.fazer({"tipo": "mover", "quem": "a", "para": 8})
	conferir(m.pode_desfazer(), "andar sem revelar nada deveria poder voltar")
	m.fazer({"tipo": "passar", "quem": "a"})
	conferir(not m.pode_desfazer(), "passou a vez e pôde voltar")

func maquina() -> void:
	var m = Mesa.nova(ex.hex, 3)
	for i in 60:
		if m.e.fim == "":
			m.fazer(Maquina.pensar(m))
	conferir(str(m.resumo()) == OURO.maquina, "a máquina jogou diferente da versão web: %d" % m.resumo())
	var venceu := 0
	for semente in 4:
		_s = semente + 1
		m = Mesa.nova(ex.hex, semente)
		for i in 400:
			if m.e.fim == "":
				m.fazer(Maquina.pensar(m) if m.lado_da_vez() == "azul" else qualquer(m))
		venceu += int(m.e.fim == "azul")
	conferir(venceu >= 3, "a máquina venceu só %d de 4 contra quem joga ao acaso" % venceu)
	m = Mesa.nova(ex.cartas, 5)
	var dela := str(Maquina.sem_segredo(m, "heroi").e)
	conferir(m.validar(Maquina.pensar(m)) == "", "a máquina escolheu comando inválido no jogo de cartas")
	m.e.unidades.h1.compra.reverse()
	m.e.sorte = 999
	conferir(str(Maquina.sem_segredo(m, "heroi").e) == dela, "a máquina conhece a ordem do baralho, ou a sorte que vem")

func arquivo() -> void:
	var caminho := "user://partida_%d.json" % OS.get_process_id()
	_s = 11
	var m = Mesa.nova(ex.tatico, 11)
	var registro := {"versao": 1, "semente": 11, "comandos": [], "contas": []}
	for i in 60:
		var cmd := qualquer(m)
		m.fazer(cmd)
		registro.comandos.append(cmd)
		registro.contas.append(m.resumo())
	registro["estado"] = m.e
	var f := FileAccess.open(caminho, FileAccess.WRITE)
	f.store_string(JSON.stringify(registro, "", false)) # sort_keys falso: a ordem dos campos faz parte do estado
	f.close()
	var lido: Dictionary = Mesa.inteiros(JSON.parse_string(FileAccess.get_file_as_string(caminho)))
	DirAccess.remove_absolute(caminho)
	var volta = Mesa.new(ex.tatico, lido.estado)
	conferir(str(volta.e) == str(m.e), "a partida lida do arquivo ficou diferente")
	conferir(Mesa.repetir(ex.tatico, lido) == -1, "a mesma semente com os mesmos comandos deu outra partida")
	var mudou: Dictionary = ex.tatico.duplicate(true)
	mudou.tipos.cavaleiro.vida = 13
	conferir(Mesa.repetir(mudou, lido) == 0, "as regras mudaram, e a repetição não percebeu")

func na_cena() -> void:
	Engine.time_scale = 20.0
	var p = Partida.new()
	var dados: Dictionary = ex.tatico.duplicate(true)
	dados.unidades = [{"id": "a2", "tipo": "arqueiro", "lado": "azul", "em": 1}, {"id": "b1", "tipo": "cavaleiro", "lado": "rubro", "em": 31}]
	for u in dados.unidades:
		var n := Node2D.new()
		n.name = u.id
		p.add_child(n)
	root.add_child(p)
	var recusas := []
	var fim := []
	p.recusou.connect(func(motivo): recusas.append(motivo))
	p.acabou.connect(func(lado): fim.append(lado))
	p.comecar(dados, 2)
	await process_frame
	await process_frame
	p.pedir({"tipo": "mover", "quem": "a2", "para": 62})
	p.pedir({"tipo": "mover", "quem": "a2", "para": 8})
	conferir(recusas == ["longe"] and p.get_node("a2").position == Vector2(64, 0) and p.mesa.e.unidades.a2.em == 8, "a tela pulou para o fim da jogada, ou não explicou a recusa: %s" % [recusas])
	p.pedir({"tipo": "passar", "quem": "a2"})
	conferir(p.mesa.e.vez.has("a2"), "aceitou comando no meio da animação")
	while p.fila.ocupada():
		await process_frame
	await process_frame
	conferir(p.get_node("a2").position.is_equal_approx(Vector2(0, 64)), "o boneco não chegou na casa: %s" % p.get_node("a2").position)
	p.desfazer()
	conferir(p.get_node("a2").position == Vector2(64, 0) and p.mesa.e.unidades.a2.em == 1, "desfazer não voltou o boneco")
	p.lados_da_maquina.assign(["azul", "rubro"])
	var limite := Time.get_ticks_msec() + 25000
	while fim.is_empty() and Time.get_ticks_msec() < limite:
		await process_frame
	conferir(fim.size() == 1 and p.mesa.e.fim == fim[0], "a máquina contra ela mesma não terminou a partida na cena")
	conferir(p.mesa.vivos().all(func(u): return p.get_node(u.id).visible) and not p.mesa.e.unidades.values().all(func(u): return p.get_node(u.id).visible), "quem caiu continua na tela")
	conferir(p._tocar({"tipo": "empurrado", "quem": p.mesa.vivos()[0].id, "casa": 9}, {}) > 0.0, "quem foi empurrado não anda na tela")
	p.queue_free()
	Engine.time_scale = 1.0
