extends SceneTree
# mede: tempo, arquivo
# Partidas sorteadas com desfazer, a tela que acompanha só pelos fatos, save em arquivo e uma partida inteira com a máquina e os Tweens. Os números de ouro são os da versão web.

const Mesa := preload("res://demo/mesa.gd") # class_name só vale depois de importar o projeto
const Maquina := preload("res://demo/maquina.gd")
const FilaDaTela := preload("res://demo/fila_da_tela.gd")
const Partida := preload("res://demo/partida.gd")
const Duelo := preload("res://demo/duelo.gd")
const NaTela := preload("res://demo/duelo_na_tela.gd")
const OURO := {"tatico": "1 472845831", "hex": "1 934543255", "cartas": "10 3644527312", "cheia": "11 3843402773", "maquina": "3782198524", "intencao": "8 2828911943", "duelo": "17 3522384698"}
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
	ex.cheia = ex.cartas.duplicate(true) # com a mão no limite
	ex.cheia.tipos.ladina.mao = 10
	ex.cheia.acoes.estudo.exila = false
	ex.cheia.acoes.estudo.faz[0].n = 4
	grades()
	no_tilemap()
	sorteadas()
	duelos()
	no_caminho()
	os_dados()
	cartas()
	intencao()
	ordem_e_sorte()
	maquina()
	arquivo()
	await sem_aviso()
	await duelo_de_cartas()
	await na_cena()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: em 2.400 comandos sorteados, desfazer devolveu cada estado, e a partida é a mesma da versão web")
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
				conferir(str(tela.visto) == str(m.e.unidades) and str(tela.cartas) == str(m.e.copias), "%s: a tela, só com os fatos, ficou diferente do estado depois de %s" % [nome, cmd.tipo])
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
					tela.igualar(m.e)
					fotos = [str(m.e)]
		_s = 7
		var p = Mesa.nova(ex[nome], 7)
		var partidas := 1
		var conta := 0
		for i in 300:
			var dito: Dictionary = p.anunciado()
			p.fazer(dito if dito else qualquer(p))
			conta = ((conta ^ p.resumo()) * 16777619) & 0xFFFFFFFF
			if p.e.fim != "":
				p = Mesa.nova(ex[nome], 7 + 1000 * partidas)
				partidas += 1
		conferir("%d %d" % [partidas, conta] == OURO[nome], "%s: 300 comandos sorteados deram uma partida diferente da versão web: %d %d" % [nome, partidas, conta])

## Dois bonecos em campo aberto. ajuste mexe nos dados antes de começar.
func duelo(a: String, b: String, casa_a := 27, casa_b := 28, ajuste := func(_d): pass):
	var d: Dictionary = ex.tatico.duplicate(true)
	d.mapa.custo.fill(1)
	d.mapa.cobertura.fill(0)
	d.acoes.espada.erase("encerra")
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

## Quem é parado no meio do caminho fica onde está. O cavaleiro vai de 24 a 27, e o arqueiro vigia em 28.
func no_caminho() -> void:
	for caso in [[{"tipo": "empurrar", "n": 1}, -1, [25, 24]], [{"tipo": "soma", "campo": "passos", "n": -99}, -1, [25]], [{"tipo": "parar"}, -1, [25]], [{"tipo": "parar"}, 25, [25, 26]]]:
		var m = duelo("cavaleiro", "arqueiro", 24, 28, func(d) -> void:
			d.tipos.cavaleiro.erase("reacoes")
			d.tipos.arqueiro.reacoes.vigiar.faz = [caso[0]]
			if caso[1] > 0:
				d.unidades.append({"id": "c", "tipo": "bruxa", "lado": "azul", "em": caso[1]}))
		var foi: Array = m.fazer({"tipo": "mover", "quem": "a", "para": 27}).fatos.filter(func(f): return f.has("casa")).map(func(f): return f.casa)
		conferir(foi == caso[2] and m.e.unidades.a.passos >= 0 and m.e.vez.has("a"), "interrompido por %s, com aliado em %d, o caminho deveria ser %s, e foi %s" % [caso[0].tipo, caso[1], caso[2], foi])
	var g := Mesa.Grade.new({"forma": "hex", "largura": 8, "custo": range(64).map(func(_c): return 1)})
	conferir(g.rumo(27, 20) == g.eixo(12) - g.eixo(20) and g.rumo(28, 27) == Vector2i(-1, 0), "empurrado de longe, saiu para o lado errado")

func os_dados() -> void:
	var espada := {"tipo": "agir", "quem": "a", "acao": "espada", "alvo": "b"}
	var m = duelo("cavaleiro", "arqueiro", 27, 28, func(d) -> void:
		d.acoes.espada.faz = [{"tipo": "golpe", "chance": 100, "dano": [5, 5], "mais": [{"tipo": "cura", "n": 3, "em": "eu"}]}, {"tipo": "soma", "campo": "bloqueio", "n": 5, "em": "eu"}])
	m.e.unidades.a.vida = 6
	m.fazer(espada)
	conferir(m.e.unidades.a.vida == 9 and m.e.unidades.a.bloqueio == 5 and m.e.unidades.b.vida == 3 and m.e.unidades.b.bloqueio == 0, "o efeito em 'eu' não caiu em quem usou")
	m = duelo("cavaleiro", "cavaleiro", 27, 28, func(d) -> void: d.acoes.espada.faz = [{"tipo": "soma", "campo": "bloqueio", "n": -5}, {"tipo": "soma", "campo": "veneno", "n": -3}])
	m.fazer(espada)
	conferir(m.e.unidades.b.bloqueio == 0 and m.e.unidades.b.veneno == 0, "soma negativa deixou o número abaixo de zero")
	m = duelo("cavaleiro", "bruxa", 27, 28, func(d) -> void: d.tipos.bruxa.reacoes.contramagia.faz.append({"tipo": "soma", "campo": "bloqueio", "n": 2}))
	m.fazer(espada)
	m.fazer({"tipo": "responder", "quem": "b", "reacao": "contramagia"})
	conferir(m.e.unidades.b.vida == 7 and m.e.unidades.b.bloqueio == 2, "anular tirou outro efeito, e não o golpe")
	m = duelo("cavaleiro", "arqueiro", 27, 28, func(d) -> void:
		d.acoes.espada = {"custo": 1, "alcance": 1, "encerra": true, "faz": [{"tipo": "golpe", "chance": 100, "dano": [1, 1]}, {"tipo": "dano", "n": 5}]}
		d.tipos.arqueiro.reacoes = {"espinho": {"quando": "antes", "alcance": 1, "faz": [{"tipo": "dano", "n": 50}]}}
		d.unidades.append({"id": "c", "tipo": "arqueiro", "lado": "azul", "em": 0}))
	m.fazer(espada)
	conferir(not m.vivo("a") and m.e.unidades.b.vida == 8 and m.e.vez == ["c"], "quem caiu na reação ainda acertou o resto da ação")
	m = duelo("cavaleiro", "arqueiro", 27, 28, func(d) -> void:
		d.acoes.espada.encerra = true
		d.unidades.append({"id": "c", "tipo": "arqueiro", "lado": "azul", "em": 0}))
	m.fazer(espada)
	conferir(m.e.vez == ["c"], "a ação que encerra a vez deixou andar depois")
	m = duelo("cavaleiro", "arqueiro", 24, 28, func(d) -> void:
		d.tipos.cavaleiro.erase("reacoes")
		d.tipos.arqueiro.reacoes.vigiar.faz[0].merge({"chance": 100, "dano": [1, 1]}, true))
	m.fazer({"tipo": "mover", "quem": "a", "para": 25})
	conferir(m.e.unidades.a.vida == 11 and not m.pode_desfazer(), "viu a reação do outro e pôde desfazer")
	m = duelo("cavaleiro", "cavaleiro", 27, 28, func(d) -> void:
		d.acoes.espada.faz[0].merge({"chance": 100, "dano": [4, 4]}, true)
		d.tipos.cavaleiro.reacoes.erase("revidar"))
	m.fazer(espada)
	m.fazer({"tipo": "responder", "quem": "b", "reacao": ""})
	conferir(m.lado_da_vez() == "azul" and not m.pode_desfazer(), "desfez a decisão do outro lado")
	# A prévia: com quem pode responder, com casa que protege, e com resultados demais.
	m = duelo("cavaleiro", "cavaleiro")
	var p: Dictionary = m.prever(espada)
	conferir(p.has("b") and p.has("a") and is_equal_approx(p.b.chance, 0.9) and p.b.min == 3 and p.b.max == 5 and p.b.pergunta == ["aparar"] and not p.b.aproximado and p.a.max == 3, "a prévia contra quem pode aparar deu %s" % p)
	m.fazer(espada)
	conferir(m.e.espera.get("quem") == "b", "a prévia deixou a pergunta desligada")
	var tiro := {"tipo": "agir", "quem": "a", "acao": "arco", "alvo": "b"}
	m = duelo("arqueiro", "cavaleiro", 27, 30, func(d) -> void:
		d.tipos.cavaleiro.erase("reacoes")
		d.mapa.cobertura[30] = 20
		d.estados.fraco = {"sofre": 150})
	m.e.unidades.b.fraco = 1
	p = m.prever(tiro).b
	conferir(is_equal_approx(p.chance, 0.5) and p.min == 3 and p.max == 6, "70%% contra 20 de cobertura, com 2 a 4 vezes 1,5, deveria dar 50%% e 3 a 6: %s" % p)
	m = duelo("arqueiro", "cavaleiro", 27, 30, func(d) -> void:
		d.tipos.cavaleiro.erase("reacoes")
		d.tipos.cavaleiro.vida = 40
		d.acoes.arco.faz = range(5).map(func(_k): return {"tipo": "golpe", "chance": 80, "dano": [1, 3]}))
	p = m.prever(tiro).b
	conferir(p.chance > 0.99 and p.aproximado and p.max > 10, "cinco golpes de 80%% acertam ao menos um em 99,97%%, e a prévia deu %s" % p)

func na_mao(m, nome: String) -> int:
	var achou: Array = m.e.unidades.h1.mao.filter(func(c): return m.e.copias[c].acao == nome)
	return achou[0] if achou else -1

func cartas() -> void:
	var m = Mesa.nova(ex.cartas, 1)
	var semente := 2
	while na_mao(m, "afiar") < 0 or na_mao(m, "golpe") < 0:
		m = Mesa.nova(ex.cartas, semente)
		semente += 1
	var afiar := na_mao(m, "afiar")
	var outra := na_mao(m, "golpe")
	var cmd := {"tipo": "agir", "quem": "h1", "carta": afiar, "alvo": "", "outra": outra}
	var tela := FilaDaTela.new(m.e, func(_f, _v) -> float: return 0.0)
	var antes := str(m.e)
	conferir(m.fazer(cmd.merged({"outra": afiar}, true)).motivo == "alvo" and m.fazer(cmd.merged({"outra": 99}, true)).motivo == "alvo", "a carta que muda outra aceitou a si mesma, ou uma fora da mão")
	tela.receber(m.fazer(cmd).fatos)
	tela.pular()
	conferir(m.e.copias.filter(func(c): return c.acao == "golpe" and c.custo == 0).size() == 1 and m.pode_desfazer(), "baratear não mudou só a cópia escolhida")
	conferir(tela.cartas[outra].custo == 0 and tela.visto.h1.exilio == [afiar], "a tela não soube do custo novo da carta")
	m.desfazer()
	conferir(str(m.e) == antes, "baratear não se desfaz")
	var d: Dictionary = ex.cartas.duplicate(true)
	d.tipos.ladina.baralho = ["golpe", "golpe", "escudo", "estudo"]
	d.acoes.estudo = {"custo": 0, "alvo": "eu", "faz": [{"tipo": "comprar", "n": 1}]}
	m = Mesa.nova(d, 1)
	m.fazer({"tipo": "agir", "quem": "h1", "carta": na_mao(m, "estudo"), "alvo": ""})
	conferir(na_mao(m, "estudo") < 0 and m.e.unidades.h1.descarte.size() == 1, "a carta que compra comprou ela mesma")
	m = Mesa.nova(ex.cheia, 1)
	var u: Dictionary = m.e.unidades.h1
	var estudo: int = range(13).filter(func(c): return m.e.copias[c].acao == "estudo")[0]
	var outras := range(13).filter(func(c): return c != estudo)
	u.mao = outras.slice(0, 8) + [estudo]
	u.compra = outras.slice(8, 10)
	u.descarte = outras.slice(10)
	var sorte: int = m.e.sorte
	m.fazer({"tipo": "agir", "quem": "h1", "carta": estudo, "alvo": ""})
	conferir(u.mao.size() == 10 and u.compra.is_empty() and u.descarte.size() == 3 and m.e.sorte == sorte, "com a mão cheia, comprar reembaralhou o descarte")

## Quem anunciou faz o que anunciou, com o número que a tela mostrou. O jogo muda, e o número muda junto; o alvo cai, e a mesma jogada vai para outro.
func intencao() -> void:
	var feitas := 0
	for semente in 6:
		_s = semente + 1
		var m = Mesa.nova(ex.intencao, semente)
		for i in 120:
			var cmd: Dictionary = m.anunciado()
			if m.e.fim != "" or not cmd:
				if m.e.fim == "":
					m.fazer(qualquer(m))
				continue
			var antes := str(m.e)
			var dito: Dictionary = m.anuncio(cmd.quem)
			conferir(str(m.e) == antes and Maquina.pensar(m) == cmd, "anuncio() mexeu na partida, ou a máquina não fez o que o inimigo anunciou")
			var vidas := [m.e.unidades.h1.vida, m.e.unidades.h2.vida]
			m.fazer(cmd)
			feitas += int(cmd.tipo == "agir")
			for k in 2 if dito else 0:
				var id: String = ["h1", "h2"][k]
				var perdeu: int = vidas[k] - m.e.unidades[id].vida
				var x: Dictionary = dito.previsto.get(id, {"min": 0, "max": 0, "chance": 0.0})
				conferir(perdeu >= x.min and perdeu <= x.max or perdeu == 0 and x.chance < 1.0, "a intenção prometeu %s em %s, e ele perdeu %d" % [x, id, perdeu])
	conferir(feitas > 40, "só %d intenções conferidas" % feitas)
	var d: Dictionary = ex.intencao.duplicate(true)
	d.tipos.lobo.plano = ["mordida"]
	d.acoes.mordida.faz = [3, 3].map(func(n): return {"tipo": "golpe", "chance": 100, "dano": [n, n]})
	d.unidades = d.unidades.filter(func(b): return b.id in ["h1", "h2", "m1"])
	var m = Mesa.nova(d, 1)
	var u: Dictionary = m.e.unidades
	var alvo: String = u.m1.contra
	var outro := "h2" if alvo == "h1" else "h1"
	var ve := func() -> Array:
		var a: Dictionary = m.anuncio("m1")
		return [a.alvo, a.bruto.get(a.alvo, {}).get("max", 0), a.previsto.get(a.alvo, {}).get("max", 0)]
	conferir(ve.call() == [alvo, 6, 6], "duas mordidas de 3 deveriam mostrar 6: %s" % [ve.call()])
	u.m1.fraco = 1
	u[alvo].bloqueio = 3
	conferir(ve.call() == [alvo, 4, 1], "com fraco e 3 de bloqueio, o ícone deveria dizer 4, e a perda, 1: %s" % [ve.call()])
	u.m1.fraco = 0
	u[alvo].merge({"bloqueio": 0, "vida": 2}, true)
	conferir(ve.call() == [alvo, 6, 2], "o golpe que mata deveria mostrar o número inteiro: %s" % [ve.call()])
	m.limpar()
	m.empilhar([{"tipo": "dano", "em": alvo, "n": 99}])
	m.resolver()
	conferir(ve.call() == [outro, 6, 6] and u.m1.intencao == "mordida", "o alvo caiu, e a jogada não foi para o outro: %s" % [ve.call()])
	var volta = Mesa.new(d, Mesa.inteiros(JSON.parse_string(JSON.stringify(m.e, "", false))))
	conferir(volta.anuncio("m1") == m.anuncio("m1"), "a intenção não sobreviveu ao save")
	m.mudar(u.m1, "intencao", "")
	m.fazer({"tipo": "passar", "quem": outro})
	conferir(m.e.vez == ["m1"] and m.anunciado().tipo == "passar" and m.anuncio("m1") == {}, "atordoado, deveria perder a vez")
	m.fazer(m.anunciado())
	conferir(u.m1.intencao == "mordida", "depois de perder a vez, não planejou de novo")
	d.tipos.lobo.merge({"plano": [["benzer"]], "acoes": ["benzer"]}, true)
	d.unidades.append({"id": "m2", "tipo": "ogro", "lado": "monstro"})
	m = Mesa.nova(d, 1)
	m.e.unidades.m2.vida -= 5
	conferir(m.mirar(m.e.unidades.m1) == "m2", "a cura não vai para o aliado mais ferido")
	d = ex.intencao.duplicate(true)
	d.tipos.ladina.reacoes = {"aparar": {"quando": "antes", "pergunta": true, "alvo": "eu", "faz": [{"tipo": "soma", "campo": "bloqueio", "n": 9}]}}
	d.tipos.ogro.plano = ["varrer"]
	d.unidades = d.unidades.filter(func(b): return b.id in ["h1", "m1", "m2"])
	m = Mesa.nova(d, 1)
	m.fazer({"tipo": "passar", "quem": "h1"})
	m.fazer({"tipo": "agir", "quem": "m1", "acao": "mordida", "alvo": "h1"})
	conferir(m.e.espera.get("quem") == "h1" and m.anuncio("m2").get("bruto", {}).get("h1", {}).get("max", 0) == 4, "com uma pergunta aberta, a intenção do outro inimigo sumiu da tela")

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

## Os arquivos copiados abrem sem aviso no editor, com a configuração de fábrica.
func sem_aviso() -> void:
	var ligados: Array = ProjectSettings.get_property_list().map(func(p): return p.name).filter(func(n): return n.begins_with("debug/gdscript/warnings/") and str(ProjectSettings.get_setting(n)) == "1")
	for n in ligados:
		ProjectSettings.set_setting(n, 2) # aviso vira erro
	await process_frame # o compilador só lê as opções novas no quadro seguinte
	var copia := func(texto: String) -> Error:
		var c := GDScript.new()
		c.source_code = texto
		return c.reload()
	Engine.print_error_messages = false
	conferir(copia.call("func f(a: int) -> int:\n\treturn a / 2\n") != OK, "o teste de avisos não vê aviso nenhum")
	for nome in ["mesa", "maquina", "fila_da_tela", "partida", "duelo", "duelo_na_tela"]:
		conferir(copia.call(FileAccess.get_file_as_string("res://demo/%s.gd" % nome)) == OK, "%s.gd dá aviso no editor" % nome)
	Engine.print_error_messages = true
	for n in ligados:
		ProjectSettings.set_setting(n, 1)
	await process_frame

## A versão pequena, contra a da web e pelas mesmas contas à mão.
func duelo_de_cartas() -> void:
	var dados: Dictionary = Duelo.inteiros(JSON.parse_string(FileAccess.get_file_as_string("res://demo/duelo.json")))
	_s = 7
	var lutas := 1
	var conta := 2166136261
	var d = Duelo.novo(dados, dados.corrida[0].contra, 7)
	for i in 400:
		var pode: Array = d.e.mao.filter(func(k): return d.pode(k) == "") + [-1]
		var n: int = pode[acaso() % pode.size()]
		var dito: Dictionary = d.anuncio()
		var antes: int = d.e.heroi.vida
		if n < 0:
			d.passar()
			conferir(antes - d.e.heroi.vida == dito.perde and (d.e.fim != "" or d.batidas == dito.golpes), "o inimigo não fez o que anunciou")
		else:
			var previsto: Dictionary = d.prever(n)
			var dele: int = d.e.monstro.vida
			d.jogar(n)
			conferir(dele - d.e.monstro.vida == previsto.tira and d.anuncio().get("perde", 0) == previsto.perde, "a carta não fez o que a prévia prometeu")
		var agora: Dictionary = d.anuncio()
		for letra in JSON.stringify([d.e, agora if agora else null], "", false).to_utf8_buffer():
			conta = ((conta ^ letra) * 16777619) & 0xFFFFFFFF
		if i % 9 == 0: # grava e abre no meio
			d = Duelo.new(dados, Duelo.inteiros(JSON.parse_string(JSON.stringify(d.e, "", false))))
		if d.e.fim != "":
			d = Duelo.novo(dados, dados.corrida[lutas % 5].contra, 7 + 1000 * lutas)
			lutas += 1
	conferir("%d %d" % [lutas, conta] == OURO.duelo, "a mesma luta de cartas saiu diferente da versão web: %d %d" % [lutas, conta])
	var curtos: Dictionary = dados.duplicate(true)
	curtos.heroi.baralho = ["investida", "investida", "investida", "investida", "investida"]
	curtos.inimigos.lobo.plano = ["rasgo"]
	d = Duelo.novo(curtos, "lobo", 1)
	d.fatos.clear()
	d.jogar(d.e.mao[0])
	d.passar()
	var tipos: String = " ".join(d.fatos.map(func(f): return f.tipo))
	conferir(tipos == "jogou dano somou guardou largou agiu dano somou planejou turno" + " comprou".repeat(5), "faltou um fato, ou ele saiu fora de ordem: " + tipos)
	d.e.monstro.vida = 1
	d.jogar(d.e.mao[0])
	var acabada := str(d.e)
	d.passar()
	conferir(d.e.fim == "heroi" and str(d.e) == acabada, "com a luta acabada, passar a vez ainda mexeu nela")
	await na_mesa_de_cartas(dados)

func na_mesa_de_cartas(dados: Dictionary) -> void:
	dados = dados.duplicate(true)
	dados.heroi.baralho = ["frasco", "escudo", "golpe", "escudo", "escudo"]
	dados.inimigos.lobo.plano = ["bote"]
	var tela := NaTela.new()
	tela.intencao = Label.new()
	tela.mao = HBoxContainer.new()
	tela.passar = Button.new()
	for x in [tela.intencao, tela.mao, tela.passar]:
		tela.add_child(x)
	root.add_child(tela)
	var fim := []
	tela.acabou.connect(func(quem): fim.append(quem))
	var espera := func() -> void:
		while tela.duelo and tela.ocupada():
			await process_frame
		await process_frame
	var clicar := func(nome: String) -> void:
		for b: Button in tela.mao.get_children():
			if b.text.begins_with(nome):
				b.pressed.emit()
				return
		conferir(false, "não há botão para %s na mão" % nome)
	tela.comecar(Duelo.novo(dados, "lobo", 1))
	await espera.call()
	conferir(tela.intencao.text == "4 x3" and tela.mao.get_child_count() == 5, "a tela não mostrou a intenção ou a mão: '%s'" % tela.intencao.text)
	clicar.call("frasco")
	clicar.call("golpe") # a carta ainda está na tela, e a jogada do frasco não acabou de aparecer
	conferir(tela.duelo.e.monstro.vida == 38, "a tela aceitou clique no meio da animação")
	await espera.call()
	conferir(tela.intencao.text == "3 x3", "fraco não mudou o número do ícone na tela: '%s'" % tela.intencao.text)
	clicar.call("escudo")
	await espera.call()
	conferir(tela.intencao.text == "3 x3 (perde 4)", "o bloqueio não mudou o que a tela diz que sai: '%s'" % tela.intencao.text)
	tela.passar.pressed.emit()
	await process_frame
	await process_frame
	conferir(tela.duelo.e.heroi.vida == 46 and tela.visto.heroi.vida == 50 and tela.intencao.text == "" and tela.passar.disabled, "a tela pulou para o fim da jogada")
	await espera.call()
	conferir(tela.visto == tela.duelo.e and tela.visto.heroi.vida == 46 and tela.visto.heroi.energia == 3, "a tela não chegou ao fim da jogada")
	for caso in [["uivo", {}, "se prepara"], ["mordida", {"vida": 9}, "9 (mata)"], ["uivo", {"veneno": 1}, "se prepara (perde 3)"]]:
		dados.inimigos.lobo.plano = [caso[0]]
		var d = Duelo.novo(dados, "lobo", 1)
		d.e.heroi.merge(caso[1], true)
		conferir(NaTela.dizer(d.anuncio()) == caso[2], "a intenção deveria dizer '%s', e diz '%s'" % [caso[2], NaTela.dizer(d.anuncio())])
	tela.duelo.e.heroi.vida = 1
	tela._process(10.0) # a pessoa pensou dez segundos: esse tempo não pode acelerar a jogada
	tela.passar.pressed.emit()
	await process_frame
	await process_frame
	conferir(tela.duelo and tela.ocupada() and fim.is_empty(), "depois de dez segundos parada, a tela pulou a jogada inteira")
	tela.process_mode = Node.PROCESS_MODE_ALWAYS # como a pilha de telas da game-ui a deixa
	paused = true
	for i in 30:
		tela._process(1.0)
	conferir(tela.ocupada() and fim.is_empty(), "com a pausa aberta, a luta acabou por baixo dela")
	paused = false
	await espera.call()
	conferir(fim == ["monstro"], "a tela não avisou o fim da luta: %s" % [fim])
	tela.queue_free()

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
	await pular_e_sem_mapa(dados)
	Engine.time_scale = 1.0

func pular_e_sem_mapa(dados: Dictionary) -> void:
	var cena := func(ids: Array) -> Partida:
		var p = Partida.new()
		p.lados_da_maquina.clear()
		for id in ids:
			var n := Node2D.new()
			n.name = id
			n.position = Vector2(7, 7)
			p.add_child(n)
		root.add_child(p)
		return p
	var p: Partida = cena.call(["a2", "b1"])
	p.comecar(dados, 2)
	Engine.time_scale = 0.1 # senão a animação acabaria em um quadro, e não haveria o que pular: em máquina que trava, a engine entrega até 0,15 s de uma vez
	for k in 3:
		await process_frame
	p.pedir({"tipo": "mover", "quem": "a2", "para": 8})
	await process_frame
	p.pular()
	conferir(p.get_node("a2").position == Vector2(0, 64) and not p.fila.ocupada(), "pular não levou o boneco ao fim")
	p.desfazer()
	for k in 30:
		await process_frame
	conferir(p.get_node("a2").position == Vector2(64, 0), "depois de pular e desfazer, a animação velha levou o boneco para %s" % p.get_node("a2").position)
	p.velocidade = 4.0
	p.pedir({"tipo": "mover", "quem": "a2", "para": 8})
	while p.fila.ocupada():
		await process_frame
	await process_frame
	conferir(p.get_node("a2").position.distance_to(Vector2(0, 64)) < 6.0, "acelerada, a fila acabou com o boneco ainda em %s" % p.get_node("a2").position)
	p.queue_free()
	p = cena.call(["h1", "m1", "m2"])
	p.comecar(ex.cartas, 1)
	conferir(p.get_node("h1").position == Vector2(7, 7) and p.get_node("m2").visible, "em jogo sem mapa, a cena mexeu no lugar de alguém")
	while p.fila.ocupada():
		await process_frame
	conferir(p.fila.visto.h1.mao.size() == 5, "em jogo sem mapa, a primeira mão não chegou à tela")
	p.pedir({"tipo": "agir", "quem": "h1", "carta": na_mao(p.mesa, "golpe"), "alvo": "m1"})
	p.pular()
	p.desfazer()
	conferir(p.fila.visto.m1.vida == 14 and p.get_node("m1").modulate == Color.WHITE, "em jogo sem mapa, desfazer não voltou a tela")
	p.queue_free()
