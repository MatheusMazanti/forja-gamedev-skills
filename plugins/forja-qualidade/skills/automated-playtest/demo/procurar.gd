# trecho: procurar
extends RefCounted
# Um bot que sabe jogar: testa jogadas em cópias das regras e devolve as ações que vencem, uma por passo.
# regras: um RefCounted com acoes(), passo(acao), fim(), falta(), chave() e copiar(). Veja plataforma.gd.

static func procurar(regras: RefCounted, segurar := 8, limite := 200000, peso := 1.5) -> Dictionary:
	var baldes := { 0: [{ regras = regras.copiar(), passos = 0, acao = &"", de = null }] } # tempo gasto mais tempo que falta: nós
	var menor := 0
	var vistos := {}
	var simulados := 0
	while not baldes.is_empty():
		while not baldes.has(menor):
			menor += 1
		var no: Dictionary = baldes[menor].pop_back()
		if baldes[menor].is_empty():
			baldes.erase(menor)
		if no.regras.fim() == &"vitoria":
			var acoes: Array[StringName] = []
			while no.de != null:
				for i in no.passos - no.de.passos:
					acoes.append(no.acao)
				no = no.de
			acoes.reverse()
			return { motivo = "achou", acoes = acoes, simulados = simulados }
		var chave: Variant = no.regras.chave()
		if vistos.has(chave): # já se chegou aqui, mais cedo
			continue
		vistos[chave] = true
		if simulados > limite:
			return { motivo = "limite", simulados = simulados }
		for acao: StringName in no.regras.acoes():
			var copia: RefCounted = no.regras.copiar()
			var n := 0
			while n < segurar and copia.fim() == &"":
				copia.passo(acao)
				n += 1
			simulados += n
			if copia.fim() != &"derrota":
				var nota := int(no.passos + n + peso * copia.falta())
				if not baldes.has(nota):
					baldes[nota] = []
				baldes[nota].append({ regras = copia, passos = no.passos + n, acao = acao, de = no })
				menor = mini(menor, nota)
	return { motivo = "esgotou", simulados = simulados } # nenhum caminho com esta chave e estas ações
# fim: procurar
