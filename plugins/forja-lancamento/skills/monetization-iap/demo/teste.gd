extends SceneTree
# mede: arquivo
# A loja e a carteira de verdade contra um BillingClient de mentira que perde resposta, deixa compra pendente e devolve item.
# O jogo "fecha" jogando fora a loja e a carteira: só sobram a nuvem da Google e o arquivo no disco.

const Loja := preload("res://demo/loja.gd")
const Carteira := preload("res://demo/carteira.gd")
const Falso := preload("res://demo/cliente_falso.gd")
const SAVE := "user://carteira.json"

var falhas: Array[String] = []
var nuvem := {}
var disco_cheio := false
var loja: Node
var carteira: RefCounted
var cliente: Node
var avisos: Array[String] = []

func gravar(caminho: String, dados: Dictionary) -> Error:
	if disco_cheio:
		return ERR_FILE_CANT_WRITE
	if FileAccess.file_exists(caminho):
		DirAccess.rename_absolute(caminho, caminho + ".bak")
	FileAccess.open(caminho, FileAccess.WRITE).store_string(JSON.stringify(dados))
	return OK

func abrir_jogo(arquivo := SAVE, entregar := Callable(), perder: Array[String] = []) -> void:
	if loja:
		loja.free()
	carteira = Carteira.new(SAVE, gravar, {"gemas_100": 100.0})
	if FileAccess.file_exists(arquivo):
		carteira.dados = JSON.parse_string(FileAccess.get_file_as_string(arquivo))
	loja = Loja.new()
	loja.produtos = {"gemas_100": Loja.Tipo.CONSUMIVEL, "sem_anuncio": Loja.Tipo.PERMANENTE, "vip": Loja.Tipo.ASSINATURA}
	loja.planos = {"vip": "mensal"}
	loja.espera = 0.02
	loja.avisar.connect(func(t: String) -> void: avisos.append(t))
	loja.mudou.connect(func(p: String, e: int) -> void: if e == Loja.Estado.LIVRE and carteira.tem(p): carteira.devolvida(p))
	cliente = Falso.new(nuvem)
	cliente.perder = perder
	root.add_child(loja)
	loja.iniciar(cliente, entregar if entregar.is_valid() else carteira.entregar, "k3f9", ["sem_anuncio", "vip"].filter(carteira.tem))
	await quadros()

func quadros(n := 12) -> void:
	for i in n:
		await process_frame

func ver(certo: bool, texto: String) -> void:
	if not certo:
		falhas.append(texto)

func _initialize() -> void:
	for f in [SAVE, SAVE + ".bak"]:
		DirAccess.remove_absolute(f)
	await abrir_jogo()
	var E: Dictionary = Loja.Estado
	ver(loja.precos.get("gemas_100") == "R$ 4,90" and loja.precos.get("vip") == "R$ 9,90", "o preço vem da loja, e o da assinatura é o cheio: %s" % loja.precos)
	ver("conta k3f9" in cliente.chamadas, "a conta do jogo não foi junto da compra")
	loja.comprar("gemas_100")
	loja.comprar("gemas_100") # toque duplo
	await quadros()
	ver(carteira.dados.gemas == 100 and nuvem.is_empty() and loja.estados.gemas_100 == E.LIVRE, "compra comum: %s gemas, nuvem %s" % [carteira.dados.gemas, nuvem])

	# A resposta do consumo se perde: a compra volta, e não pode creditar de novo.
	cliente.perder = ["consumir", "consultar"] as Array[String]
	loja.comprar("gemas_100")
	await create_timer(0.3).timeout
	ver(nuvem.is_empty() and carteira.dados.gemas == 200, "consumo sem resposta deveria tentar de novo sem creditar outra vez: %s gemas" % carteira.dados.gemas)

	# O jogo fecha depois de gravar e antes de confirmar.
	cliente.perder = ["consumir", "consultar", "consultar", "consultar", "consultar"] as Array[String]
	loja.comprar("gemas_100")
	await quadros(6)
	ver(nuvem.size() == 1 and carteira.dados.gemas == 300, "o teste não parou no meio da compra: %s" % nuvem)
	await abrir_jogo()
	ver(nuvem.is_empty() and carteira.dados.gemas == 300, "fechou no meio: %s gemas, nuvem %s" % [carteira.dados.gemas, nuvem])
	await abrir_jogo(SAVE + ".bak") # o arquivo principal se perdeu, e a loja já esqueceu a compra consumida
	ver(carteira.dados.gemas == 300, "a cópia de segurança não conhecia a compra: %s gemas" % carteira.dados.gemas)

	# Disco cheio: não credita, não confirma e tenta depois.
	disco_cheio = true
	loja.comprar("gemas_100")
	await quadros(6)
	ver(nuvem.size() == 1 and carteira.dados.gemas == 300, "confirmou na loja uma compra que não foi gravada")
	disco_cheio = false
	await create_timer(0.4).timeout
	ver(nuvem.is_empty() and carteira.dados.gemas == 400, "o disco voltou, e a compra não foi entregue: %s" % carteira.dados.gemas)

	# Pagamento em dinheiro, que cai com o jogo fechado.
	cliente.pendente = true
	loja.comprar("gemas_100")
	await quadros()
	ver(carteira.dados.gemas == 400 and loja.estados.gemas_100 == E.ESPERANDO_PAGAMENTO, "entregou compra pendente")
	for c: Dictionary in nuvem.values():
		c.purchase_state = 1
	await abrir_jogo()
	ver(carteira.dados.gemas == 500 and nuvem.is_empty(), "o pagamento que caiu com o jogo fechado não foi entregue")

	# Permanente e assinatura: reconhece, não consome, e só some quando a loja responde que não existe.
	cliente.chamadas.clear()
	loja.comprar("sem_anuncio")
	await quadros()
	loja.comprar("vip")
	await quadros()
	ver(loja.estados.sem_anuncio == E.COMPRADO and loja.estados.vip == E.COMPRADO and cliente.chamadas == ["reconhecer", "reconhecer"], "permanente e assinatura: %s" % [cliente.chamadas])
	var sem_rede: Array[String] = []
	for i in 40:
		sem_rede.append_array(["conectar", "consultar"])
	await abrir_jogo(SAVE, Callable(), sem_rede)
	ver(loja.estados.sem_anuncio == E.COMPRADO and cliente.chamadas.size() == 1, "abriu sem internet, e o jogo tirou o item comprado")
	cliente.perder = ["consultar", "consultar"] as Array[String]
	nuvem.erase(nuvem.keys()[0]) # reembolso do permanente
	loja.notification(Node.NOTIFICATION_APPLICATION_RESUMED)
	await quadros(3)
	ver(loja.estados.sem_anuncio == E.COMPRADO, "a rede falhou, e o jogo tirou o item comprado")
	await create_timer(0.5).timeout
	ver(loja.estados.sem_anuncio == E.LIVRE and not carteira.tem("sem_anuncio") and loja.estados.vip == E.COMPRADO, "o reembolso não chegou, ou levou a assinatura junto")

	# Cancelar e falhar soltam o botão. Só a falha mostra mensagem.
	cliente.resposta = 1
	loja.comprar("gemas_100")
	await quadros()
	ver(loja.estados.gemas_100 == E.LIVRE and avisos.is_empty(), "cancelar não é erro: %s" % [avisos])
	loja.comprar("gemas_100")
	cliente.on_purchase_updated.emit({"response_code": 0, "purchases": [nuvem.values()[0].duplicate()]}) # a assinatura, aprovada em outro aparelho
	await quadros()
	ver(loja.estados.gemas_100 == E.LIVRE, "outra compra chegou com a tela da loja aberta, e o botão ficou preso")
	cliente.resposta = 3
	loja.comprar("gemas_100")
	await quadros()
	ver(loja.estados.gemas_100 == E.LIVRE and avisos.size() == 1, "a falha da loja deveria soltar o botão e avisar")

	# Com servidor lento, a mesma compra chega pelo sinal e pela consulta.
	var pedidos := []
	await abrir_jogo(SAVE, func(c: Dictionary) -> bool:
		pedidos.append(c.purchase_token)
		await create_timer(0.1).timeout
		return true)
	pedidos.clear() # a assinatura também foi reenviada na abertura
	loja.comprar("gemas_100")
	await quadros(3)
	loja.buscar_compras()
	await create_timer(0.4).timeout
	ver(pedidos.filter(func(t: String) -> bool: return pedidos.count(t) > 1).is_empty(), "a mesma compra foi mandada duas vezes ao servidor: %s" % [pedidos])

	loja.free()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: a loja no Godot entrega uma vez, espera o pagamento e se recupera de rede, disco e jogo fechado")
	quit(1 if falhas else 0)
