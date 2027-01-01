extends SceneTree
# mede: arquivo
# A loja e a carteira de verdade contra um BillingClient de mentira que perde resposta, deixa compra pendente e devolve item.
# O jogo "fecha" jogando fora a loja e a carteira: só sobram a nuvem da Google e o arquivo no disco.

const Loja := preload("res://demo/loja.gd")
const Carteira := preload("res://demo/carteira.gd")
const Falso := preload("res://demo/cliente_falso.gd")
const Servidor := preload("res://demo/servidor.gd")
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

## Espera a condição, e não o relógio. O limite só serve para o código errado reprovar, em vez de travar.
func ate(pronto: Callable) -> void:
	var limite := Time.get_ticks_msec() + 10000
	while not pronto.call() and Time.get_ticks_msec() < limite:
		await process_frame

func ver(certo: bool, texto: String) -> void:
	if not certo:
		falhas.append(texto)

func casos_soltos() -> void:
	var E: Dictionary = Loja.Estado
	nuvem.clear()
	await abrir_jogo()
	var antes: float = carteira.dados.gemas
	cliente.quantidade = 3
	loja.comprar("gemas_100")
	await quadros()
	ver(carteira.dados.gemas == antes + 300, "comprou 3 pacotes de uma vez e recebeu %s gemas" % (carteira.dados.gemas - antes))
	cliente.pendente = true
	loja.comprar("gemas_100")
	await quadros()
	nuvem.clear() # o boleto venceu
	loja.buscar_compras()
	await quadros()
	ver(loja.estados.gemas_100 == E.LIVRE, "o boleto venceu, e o botão ficou esperando para sempre")
	cliente.pendente = false
	nuvem["deoutro"] = {"purchase_token": "deoutro", "product_ids": ["sem_anuncio"], "purchase_state": 1, "is_acknowledged": true, "quantity": 1, "tipo": 0}
	nuvem["novo"] = {"purchase_token": "novo", "product_ids": ["produto_novo"], "purchase_state": 1, "is_acknowledged": false, "quantity": 1, "tipo": 0}
	cliente.chamadas.clear()
	loja.comprar("sem_anuncio") # a loja responde 7: comprado em outro aparelho
	await quadros()
	ver(loja.estados.sem_anuncio == E.COMPRADO and avisos.size() == 1, "a loja disse que a pessoa já tem, e o jogo não foi buscar")
	ver(cliente.chamadas.is_empty() and not loja.estados.has("produto_novo"), "confirmou um produto que o jogo não conhece")
	nuvem.clear()

	# A consulta saiu antes da compra, e a resposta dela chega depois.
	await abrir_jogo()
	cliente.atraso = 0.15
	loja.buscar_compras()
	loja.comprar("sem_anuncio")
	await create_timer(0.6).timeout
	ver(loja.estados.sem_anuncio == E.COMPRADO and carteira.tem("sem_anuncio"), "a lista pedida antes da compra tirou o item recém-comprado")

func com_servidor() -> void:
	var E: Dictionary = Loja.Estado
	var pedidos := [0]
	var resposta := [false]
	var entregar := func(c: Dictionary) -> int:
		pedidos[0] += 1
		if resposta[0] and c.product_ids[0] == "gemas_100":
			nuvem.erase(c.purchase_token) # o servidor consome antes do jogo
		return resposta[0]
	# Servidor fora do ar, com três compras à espera.
	nuvem.clear()
	for p: String in ["gemas_100", "sem_anuncio", "vip"]:
		nuvem[p] = {"purchase_token": p, "product_ids": [p], "purchase_state": 1, "is_acknowledged": p == "sem_anuncio", "quantity": 1, "tipo": 1 if p == "vip" else 0}
	carteira.dados.compras = {"sem_anuncio": "sem_anuncio"}
	gravar(SAVE, carteira.dados)
	await abrir_jogo(SAVE, entregar)
	var passou: Array[int] = []
	loja.mudou.connect(func(p: String, e: int) -> void: if p == "sem_anuncio": passou.append(e))
	loja.teto = 0.1
	await create_timer(1.0).timeout # com 0,1 s de espera cabem umas 11 buscas, de 3 pedidos cada
	ver(pedidos[0] >= 6 and pedidos[0] <= 45, "com o servidor fora, 3 compras fizeram %d pedidos em 10 esperas: as tentativas se multiplicam" % pedidos[0])
	ver(passou.is_empty() and loja.estados.sem_anuncio == E.COMPRADO, "o servidor caiu, e quem já tinha comprado voltou a ver anúncio: %s" % [passou])
	# O servidor volta. A espera precisa voltar ao começo.
	resposta[0] = true
	loja.teto = 60.0
	await create_timer(0.8).timeout
	ver(loja.estados.vip == E.COMPRADO and loja.estados.gemas_100 == E.LIVRE and nuvem.vip.is_acknowledged, "o servidor voltou, e a compra não foi entregue")
	resposta[0] = false
	loja.comprar("gemas_100")
	await quadros(2)
	resposta[0] = true
	await create_timer(0.25).timeout
	ver(nuvem.size() == 2 and loja.estados.gemas_100 == E.LIVRE, "depois de dar certo, uma falha nova esperou como se fosse a décima")
	# Uma busca que falha para duas compras marca uma busca nova só. Com a espera longa, a segunda não cai no mesmo quadro da primeira.
	resposta[0] = false
	loja.espera = 0.3
	var antes: int = cliente.consultas
	loja.buscar_compras()
	await create_timer(0.75, true, false, true).timeout # a nova vem em 0,3 s; outra, se houvesse, em 0,6 s
	ver(cliente.consultas == antes + 4, "uma busca que falhou marcou %d: as tentativas se multiplicam" % ((cliente.consultas - antes) / 2 - 1))
	await create_timer(0.75, true, false, true).timeout # a seguinte vem em 0,9 s, e a depois dela, em 2,1 s
	ver(cliente.consultas == antes + 6, "a espera não dobrou a cada falha: %d buscas em 1,5 s" % ((cliente.consultas - antes) / 2))
	resposta[0] = true
	await abrir_jogo(SAVE, entregar)
	var consultas: int = cliente.consultas
	for i in 8:
		loja.comprar("gemas_100")
		await quadros(6)
	ver(cliente.consultas == consultas, "o servidor já tinha consumido, e o jogo tratou como falha")

	# A resposta de verdade, por HTTP.
	var tcp := TCPServer.new()
	tcp.listen(0, "127.0.0.1")
	var saidas := ["200 OK|{\"estado\":\"confirmada\",\"minha\":true}", "200 OK|{\"estado\":\"confirmada\",\"minha\":false}", "200 OK|{\"estado\":\"sem_dono\",\"minha\":true}", "200 OK|<html>", "500 Erro|{\"estado\":\"confirmada\"}"]
	var recebidos: Array[String] = []
	var conversas: Array[StreamPeerTCP] = []
	var atender := func() -> void:
		if tcp.is_connection_available():
			conversas.append(tcp.take_connection())
		for c: StreamPeerTCP in conversas.duplicate():
			c.poll()
			var n := c.get_available_bytes()
			if n > 0:
				recebidos.append(c.get_utf8_string(n))
				if recebidos[-1].ends_with("}"):
					var partes: PackedStringArray = saidas.pop_front().split("|")
					c.put_data(("HTTP/1.1 %s\r\nContent-Length: %d\r\nConnection: close\r\n\r\n%s" % [partes[0], partes[1].length(), partes[1]]).to_utf8_buffer())
					conversas.erase(c)
	process_frame.connect(atender)
	var servidor := Servidor.new()
	servidor.endereco = "http://127.0.0.1:%d" % tcp.get_local_port()
	servidor.sessao = "s3ss40"
	servidor.assinaturas = ["vip"]
	root.add_child(servidor)
	var vieram := []
	for i in saidas.size():
		vieram.append(await servidor.entregar({"purchase_token": "tk%d" % i, "product_ids": ["vip" if i == 0 else "gemas_100"]}))
	var F: Dictionary = Loja.Entrega
	ver(vieram == [F.ENTREGUE, F.DE_OUTRA_CONTA, F.FALHOU, F.FALHOU, F.FALHOU], "o jogo leu errado a resposta do servidor: %s" % [vieram])
	var tudo := "".join(recebidos)
	ver("google_assinatura:tk0" in tudo and "\"google:tk1\"" in tudo and "Bearer s3ss40" in tudo, "o pedido ao servidor foi sem a chave ou sem a sessão")
	process_frame.disconnect(atender)
	servidor.queue_free()

	# Compra de outra conta do jogo: não vale aqui, não confirma e não repete.
	nuvem.clear()
	nuvem["dela"] = {"purchase_token": "dela", "product_ids": ["sem_anuncio"], "purchase_state": 1, "is_acknowledged": false, "quantity": 1, "tipo": 0}
	avisos.clear()
	DirAccess.remove_absolute(SAVE)
	await abrir_jogo(SAVE, func(_c: Dictionary) -> int: return F.DE_OUTRA_CONTA)
	loja.buscar_compras()
	await create_timer(0.2).timeout
	ver(loja.estados.sem_anuncio == E.LIVRE and not nuvem.dela.is_acknowledged and avisos.size() == 1 and cliente.consultas == 4, "a compra de outra conta apareceu como comprada, ou o jogo ficou insistindo: %s, %d consultas" % [avisos, cliente.consultas])
	loja.comprar("sem_anuncio")
	await quadros()
	ver(avisos.size() == 2, "tocou em comprar o que é de outra conta, e ninguém explicou")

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
	await ate(func() -> bool: return nuvem.is_empty())
	ver(nuvem.is_empty() and carteira.dados.gemas == 200, "consumo sem resposta deveria tentar de novo sem creditar outra vez: %s gemas" % carteira.dados.gemas)

	# O jogo fecha depois de gravar e antes de confirmar.
	cliente.perder = ["consumir"] as Array[String]
	loja.espera = 60.0 # a nova tentativa não chega antes de o jogo fechar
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
	await ate(func() -> bool: return nuvem.is_empty())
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
	var nas_perdidas := [] # o estado do item logo depois de cada resposta
	cliente.query_purchases_response.connect(func(_r: Dictionary) -> void: nas_perdidas.append(loja.estados.sem_anuncio))
	loja.notification(Node.NOTIFICATION_APPLICATION_RESUMED)
	await ate(func() -> bool: return nas_perdidas.size() >= 2)
	ver(nas_perdidas.slice(0, 2) == [E.COMPRADO, E.COMPRADO], "a rede falhou, e o jogo tirou o item comprado")
	await ate(func() -> bool: return not cliente.consultados.is_empty() and loja.estados.sem_anuncio == E.LIVRE) # reconectou, e a consulta passou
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

	# Com servidor lento, a mesma compra chega pelo sinal e pela consulta. Ele só responde quando o teste manda.
	var pedidos := []
	var responde := [false]
	await abrir_jogo(SAVE, func(c: Dictionary) -> bool:
		pedidos.append(c.purchase_token)
		while not responde[0]:
			await process_frame
		return true)
	pedidos.clear() # a assinatura também foi reenviada na abertura
	loja.comprar("gemas_100")
	await quadros(3)
	loja.buscar_compras()
	await quadros(3)
	responde[0] = true
	await quadros()
	ver(pedidos.filter(func(t: String) -> bool: return pedidos.count(t) > 1).is_empty(), "a mesma compra foi mandada duas vezes ao servidor: %s" % [pedidos])

	await casos_soltos()
	await com_servidor()

	loja.free()
	for f in falhas:
		print("FALHOU: ", f)
	if falhas.is_empty():
		print("OK: a loja no Godot entrega uma vez, espera o pagamento e se recupera de rede, disco e jogo fechado")
	quit(1 if falhas else 0)
