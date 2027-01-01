extends SceneTree
# mede: arquivo, tempo
# Grava as definições em .tres, joga as regras uma a uma, sorteia 9.000 operações com censo antes e depois, passa por um save em arquivo e pede itens a um servidor de verdade, por ENet.

const Item := preload("res://demo/item.gd") # class_name só vale depois de importar o projeto
const Bolsa := preload("res://demo/bolsa.gd")
const Saque := preload("res://demo/saque.gd")
const Servidor := preload("res://demo/servidor.gd")
var falhas: Array[String] = []
var itens: Dictionary
var pasta := "user://itens_%d" % OS.get_process_id()
const ARCO := {"gasta": {"madeira": 5, "corda": 2}, "da": {"arco": 1}}
const BAU := {"id": "bau", "vezes": 1, "itens": [{"id": "madeira", "peso": 50, "n": [3, 8]}, {"id": "pocao", "peso": 20, "n": [1, 2]}, {"peso": 28}, {"id": "espada", "peso": 2}], "garantia": {"id": "espada", "em": 50}}

func conferir(certo: bool, texto: String) -> void:
	if not certo and falhas.size() < 8 and not falhas.has(texto):
		falhas.append(texto)

func _initialize() -> void:
	seed(1)
	itens = definicoes()
	regras()
	corpo_e_uso()
	loot()
	save()
	for semente in [1, 2, 3]:
		sorteadas(semente)
	await rede()
	for f in DirAccess.get_files_at(pasta):
		DirAccess.remove_absolute(pasta.path_join(f))
	DirAccess.remove_absolute(pasta)
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: em 9.000 operações sorteadas nada foi criado nem sumiu, no save e na rede também")
	quit(0 if falhas.is_empty() else 1)

func definicoes() -> Dictionary:
	DirAccess.make_dir_recursive_absolute(pasta)
	for d in [
		{"id": "madeira", "pilha": 99, "peso": 2, "preco": 2}, {"id": "corda", "pilha": 20, "peso": 1, "preco": 5}, {"id": "garrafa", "pilha": 20, "peso": 1, "preco": 2},
		{"id": "pocao", "pilha": 10, "peso": 2, "preco": 30, "uso": {"cura": 40}, "sobra": "garrafa"}, {"id": "carta", "pilha": 1},
		{"id": "espada", "peso": 12, "preco": 120, "encaixe": "arma", "unico": true, "durabilidade": 100, "atributos": {"dano": 10}, "sorteio": {"dano": Vector2i(0, 5)}},
		{"id": "anel", "peso": 1, "preco": 200, "encaixe": "anel", "unico": true, "atributos": {"dano%": 10}}, {"id": "arco", "peso": 8, "preco": 25, "encaixe": "arma", "unico": true, "durabilidade": 60, "atributos": {"dano": 7}}]:
		var i := Item.new()
		for campo in d:
			if d[campo] is Dictionary: i.get(campo).assign(d[campo])
			else: i.set(campo, d[campo])
		ResourceSaver.save(i, pasta.path_join(d.id + ".tres"))
	var lidos: Dictionary = Item.ler_pasta(pasta)
	conferir(lidos.size() == 8 and lidos["espada"].sorteio["dano"].y == 5 and lidos["pocao"].uso["cura"] == 40, "as definições gravadas em .tres não voltaram iguais: %s" % [lidos.keys()])
	conferir(load(pasta.path_join("espada.tres")) == lidos["espada"], "load() deveria devolver o mesmo objeto, como o texto diz")
	return lidos

func nova(quantas: Variant = 4, limite := 0, pilhas := []) -> Bolsa:
	var b := Bolsa.new(itens, quantas, limite)
	for v in pilhas.size():
		b.vagas[v] = pilhas[v].duplicate(true)
	return b

func p(id: String, n := 1, uid := 0, dados := {}) -> Dictionary:
	return {"id": id, "n": n} if uid == 0 else {"id": id, "n": 1, "uid": uid, "dados": dados}

func contagem(b: Bolsa) -> Array:
	return b.vagas.map(func(x): return x.get("n", 0))

func regras() -> void:
	var a := nova(4, 0, [p("madeira", 30)])
	Bolsa.mover(a, 0, a, 0)
	Bolsa.mover(a, 0, a, 0, 10)
	conferir(a.quantos("madeira") == 30, "soltar no mesmo lugar mudou a quantidade")
	a = nova(4, 0, [p("madeira", 60), p("madeira", 70), p("corda", 5)])
	conferir(Bolsa.mover(a, 0, a, 3, 20) == "" and contagem(a) == [40, 70, 5, 20], "dividir a pilha não deu 40 e 20: %s" % [contagem(a)])
	conferir(Bolsa.mover(a, 0, a, 1) == "" and contagem(a) == [11, 99, 5, 20], "completar a pilha deveria deixar o resto onde estava: %s" % [contagem(a)])
	conferir(Bolsa.mover(a, 2, a, 3) == "" and a.vagas[2].id == "madeira" and a.vagas[3].id == "corda", "itens diferentes não trocaram de lugar")
	conferir(Bolsa.mover(a, 0, a, 1) == "cheia" and Bolsa.mover(a, 1, a, 3, 10) == "ocupada", "pilha cheia recebeu, ou meia pilha trocou de lugar")
	for torto in [[0, 1, -5], [0, 1, 500], [0, 9, 1], [0, -1, 1], [9, 1, 1], [-1, 1, 1]]:
		var antes := str(a.vagas)
		conferir(Bolsa.mover(a, torto[0], a, torto[1], torto[2]) != "" and str(a.vagas) == antes, "pedido torto %s mudou a mochila" % [torto])
	a = nova(2, 0, [p("madeira", 9)])
	var b := nova(1, 0, [p("corda", 20)])
	conferir(Bolsa.transacao([a, b], func(x, y): y.por(x.tirar("madeira", 5)); return true) == "cheia" and a.quantos("madeira") == 9, "a mochila cheia do outro lado fez o item sumir")
	conferir(Bolsa.transacao([a], func(x): x.tirar_da(0, -5); return true) == "quantidade" and Bolsa.transacao([a], func(x): x.tirar("madeira", -5); return true) != "" and a.quantos("madeira") == 9, "jogar fora -5 criou madeira: %d" % a.quantos("madeira"))
	# Erro de script no meio: a função quebrada devolve null, e a transação não pode chamar isso de sucesso.
	var mundo := {"uid": 0, "sorte": Saque.sorte_de(1, "erro")}
	Engine.print_error_messages = false
	var erros := [a.fabricar({"gasta": {"madeira": 5}}, mundo), a.fabricar({"gasta": {"madeira": 5}, "da": {"corda": "1"}}, mundo), Bolsa.transacao([a], func(x): x.tirar("madeira", 5)), Bolsa.transacao([a], func(x): x.tirar("madeira", 5); x.por(null); return true), a.fabricar({"gasta": {"madeira": 5}, "da": {"espada": 1}}, {})]
	Engine.print_error_messages = true
	conferir(erros.all(func(x): return x == "erro") and a.quantos("madeira") == 9, "um erro no meio da transação deu certo, ou deixou a bolsa pela metade: %s, %d madeiras" % [erros, a.quantos("madeira")])
	var tortas := [{"id": "corda"}, {"id": "corda", "n": "1"}, {"id": "corda", "n": -1}, {"n": 1}].map(func(q): return Bolsa.transacao([a], func(x): x.tirar("madeira", 5); x.por(q); return true))
	conferir(tortas == ["quantidade", "quantidade", "quantidade", "item"] and a.quantos("madeira") == 9, "pilha sem id ou com a quantidade torta passou: %s" % [tortas])
	var ana := nova(1, 0, [p("madeira", 9)])
	var rui := nova(1, 0, [p("corda", 3)])
	conferir(Bolsa.transacao([ana, rui], func(x, y): var m = x.tirar_da(0); var c = y.tirar_da(0); y.por(m); x.por(c); return true) == "" and ana.quantos("corda") == 3 and rui.quantos("madeira") == 9, "duas mochilas cheias não trocaram")
	a = nova(4, 20, [p("madeira", 15)])
	b = nova(4, 0, [p("corda", 5)])
	conferir(Bolsa.mover(a, 0, b, 1, 1) == "" and Bolsa.mover(b, 0, a, 1, 1) == "pesada", "acima do peso: deveria poder tirar, e não poder pôr")
	a = nova(4, 10)
	b = nova(1, 0, [p("madeira", 30)])
	conferir(Bolsa.pegar(b, 0, a) == 5 and b.vagas[0].n == 25 and Bolsa.pegar(b, 0, a) == 0, "pegar do chão não levou só o que cabia no peso")
	a = nova(4, 0, [p("madeira", 50), p("corda", 3), p("madeira", 60)])
	a.arrumar()
	conferir(a.vagas == [p("corda", 3), p("madeira", 99), p("madeira", 11), {}], "arrumar não juntou as pilhas: %s" % [a.vagas])

func corpo_e_uso() -> void:
	var corpo := nova(["arma", "anel", "anel"])
	var a := nova(6, 0, [p("espada", 1, 1, {"dur": 100, "sorteio": {"dano": 4}}), p("anel", 1, 2), p("anel", 1, 3), p("arco", 1, 4), p("madeira", 9), p("anel", 1, 5)])
	for v in 3:
		Bolsa.equipar(a, v, corpo)
	conferir(corpo.vagas.map(func(x): return x.get("uid", 0)) == [1, 2, 3], "os dois anéis não foram para encaixes diferentes")
	conferir(Bolsa.atributos({"dano": 1, "vida": 50}, corpo) == {"dano": 18, "vida": 50}, "(1 + 10 + 4) x 1,2 deveria dar 18: %s" % Bolsa.atributos({"dano": 1, "vida": 50}, corpo))
	conferir(Bolsa.equipar(a, 3, corpo) == "" and a.vagas[3].uid == 1 and Bolsa.atributos({"dano": 1}, corpo).dano == 10, "vestir o arco não devolveu a espada, ou sobrou atributo dela")
	conferir(Bolsa.equipar(a, 4, corpo) == "encaixe" and Bolsa.mover(a, 5, corpo, 0) != "", "vestiu item no encaixe errado")
	corpo.vagas[0]["dados"] = {"dur": 0}
	conferir(Bolsa.atributos({"dano": 1}, corpo).dano == 1, "arma quebrada continuou somando dano")
	a = nova(2, 0, [p("espada", 1, 1), p("espada", 1, 2)])
	conferir(Bolsa.mover(a, 0, a, 1) == "" and a.vagas.map(func(x): return x.uid) == [2, 1], "duas espadas não trocaram de lugar, ou viraram uma pilha")
	conferir(Bolsa.transacao([a], func(x): x.tirar("espada", 1); return true) == "escolha" and Bolsa.transacao([a], func(x): x.tirar("anel", 1); return true) == "falta", "tirar por id levou o exemplar único")
	var comuns := itens.duplicate()
	comuns["bone"] = itens.anel.duplicate()
	comuns.bone.unico = false
	corpo = Bolsa.new(comuns, ["anel"])
	corpo.vagas[0] = p("bone")
	conferir(Bolsa.atributos({"dano": 10}, corpo).dano == 11, "item de vestir comum, sem exemplar, não deu atributo nenhum")

	var heroi := {"vida": 80, "maxima": 100}
	var efeitos := {"cura": [func(x, _n): return x.vida < x.maxima, func(x, n): x.vida = mini(x.maxima, x.vida + n)]}
	a = nova(2, 0, [p("pocao", 2), p("carta")])
	conferir(a.usar(0, heroi, efeitos) == "cheia" and heroi.vida == 80 and a.vagas[0].n == 2, "sem vaga para a garrafa, a poção sumiu ou curou de graça")
	a.vagas[1] = {}
	conferir(a.usar(0, heroi, efeitos) == "" and heroi.vida == 100 and a.vagas == [p("pocao", 1), p("garrafa", 1)], "usar a poção não curou, não gastou uma ou não devolveu a garrafa")
	conferir(a.usar(0, heroi, efeitos) == "sem-efeito" and a.vagas[0].n == 1 and a.usar(1, heroi, efeitos) != "", "gastou a poção com a vida cheia")
	var mundo := {"uid": 99, "sorte": Saque.sorte_de(1, "craft")}
	a = nova(2, 0, [p("madeira", 10), p("corda", 3)])
	conferir(a.fabricar(ARCO, mundo, 2) == "falta" and a.vagas == [p("madeira", 10), p("corda", 3)], "craft sem ingrediente gastou a madeira")
	conferir(a.fabricar(ARCO, mundo) == "cheia" and a.fabricar(ARCO, mundo, 1000) == "quantidade", "craft sem vaga, ou sem teto, deveria ser recusado")
	a.vagas[1].n = 2
	conferir(a.fabricar(ARCO, mundo) == "" and a.vagas[1].id == "arco" and a.vagas[1].uid > 99 and a.vagas[1].dados.dur == 60, "a vaga aberta pelo ingrediente não serviu para o resultado")
	a = nova(1, 0, [p("corda", 5)])
	var premio: Dictionary = JSON.parse_string('{"leva": {"corda": 3}, "da": {"espada": 1}, "moedas": 50}')
	conferir(not a.premiar(premio, mundo) and a.vagas[0].n == 5 and a.moedas == 0, "a mochila cheia pagou meia missão")
	a.vagas[0].n = 3
	conferir(a.premiar(premio, mundo) and a.vagas[0].has("uid") and a.moedas == 50 and a.premiar({}, mundo), "o prêmio não entrou na vaga que a missão abriu")
	# Exemplar único como ingrediente, ou pedido por uma missão: só sai o que a pessoa escolheu.
	var melhora := {"gasta": {"espada": 1, "madeira": 3}, "da": {"anel": 1}}
	a = nova(3, 0, [p("espada", 1, 1), p("espada", 1, 2), p("madeira", 9)])
	conferir(a.fabricar(melhora, mundo) == "escolha" and a.quantos("espada") == 2 and a.fabricar(melhora, mundo, 1, [1]) == "" and a.vagas[1].uid == 2 and a.quantos("espada") == 1, "o craft não gastou a espada escolhida: %s" % [a.vagas])
	conferir(not a.premiar({"leva": {"espada": 1}}, mundo) and a.premiar({"leva": {"espada": 1}}, mundo, [2]) and a.quantos("espada") == 0, "a missão não levou a espada escolhida")
	a = nova(1, 0, [p("madeira", 9)])
	conferir(a.fabricar({"gasta": {"madeira": 5}, "da": {"arcoo": 1}}, mundo) == "item" and a.quantos("madeira") == 9, "receita com o id errado levou a madeira e não deu nada")
	a = nova(2)
	var loja := nova(3, 0, [p("pocao", 5), p("corda", 5)])
	a.moedas = 70
	loja.moedas = 10
	conferir(Bolsa.negociar(a, loja, 0, 2, 1) == "" and a.moedas == 10 and loja.moedas == 70 and Bolsa.negociar(a, loja, 0, 1, 1) == "moedas", "a compra não trocou as moedas, ou vendeu fiado")
	conferir(Bolsa.negociar(a, loja, 0, 2, -1) == "" and a.moedas == 40 and loja.moedas == 40, "a venda não pagou metade: %d" % a.moedas)
	a.vagas[0] = p("carta")
	conferir(Bolsa.negociar(a, loja, 0, 1, -1) == "sem-preco" and a.vagas[0], "vendeu item de missão")

func loot() -> void:
	var sorte := Saque.sorte_de(1, "medir")
	var secas := {}
	var saiu := {"madeira": 0, "espada": 0, "pocao": 0}
	var seca := 0
	var pior := 0
	for k in 40000:
		var x: Array[Dictionary] = Saque.sortear(BAU, sorte, secas)
		seca += 1
		if x:
			saiu[x[0].id] += 1
			if x[0].id == "espada": seca = 0
			conferir(x[0].id != "madeira" or (x[0].n >= 3 and x[0].n <= 8), "quantidade de madeira fora de 3 a 8")
		pior = maxi(pior, seca)
	conferir(pior == 49, "a garantia em 50 deixou passar %d tentativas secas" % pior)
	conferir(absf(saiu.espada / 40000.0 - 0.0315) < 0.003 and absf(saiu.madeira / 40000.0 - 0.494) < 0.01, "a espada saiu em %.2f%% e a madeira em %.1f%%" % [saiu.espada / 400.0, saiu.madeira / 400.0])
	var danos := {}
	for k in 200:
		danos[Bolsa.criar({"uid": 0, "sorte": sorte}, itens, "espada")[0].dados.sorteio.dano] = true
	conferir(range(6).all(func(d): return danos.has(d)) and danos.size() == 6, "em 200 espadas, o atributo sorteado deveria passar por todos os valores de 0 a 5: %s" % [danos.keys()])
	var baus := range(50).map(func(k): return str(Saque.sortear(BAU, Saque.sorte_de(42, "bau:%d" % k))))
	conferir(baus == range(50).map(func(k): return str(Saque.sortear(BAU, Saque.sorte_de(42, "bau:%d" % k)))) and baus.count(baus[0]) < 50, "o baú muda ao recarregar, ou todos são iguais")
	var espada := func(craftou: bool) -> int:
		var mundo := {"uid": 5, "sorte": Saque.sorte_de(1, "mundo")}
		if craftou:
			Bolsa.criar(mundo, itens, "espada")
		return Bolsa.criar(mundo, itens, "espada", 1, Saque.sorte_de(42, "bau:7"))[0].dados.sorteio.dano
	conferir(espada.call(false) == espada.call(true), "fabricar algo antes de abrir o baú trocou os atributos da espada dele")
	# O estado do sorteio tem 64 bits. Em JSON, como número, ele perde os últimos; como texto, volta igual.
	var estado := sorte.state
	var lido: Dictionary = JSON.parse_string(JSON.stringify({"numero": estado, "texto": str(estado)}))
	conferir(int(lido.texto) == estado and int(lido.numero) != estado, "o estado do sorteio deveria voltar igual só como texto")

func save() -> void:
	var a := nova(6, 0, [p("madeira", 90), p("pocao", 7), p("corda", 20), p("espada", 1, 1, {"dur": 33}), p("espada", 1, 1, {"dur": 33}), p("carta")])
	a.moedas = 12
	var arquivo := "user://bolsa_%d.json" % OS.get_process_id()
	var f := FileAccess.open(arquivo, FileAccess.WRITE)
	f.store_string(JSON.stringify(a.salvar()))
	f.close()
	var salvo: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(arquivo))
	DirAccess.remove_absolute(arquivo)
	var igual := nova(6)
	var mundo := {"uid": 0}
	igual.carregar(salvo, mundo)
	conferir(mundo.uid == 1, "o contador de exemplares não subiu para o que já existe no save: %d" % mundo.uid)
	conferir(typeof(igual.vagas[0].n) == TYPE_INT and str(igual.vagas[0]) == str(a.vagas[0]) and typeof(igual.vagas[3].uid) == TYPE_INT, "a quantidade voltou do JSON como 90.0: %s" % [igual.vagas[0]])
	var velhos := itens
	itens = itens.duplicate()
	itens.erase("pocao")
	itens["cordel"] = itens.corda
	itens.erase("corda")
	itens["madeira"] = itens.madeira.duplicate()
	itens.madeira.pilha = 40
	var b := nova(5)
	var fora := b.carregar(salvo, mundo, {"corda": "cordel"})
	conferir(b.quantos("madeira") + fora.reduce(func(s, x): return s + (x.n if x.id == "madeira" else 0), 0) == 90 and b.vagas.all(func(x): return not x or x.n <= itens[x.id].pilha), "mudar o tamanho da pilha perdeu madeira")
	conferir(fora.any(func(x): return x.id == "pocao" and x.n == 7), "item que não existe mais sumiu do save")
	conferir(b.quantos("cordel") == 20 and b.quantos("espada") == 1 and b.vagas[3].dados.dur == 33 and b.moedas == 12, "item renomeado, durabilidade ou moedas se perderam, ou o exemplar copiado entrou duas vezes")
	conferir(b.quantos("carta") + fora.filter(func(x): return x.id == "carta").size() == 1, "a mochila menor engoliu a carta")
	itens = velhos
	b = nova(3, 0, [p("corda", 1)])
	b.moedas = 9
	fora = b.devolver(JSON.parse_string('[{"id": "cura", "n": 7}, {"id": "anel", "n": 1, "uid": 8, "dados": {"dur": 5}}, {"id": "sumido", "n": 3}]'), mundo, {"cura": "pocao"})
	conferir(b.quantos("pocao") == 7 and b.quantos("anel") == 1 and b.quantos("corda") == 1 and b.moedas == 9 and fora == [p("sumido", 3)], "o que estava fora não voltou quando o espaço abriu e o item ganhou apelido: %s %s" % [b.vagas, fora])
	# O mesmo exemplar em duas bolsas é cópia. Dois itens diferentes com o mesmo número são um contador que não foi salvo.
	var copia := nova(1, 0, [p("anel", 1, 8)]).salvar()
	var uids := {}
	a = nova(1)
	b = nova(1)
	a.carregar(copia, mundo, {}, uids)
	b.carregar(copia, mundo, {}, uids)
	conferir(a.quantos("anel") == 1 and b.quantos("anel") == 0, "o anel copiado da mochila para o baú entrou duas vezes")
	mundo = {}
	a = nova(4)
	fora = a.carregar({"moedas": 0, "vagas": [p("espada", 1, 1), p("arco", 1, 1), p("anel", 1, 2), p("arco", 1, 2)]}, mundo)
	var numeros := a.vagas.map(func(x): return x.uid)
	conferir(a.quantos("espada") == 1 and a.quantos("arco") == 2 and a.quantos("anel") == 1 and numeros.all(func(u): return numeros.count(u) == 1) and mundo.uid == numeros.max(), "dois itens diferentes com o mesmo uid: um sumiu na carga, ou o número continuou repetido: %s %s" % [a.vagas, mundo])

func sorteadas(semente: int) -> void:
	var s := RandomNumberGenerator.new()
	s.seed = semente
	var mundo := {"uid": 0, "sorte": s}
	var m := nova(10, 260)
	var loja := nova(8)
	var t: Array[Bolsa] = [m, nova(6), nova(["arma", "anel", "anel"]), loja]
	m.moedas = 300
	loja.moedas = 300
	var efeitos := {"cura": [func(_x, _n): return s.randf() < 0.7, func(_x, _n): pass]}
	var feitas := {}
	var vaga := func(x: Bolsa) -> int:
		var cheias := range(x.vagas.size()).filter(func(v): return not x.vagas[v].is_empty())
		return cheias[s.randi() % cheias.size()] if cheias and s.randf() < 0.85 else s.randi_range(-1, x.vagas.size())
	for k in 3000:
		var antes := censo(t)
		var foto := str(t.map(func(x): return [x.vagas, x.moedas]))
		var muda := {}
		var r := ""
		var qual := s.randi() % 9
		var x: Bolsa = t[s.randi() % 3]
		var v: int = vaga.call(x)
		match qual:
			0, 1:
				var y: Bolsa = t[s.randi() % 3]
				r = Bolsa.mover(x, v, y, s.randi_range(-1, y.vagas.size()), [0, 0, 1, 3, -4, 5000][s.randi() % 6])
			2: r = Bolsa.equipar(m, vaga.call(m), t[2])
			3: r = "" if Bolsa.pegar(t[1], vaga.call(t[1]), m) > 0 else "nada"
			4:
				var id: String = (["madeira", "corda"] if s.randf() < 0.3 else itens.keys()).pick_random() # pick_random() usa a sorte global, com semente fixa em _initialize
				var n: int = 1 if itens[id].unico else s.randi_range(1, mini(12, itens[id].pilha))
				muda[id] = n
				r = Bolsa.transacao([[loja, t[1], m][s.randi() % 3]], func(b) -> bool:
					for q in Bolsa.criar(mundo, itens, id, n):
						b.por(q)
					return true)
			5:
				r = m.fabricar(ARCO, mundo)
				muda = {"madeira": -5, "corda": -2, "arco": 1}
			6:
				var sinal := 1 if s.randf() < 0.5 else -1
				r = Bolsa.negociar(m, loja, vaga.call(loja if sinal > 0 else m), 1, sinal)
			7:
				v = vaga.call(m)
				if m.ver(v).get("id", "") == "pocao": muda = {"pocao": -1, "garrafa": 1}
				r = m.usar(v, null, efeitos)
			8:
				x = [t[1], loja][s.randi() % 2]
				v = vaga.call(x)
				if x.ver(v): muda[x.vagas[v].id] = -x.vagas[v].n
				r = Bolsa.transacao([x], func(b): b.tirar_da(v); return true)
		var depois := censo(t)
		var onde := "semente %d, operação %d (%d)" % [semente, k, qual]
		if r == "":
			feitas[qual] = feitas.get(qual, 0) + 1
		else:
			muda = {}
			conferir(foto == str(t.map(func(z): return [z.vagas, z.moedas])), "%s: recusou por '%s' e mesmo assim mudou alguma coisa" % [onde, r])
		for id in itens:
			conferir(depois.get(id, 0) - antes.get(id, 0) == muda.get(id, 0), "%s: %s foi de %d para %d, item criado ou perdido" % [onde, id, antes.get(id, 0), depois.get(id, 0)])
		conferir(depois.moedas == 600 and depois.repetidos == 0 and m.peso() <= 260, "%s: moedas %d, exemplares repetidos %d, peso %d" % [onde, depois.moedas, depois.repetidos, m.peso()])
		if not falhas.is_empty(): # daí em diante, tudo está errado
			return
		conferir(t.all(func(b): return b.moedas >= 0 and b.vagas.all(func(q): return not q or (q.n > 0 and q.n <= itens[q.id].pilha))), "%s: vaga inválida" % onde)
	conferir(feitas.size() == 9 - 1 + int(feitas.has(1)) and feitas.values().all(func(n): return n >= 5), "alguma operação quase não aconteceu: %s" % feitas)

func censo(t: Array[Bolsa]) -> Dictionary:
	var c := {"moedas": 0, "repetidos": 0}
	var uids := {}
	for b in t:
		c.moedas += b.moedas
		for q in b.vagas:
			if not q: continue
			c[q.id] = c.get(q.id, 0) + q.n
			if q.has("uid"):
				c.repetidos += int(uids.has(q.uid))
				uids[q.uid] = true
	return c

# Um servidor e dois clientes no mesmo processo, cada um com a própria API de multiplayer e o mesmo nó no mesmo caminho.
func rede() -> void:
	await process_frame # antes do primeiro quadro, a árvore ainda não existe
	var porta := 0 # o sistema escolhe uma livre: com número fixo, outro programa pode estar nela
	var nos: Array[Node] = []
	var respostas := {}
	for k in 3:
		var ramo := Node.new()
		ramo.name = "ramo%d" % k
		root.add_child(ramo)
		var api := SceneMultiplayer.new()
		set_multiplayer(api, ramo.get_path())
		var par := ENetMultiplayerPeer.new()
		if k == 0:
			par.create_server(porta, 4)
			porta = par.host.get_local_port()
		else: par.create_client("127.0.0.1", porta)
		api.multiplayer_peer = par
		var no := Servidor.new()
		no.name = "Inventario"
		ramo.add_child(no)
		no.respondeu.connect(func(seq: int, motivo: String, mudou: Dictionary) -> void: respostas["%d:%d" % [k, seq]] = [motivo, mudou])
		nos.append(no)
	var ligou := func() -> bool: return nos[0].multiplayer.get_peers().size() == 2 and nos.all(func(n): return n.multiplayer.multiplayer_peer.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED)
	if not await esperar(ligou):
		conferir(false, "os clientes não conectaram no servidor de teste")
		return
	var ids := [nos[1].multiplayer.get_unique_id(), nos[2].multiplayer.get_unique_id()]
	var ana := "mochila:%d" % ids[0]
	var rui := "mochila:%d" % ids[1]
	var srv: Node = nos[0]
	srv.bolsas = {ana: nova(3), rui: nova(3), "mochila:1": nova(1, 0, [p("corda", 2)]), "bau:1": nova(2, 0, [p("espada", 1, 77), p("madeira", 10)]), "loja:1": nova(1, 0, [p("pocao", 5)])}
	srv.mexe = func(quem: int, nome: String) -> bool: return nome == "bau:1" or nome == "mochila:%d" % quem
	srv.ve = func(quem: int, nome: String) -> bool: return nome == "loja:1" or srv.mexe.call(quem, nome)
	nos[1].pedir("bau:1", 0, ana, 0, 1, 77)
	nos[2].pedir("bau:1", 0, rui, 0, 1, 77) # os dois querem a mesma espada
	nos[1].pedir("bau:1", 1, ana, 1, 4, "madeira")
	await process_frame # pedir() manda no fim do quadro
	nos[1]._pedido.rpc_id(1, 2, "bau:1", 1, ana, 1, 4, "madeira") # o mesmo pedido, reenviado
	nos[2].pedir(ana, 0, rui, 0, 1, 77) # mexer na mochila do outro
	nos[2].pedir("bau:1", 1, rui, 1, -5, "madeira")
	nos[2].pedir("loja:1", 0, rui, 1, 5, "pocao") # a loja está na tela dele, e o pedido forjado tenta levar tudo sem pagar
	conferir(await esperar(func() -> bool: return respostas.has_all(["1:1", "1:2", "2:1", "2:2", "2:3", "2:4"])), "faltaram respostas: %s" % [respostas.keys()])
	var viu := func() -> bool: return respostas.get("2:0", ["", {}])[1].get("bau:1", [{}, {}])[1].get("n", 0) == 6
	conferir(await esperar(viu) and not respostas["2:0"][1].has(ana), "quem está com o mesmo baú aberto não viu a madeira sair: %s" % [respostas.get("2:0")])
	var motivos := [respostas.get("1:1", ["?"])[0], respostas.get("2:1", ["?"])[0]]
	conferir(motivos.count("") == 1 and motivos.count("mudou") == 1 and srv.bolsas[ana].quantos("espada") + srv.bolsas[rui].quantos("espada") == 1, "dois jogadores levaram a mesma espada: %s" % [motivos])
	conferir(srv.bolsas[ana].quantos("madeira") == 4 and srv.bolsas["bau:1"].quantos("madeira") == 6, "o pedido reenviado foi atendido duas vezes: %d madeiras" % srv.bolsas[ana].quantos("madeira"))
	conferir(respostas.get("2:2", ["?"])[0] == "alcance" and not respostas.get("2:2", ["", {}])[1].has(ana) and respostas.get("2:3", ["?"])[0] == "quantidade", "o servidor deixou mexer na mochila do outro, ou aceitou quantidade negativa")
	conferir(respostas.get("2:4", ["?"])[0] == "alcance" and respostas["2:4"][1].has("loja:1") and srv.bolsas["loja:1"].quantos("pocao") == 5, "o pedido de mover esvaziou a loja sem pagar, ou a loja não apareceu para quem a vê")
	# Quem hospeda usa a mesma chamada, e os outros veem o que ela fez.
	var seq: int = srv.pedir("mochila:1", 0, "bau:1", 0, 2, "corda")
	conferir(not respostas.has("0:%d" % seq), "a resposta de quem hospeda chegou antes do número do pedido")
	viu = func() -> bool: return respostas.get("2:0", ["", {}])[1].get("bau:1", [{}])[0].get("id", "") == "corda"
	conferir(await esperar(viu) and respostas.get("0:%d" % seq, ["?"])[0] == "" and srv.bolsas["mochila:1"].quantos("corda") == 0, "o pedido de quem hospeda não valeu, ou os outros não viram")
	for no in nos:
		no.multiplayer.multiplayer_peer.close()

func esperar(pronto: Callable) -> bool:
	var fim := Time.get_ticks_msec() + 15000
	while not pronto.call() and Time.get_ticks_msec() < fim:
		await process_frame
	return pronto.call()
