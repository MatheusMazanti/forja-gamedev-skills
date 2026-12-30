# trecho: conversa
class_name Conversa
extends RefCounted
## Toca uma cena no JSON da narrative-design. Cena com defeito termina e devolve o controle; nunca prende o jogador.

var cena: Dictionary
var memoria: RefCounted # Memoria
var fazer: Callable # func(evento: String): executa "aceitar:peca" ou "abrir:loja" na hora
var no := "" # vazio quando acabou
var defeitos: Array[String] = []

## cena: load("res://conversas/oficina.json").data. retomar: o nó que salvar() devolveu; não repete os efeitos da fala.
func _init(uma_cena: Dictionary, uma_memoria: RefCounted, ao_evento := Callable(), retomar := "") -> void:
	cena = uma_cena
	memoria = uma_memoria
	fazer = ao_evento
	if cena.nos.has(retomar):
		no = retomar
	else:
		_ir(cena.inicio)

## {quem, texto, opcoes: [{id, texto}]}, ou {} quando acabou. Sem opções, a tela espera o avancar().
func fala() -> Dictionary:
	if no == "":
		return {}
	var atual: Dictionary = cena.nos[no]
	var quem: String = atual.get("quem", "")
	return {"quem": _traduzir("quem.%s" % quem, quem), "texto": _texto(no, atual.get("texto", "")),
		"opcoes": _abertas(atual).map(func(o): return {"id": o.id, "texto": _texto(o.id, o.get("texto", ""))})}

func avancar() -> bool:
	if no == "" or not _abertas(cena.nos[no]).is_empty(): # toque duplo não pula uma escolha
		return false
	if cena.nos[no].get("opcoes"): # lista vazia é só uma fala sem escolha
		_avisar("%s: todas as opções sumiram, e a conversa %s" % [no, "foi para '%s'" % cena.nos[no].vai if cena.nos[no].has("vai") else "terminou"])
	_ir(cena.nos[no].get("vai", "fim"))
	return true

func escolher(id: String) -> bool:
	for o in _abertas(cena.nos[no]) if no else []: # confere de novo: o ouro pode ter acabado com a escolha na tela
		if o.id == id:
			_efeitos(o)
			_ir(o.get("vai", ""))
			return true
	return false

func salvar() -> Dictionary:
	return {"cena": cena.get("id", ""), "no": no}

func _abertas(de: Dictionary) -> Array:
	var saida := []
	var lista: Array = de.get("opcoes", [])
	for i in lista.size():
		if memoria.vale(lista[i].get("se", "")):
			saida.append({"id": str(i)}.merged(lista[i], true)) # sem id no arquivo, vale a posição
	return saida

func _efeitos(x: Dictionary) -> void:
	for nome in x.get("soma", {}).keys() + ([x.marca] if x.has("marca") else []):
		if memoria.de_fonte(nome) != null:
			_avisar("'%s' vem da mochila ou das missões: marcar ou somar aqui não muda nada. Use um evento, como \"cobrar:5\"" % nome)
	if x.has("marca"):
		memoria.valores[x.marca] = 1
	for nome in x.get("soma", {}):
		memoria.somar(nome, int(x.soma[nome]))
	if x.has("evento") and fazer.is_valid():
		fazer.call(x.evento)

func _ir(destino: String) -> void:
	var saltos := 0
	while destino != "fim":
		if not cena.nos.has(destino):
			_avisar("a fala '%s' não existe" % destino)
			break
		var proximo: Dictionary = cena.nos[destino]
		_efeitos(proximo)
		if not proximo.get("desvio", false):
			no = destino
			return
		var abertas := _abertas(proximo) # desvio não aparece na tela: segue a primeira opção que vale
		saltos += 1
		if abertas.is_empty() or saltos > 100: # sem o limite, o jogo congela aqui
			_avisar("%s: %s" % [destino, "desvios em círculo" if abertas else "nenhum desvio serve"])
			break
		_efeitos(abertas[0])
		destino = abertas[0].get("vai", "")
	no = ""
	memoria.somar("falou:%s" % cena.get("id", "")) # defeito ou não, toda conversa termina

## Traduz e só depois troca {engrenagem} pelo número: cada idioma põe o número onde precisa.
func _texto(chave: String, original: String) -> String:
	var saida := _traduzir("%s.%s" % [cena.get("id", ""), chave], original)
	for m in RegEx.create_from_string("\\{([^{}]+)\\}").search_all(saida):
		saida = saida.replace(m.get_string(), str(memoria.ler(m.get_string(1))))
	return saida

func _traduzir(chave: String, original: String) -> String:
	var saida := tr(chave) # sem tradução, tr() devolve a própria chave
	return original if saida == chave else saida

func _avisar(mensagem: String) -> void:
	defeitos.append(mensagem)
	push_warning("conversa %s: %s" % [cena.get("id", "?"), mensagem])
# fim: conversa
