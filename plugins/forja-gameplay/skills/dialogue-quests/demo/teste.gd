extends SceneTree
# mede: arquivo
# Joga a cena da narrative-design e a da oficina lidas do JSON, faz as duas missões do aceite ao prêmio, salva no meio em um arquivo e quebra cenas de propósito.

const Memoria := preload("res://demo/memoria.gd") # class_name só vale depois de importar o projeto
const Conversa := preload("res://demo/conversa.gd")
const Missoes := preload("res://demo/missoes.gd")
const Jogo := preload("res://demo/jogo.gd")
var falhas: Array[String] = []
var mochila := {"engrenagem": 0}
var espaco := true
var pagos := 0

func conferir(certo: bool, texto: String) -> void:
	if not certo and falhas.size() < 8 and not falhas.has(texto):
		falhas.append(texto)

func ler_json(nome: String) -> Variant:
	return load("res://demo/" + nome).data

func _initialize() -> void:
	exemplo_da_vizinha()
	condicoes()
	oficina()
	quebradas()
	missoes_do_comeco_ao_fim()
	missoes_nos_cantos()
	await autoload()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: conversas e missões do começo ao fim, com save no meio, tradução e cenas quebradas")
	quit(0 if falhas.is_empty() else 1)

func exemplo_da_vizinha() -> void:
	var cena: Dictionary = ler_json("cena.json")
	var m := Memoria.new()
	var c := Conversa.new(cena, m)
	conferir(c.fala().quem == "Lia" and c.fala().texto == "Essa peça tem dono." and c.fala().opcoes.size() == 2, "a primeira fala do exemplo")
	conferir(not c.avancar() and c.no == "a", "o toque duplo pulou uma escolha")
	conferir(c.escolher("0") and c.avancar() and c.fala().opcoes.size() == 2 and c.escolher("0") and c.fala().texto == "Eu sei. Obrigada por dizer.", "quem mentiu não conseguiu confessar")
	conferir(c.avancar() and c.fala() == {} and not c.avancar() and not c.escolher("0"), "a conversa não terminou")
	c = Conversa.new(cena, Memoria.new())
	c.escolher("1")
	c.avancar()
	conferir(c.fala().opcoes.map(func(o): return o.texto) == ["Não. Até amanhã."] and not c.escolher("0") and c.no == "d", "a opção de confessar apareceu para quem não mentiu")

func condicoes() -> void:
	var m := Memoria.new()
	m.valores = {"ouro": 5.0, "tem_chave": 1, "peca.pronta": 1, "matou:lobo": 3, "missão_ação": 1}
	for par in [["", true], ["tem_chave", true], ["!tem_chave", false], ["ouro>=5", true], ["ouro > 5", false], ["ouro=5", true], ["ouro<=4", false], ["ouro<6 e tem_chave", true], ["ouro>=5 e !tem_chave", false],
			["!ouro>=9", true], ["peca.pronta e matou:lobo>=3", true], ["missão_ação", true], ["nada", false], ["ouro=>5", false]]:
		conferir(m.vale(par[0]) == par[1], "a condição \"%s\" deveria dar %s" % par)

func oficina() -> void:
	var cena: Dictionary = ler_json("oficina.json")
	var m := Memoria.new()
	m.valores = {"matou:lobo": 4}
	m.fontes = [func(nome): return mochila.get(nome)]
	var q := Missoes.new(ler_json("missoes.json"), m)
	var ouvidos: Array[String] = []
	var fazer := func(evento: String) -> void: # é este trecho que liga conversa e missões no seu jogo
		var partes := evento.split(":")
		match partes[0]:
			"aceitar": q.aceitar(partes[1])
			"entregar": q.entregar(partes[1], pagar)
			_: ouvidos.append(evento)
	var c := Conversa.new(cena, m, fazer)
	conferir(c.fala().texto == "Foi você que limpou a estrada dos lobos." and m.ler("amizade") == 1, "não reagiu ao que o jogador já tinha feito")
	# Salva no meio, em arquivo, e volta em outra memória: o efeito da fala não se repete.
	var arquivo := "user://conversa_%d.json" % OS.get_process_id()
	var f := FileAccess.open(arquivo, FileAccess.WRITE)
	f.store_string(JSON.stringify({"onde": c.salvar(), "valores": m.valores}))
	f.close()
	var salvo: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(arquivo))
	DirAccess.remove_absolute(arquivo)
	var m2 := Memoria.new()
	m2.valores = salvo.valores
	var c2 := Conversa.new(cena, m2, Callable(), salvo.onde.no)
	conferir(c2.fala().texto == c.fala().texto and m2.ler("amizade") == 1, "retomar o save repetiu o efeito da fala: amizade %d" % m2.ler("amizade"))
	conferir(c.avancar() and c.escolher("o1") and c.fala().texto == "Cuidado com o cachorro." and q.estado("peca") == "ativa", "aceitar a missão pela conversa")
	c.avancar()
	conferir(m.ler("falou:oficina") == 1, "não contou a conversa")
	mochila.engrenagem = 2
	m.valores["amizade"] = 1.0 # como volta do JSON
	conferir(Conversa.new(cena, m, fazer).fala().texto == "Você tem 2 de 3.", "o número não entrou no texto: %s" % Conversa.new(cena, m, fazer).fala().texto)
	mochila.engrenagem = 3
	espaco = false
	c = Conversa.new(cena, m, fazer)
	c.escolher("o3")
	conferir(c.fala().texto.begins_with("Você não tem onde guardar") and q.estado("peca") == "pronta", "a próxima fala foi escolhida antes de o jogo tentar entregar")
	espaco = true
	c = Conversa.new(cena, m, fazer)
	conferir(c.escolher("o3") and c.fala().texto == "Ficou melhor que a original." and pagos == 1 and c.avancar() and c.escolher("o5") and ouvidos == ["dormir"], "a entrega não mudou a conversa, ou a opção de amizade não abriu")
	# Tradução por chave, com o número em outro lugar da frase.
	var en := Translation.new()
	en.locale = "en"
	en.add_message("quem.Lia", "Leah")
	en.add_message("oficina.cobra", "Out of 3, you have {engrenagem}.")
	en.add_message("missao.estrada", "Safe road")
	TranslationServer.add_translation(en)
	TranslationServer.set_locale("en")
	m2 = Memoria.new()
	m2.fontes = [func(nome): return {"peca.ativa": 1, "engrenagem": 2.0}.get(nome)]
	c2 = Conversa.new(cena, m2)
	conferir(c2.fala().texto == "Out of 3, you have 2.", "a tradução não entrou pela chave, ou o número saiu com vírgula: %s" % c2.fala().texto)
	conferir(c2.fala().quem == "Leah" and c.cena.nos.cobra.quem == "Lia", "o nome de quem fala não foi traduzido: %s" % c2.fala().quem)
	q.aceitar("estrada")
	conferir(q.diario()[1].titulo == "Safe road" and q.diario()[0].titulo == "Engrenagens para Lia", "o diário não usou a tradução, ou perdeu o texto original de quem não tem")
	# Quem joga em português, sem a coluna pt_BR importada, cai no idioma reserva do projeto, que é o inglês.
	TranslationServer.set_locale("pt_BR")
	conferir(c2.fala().texto.begins_with("Out of"), "o tr() deveria cair no idioma reserva, como o texto diz")
	var pt := Translation.new()
	pt.locale = "pt_BR"
	pt.add_message("oficina.cobra", "Você tem {engrenagem} de 3.")
	TranslationServer.add_translation(pt)
	conferir(c2.fala().texto == "Você tem 2 de 3.", "com a coluna pt_BR, deveria voltar ao português: %s" % c2.fala().texto)
	TranslationServer.remove_translation(en)
	TranslationServer.remove_translation(pt)

func pagar(premio: Dictionary) -> bool:
	if not espaco:
		return false
	for item in premio.get("leva", {}):
		mochila[item] -= int(premio.leva[item])
	pagos += 1
	return true

func quebradas() -> void:
	var fim := {"quem": "L", "texto": "Oi.", "vai": "fim"}
	var sem_vai := Conversa.new({"id": "ruim", "inicio": "a", "nos": {"a": {"texto": "Oi.", "opcoes": [{"texto": "Tchau"}]}}}, Memoria.new())
	conferir(sem_vai.fala().quem == "" and sem_vai.escolher("0") and sem_vai.no == "", "opção sem 'vai' prendeu o jogador na mesma fala")
	for caso in [
		["a fala 'x' não existe", {"a": {"quem": "L", "texto": "Oi.", "vai": "x"}}],
		["todas as opções sumiram", {"a": {"quem": "L", "texto": "Oi.", "opcoes": [{"texto": "b", "vai": "b", "se": "chave"}]}, "b": fim}],
		["todas as opções sumiram, e a conversa foi para 'b'", {"a": {"texto": "Oi.", "opcoes": [{"texto": "b", "vai": "b", "se": "chave"}], "vai": "b"}, "b": fim}],
		["'ouro' vem da mochila", {"a": {"texto": "Oi.", "soma": {"ouro": -5}, "vai": "fim"}}],
		["'ouro' vem da mochila", {"a": {"texto": "Oi.", "marca": "ouro", "vai": "fim"}}],
		["desvios em círculo", {"a": {"desvio": true, "texto": "", "opcoes": [{"texto": "", "vai": "a", "soma": {"voltas": 1}}]}}],
		["a fala '' não existe", {"a": {"desvio": true, "opcoes": [{}]}}],
		["nenhum desvio serve", {"a": {"desvio": true, "texto": "", "opcoes": [{"texto": "", "vai": "b", "se": "chave"}]}, "b": fim}]]:
		var m := Memoria.new()
		m.fontes = [func(nome): return 5 if nome == "ouro" else null]
		var c := Conversa.new({"id": "ruim", "inicio": "a", "nos": caso[1]}, m)
		while c.no and c.avancar():
			pass
		conferir(c.memoria.ler("voltas") < 1000, "o motor deu %d voltas em desvios em círculo, e o jogo congelaria" % c.memoria.ler("voltas"))
		conferir(c.no == "" and c.defeitos.any(func(d): return caso[0] in d), "a cena quebrada (%s) prendeu o jogador, ou terminou calada: %s" % [caso[0], c.defeitos])

	var vazia := Conversa.new({"id": "v", "inicio": "a", "nos": {"a": {"texto": "Oi.", "opcoes": [], "vai": "b"}, "b": fim}}, Memoria.new())
	conferir(vazia.avancar() and vazia.no == "b" and vazia.defeitos.is_empty(), "lista de opções vazia com 'vai' foi tratada como defeito: %s" % [vazia.defeitos])

func missoes_do_comeco_ao_fim() -> void:
	mochila.engrenagem = 0
	pagos = 0
	var m := Memoria.new()
	m.fontes = [func(nome): return mochila.get(nome)]
	var q := Missoes.new(ler_json("missoes.json"), m)
	var ultimas := func() -> Array:
		var saida: Array = q.novas.map(func(x): return x[1])
		q.novas.clear()
		return saida
	conferir(q.estado("estrada") == "bloqueada" and not q.aceitar("estrada") and q.aceitar("peca") and not q.aceitar("peca") and m.ler("peca.achar") == 1, "pré-requisito ou aceite")
	conferir(not q.entregar("peca", pagar) and pagos == 0, "entregou missão que não estava pronta")
	mochila.engrenagem = 3
	q.atualizar()
	q.atualizar()
	conferir(ultimas.call() == ["aceita", "pronta"], "avisou que ficou pronta zero ou duas vezes")
	mochila.engrenagem = 2
	q.atualizar()
	conferir(q.estado("peca") == "ativa", "vendeu a peça e a missão continuou pronta")
	mochila.engrenagem = 3
	var dispara_outra := func(premio: Dictionary) -> bool:
		q.entregar("peca", pagar)
		return pagar(premio)
	conferir(q.entregar("peca", dispara_outra) and not q.entregar("peca", pagar) and pagos == 1 and mochila.engrenagem == 0, "o prêmio saiu %d vezes" % pagos)
	conferir(q.estado("estrada") == "disponivel" and not q.aceitar("peca"), "a entrega não abriu a próxima, ou a missão pôde ser aceita de novo")
	# Os lobos de antes não valem, as fogueiras valem.
	q.registrar("matou:lobo", 4)
	q.registrar("acendeu:fogueira", 2)
	m.somar("falou:oficina")
	q.aceitar("estrada")
	var feitos := func() -> Array: return q.progresso("estrada").map(func(o): return o.feito)
	conferir(feitos.call() == [0, 2], "ao aceitar, o progresso era %s, e só as fogueiras valem de antes" % [feitos.call()])
	q.registrar("matou:lobo", 4)
	# O save passa por JSON: números viram float, e as chaves saem em ordem alfabética.
	var salvo: Dictionary = JSON.parse_string(JSON.stringify({"v": m.valores, "q": q.salvar()}))
	m = Memoria.new()
	m.valores = salvo.v
	q = Missoes.new(ler_json("missoes.json"), m, salvo.q)
	conferir(q.progresso("estrada")[0].feito == 4 and q.diario().map(func(d): return d.id) == ["peca", "estrada"], "depois do save, o progresso ou a ordem do diário mudou: %s" % [q.diario()])
	q.registrar("matou:lobo")
	conferir(m.ler("estrada.avisar") == 1 and q.estado("estrada") == "ativa" and q.diario()[1].etapa == "Conte para Lia", "não passou para a segunda etapa, ou a conversa de antes contou")
	q.registrar("falou:oficina")
	conferir(q.estado("estrada") == "pronta" and q.entregar("estrada", pagar) and pagos == 2, "segundo prêmio")

func missoes_nos_cantos() -> void:
	var defs: Array = ler_json("missoes.json")
	var m := Memoria.new()
	m.fontes = [func(nome): return 3 if nome == "engrenagem" else null]
	var q := Missoes.new(defs, m)
	q.aceitar("peca")
	conferir(q.estado("peca") == "pronta", "o que a pessoa já carregava não valeu")
	q.registrar("morreu:lia")
	conferir(q.estado("peca") == "falhou" and not q.entregar("peca", pagar) and not q.aceitar("peca"), "não falhou, ou falhou e pagou")
	m = Memoria.new()
	m.valores = {"morreu:lia": 1}
	conferir(Missoes.new(defs, m).estado("peca") == "bloqueada", "aceitou missão de quem já morreu")
	# Etapas que já estavam cumpridas passam todas no aceite, na mesma chamada.
	m = Memoria.new()
	m.valores = {"viu:tudo": 1}
	q = Missoes.new([{"id": "p", "titulo": "", "etapas": ["um", "dois", "tres"].map(func(id): return {"id": id, "texto": "", "objetivos": [{"id": "o", "texto": "", "conta": "viu:tudo", "n": 1, "antes": true}]})}], m)
	conferir(q.aceitar("p") and q.estado("p") == "pronta" and q.novas.map(func(x): return x[1]) == ["aceita", "etapa", "etapa", "pronta"], "aceitar uma missão já cumprida não passou por todas as etapas na hora: %s" % [q.novas])
	# Uma missão que repete: falhas e mortes de antes não contam para a volta nova.
	m = Memoria.new()
	m.valores = {"morreu:eu": 5, "matou:lobo": 9}
	q = Missoes.new([{"id": "caca", "titulo": "Caça", "repete": true, "falha": "morreu:eu", "etapas": [{"id": "e", "texto": "", "objetivos": [{"id": "l", "texto": "", "conta": "matou:lobo", "n": 2}]}]}], m)
	for volta in 3:
		conferir(q.aceitar("caca") and q.estado("caca") == "ativa", "a missão que repete começou pronta, ou falhada")
		q.registrar("matou:lobo", 2)
		conferir(q.entregar("caca", pagar) and m.ler("caca.vezes") == volta + 1, "a volta %d não pagou" % volta)
	conferir(m.ler("caca.entregue") == 1 and m.ler("caca.disponivel") == 1, "depois de pagar, a conversa da missão que repete acha que a mochila estava cheia")
	q.aceitar("caca")
	conferir(m.ler("caca.entregue") == 0 and m.ler("caca.ativa") == 1, "aceitou de novo, e continuou entregue")
	var facoes := [["reis", "rebeldes"], ["rebeldes", "reis"]].map(func(par): return {"id": par[0], "titulo": "", "se": "!%s.entregue" % par[1], "falha": "%s.entregue" % par[1], "etapas": [{"id": "e", "texto": "", "objetivos": [{"id": "l", "texto": "", "conta": "matou:lobo", "n": 1}]}]})
	q = Missoes.new(facoes, Memoria.new())
	conferir(q.aceitar("reis") and q.aceitar("rebeldes"), "duas missões que se excluem não abriram")
	q.registrar("matou:lobo")
	q.entregar("reis", pagar)
	q.atualizar()
	conferir(q.estado("reis") == "entregue" and q.estado("rebeldes") == "falhou", "duas missões que se excluem: entregar uma deveria fechar a outra")
	# Uma atualização põe uma etapa no começo, e um save aponta para etapa que não existe mais.
	var novas_defs := defs.duplicate(true)
	novas_defs[1].etapas.push_front({"id": "mapa", "texto": "", "objetivos": [{"id": "m", "texto": "", "conta": "pegou:mapa", "n": 1}]})
	var feita := {"estrada": {"ordem": 0, "vezes": 0, "estado": "ativa", "avisada": false, "falhas": 0, "etapa": "limpar", "base": {"lobos": 0}}, "sumiu": {"ordem": 1, "vezes": 0, "estado": "ativa", "avisada": false, "falhas": 0, "etapa": "x", "base": {}}}
	q = Missoes.new(novas_defs, Memoria.new(), feita)
	q.atualizar()
	conferir(q.etapa("estrada").id == "limpar" and q.diario().size() == 1 and q.salvar().has("sumiu"), "uma etapa nova fez a missão andar para trás, ou missão que saiu do jogo sumiu do save")
	feita.estrada.etapa = "apagada"
	conferir(Missoes.new(novas_defs, Memoria.new(), feita).etapa("estrada").id == "mapa", "a etapa apagada travou a missão")

# O autoload inteiro: a tela só ouve sinais, e o save feito no meio da conversa volta em outro nó.
func autoload() -> void:
	mochila.engrenagem = 1
	pagos = 0
	espaco = true
	var telas: Array[String] = []
	var avisos: Array[String] = []
	var abrir := func(salvo: Dictionary) -> Jogo:
		var j := Jogo.new()
		j.fato = func(nome): return mochila.get(nome)
		j.pagar = pagar
		j.mudou.connect(func(): telas.append(j.fala().get("texto", "(fechou)")))
		j.novidade.connect(func(id, que): avisos.append(id + " " + que))
		root.add_child(j)
		j.comecar(ler_json("missoes.json"), salvo)
		return j
	var jogo: Jogo = abrir.call({})
	telas.clear() # sem conversa no save, o primeiro desenho é a caixa fechada
	jogo.falar("res://demo/oficina.json")
	jogo.escolher("o1")
	jogo.escolher("nada")
	jogo.avancar()
	jogo.falar("res://demo/oficina.json")
	conferir(telas == ["Preciso de três engrenagens do ferro-velho.", "Cuidado com o cachorro.", "(fechou)", "Você tem 1 de 3."], "a tela não ouviu cada mudança uma vez: %s" % [telas])
	mochila.engrenagem = 3
	jogo.falar("res://demo/oficina.json")
	for k in 4:
		await process_frame
	conferir(avisos == ["peca aceita", "peca pronta"], "as novidades do diário não saíram uma vez cada: %s" % [avisos])
	var salvo: Dictionary = JSON.parse_string(JSON.stringify(jogo.salvar()))
	jogo.queue_free()
	telas.clear()
	jogo = abrir.call(salvo)
	conferir(telas == ["São essas mesmo."], "o save no meio da conversa não voltou para a mesma fala: %s" % [telas])
	jogo.escolher("o3")
	conferir(pagos == 1 and jogo.missoes.estado("peca") == "entregue" and telas.back() == "Ficou melhor que a original.", "depois do save, a entrega não funcionou: %s" % [telas])
	# Uma foto do jogo, tirada para voltar, não anda junto com ele.
	var foto := jogo.salvar()
	foto.no = ""
	jogo.missoes.registrar("matou:lobo", 3)
	conferir(foto.valores.get("matou:lobo", 0) == 0, "a foto tirada antes mudou junto com o jogo: %s" % [foto.valores])
	jogo.comecar(ler_json("missoes.json"), foto)
	conferir(telas.back() == "(fechou)" and jogo.fala() == {}, "carregar um save sem conversa deixou a caixa presa na tela: %s" % [telas])
	# Evento recusado não some calado; mochila cheia é da conversa, e não é defeito.
	jogo.defeitos.clear()
	jogo.pagar = func(premio): return premio.get("moedas", 0) == -5
	for evento in ["aceitar:peca", "entregar:estrada", "cobrar:5", "cobrar:6", "cobrar:-7", "dormir", "entregar"]:
		jogo._fazer(evento)
	jogo.missoes.feitas.erase("peca")
	mochila.engrenagem = 3
	jogo._fazer("aceitar:peca")
	jogo._fazer("entregar:peca")
	conferir(jogo.defeitos == ["aceitar:peca", "entregar:estrada", "cobrar:6", "cobrar:-7", "dormir", "entregar"] and jogo.missoes.estado("peca") == "pronta", "a conversa mandou um evento que foi recusado, e o aviso saiu errado ou não saiu: %s" % [jogo.defeitos])
	jogo.queue_free()
