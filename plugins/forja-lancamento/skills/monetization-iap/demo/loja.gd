# trecho: loja
extends Node
## A loja do jogo, em cima do BillingClient do plugin GodotGooglePlayBilling 3.3. Ponha em um autoload: compra chega a qualquer hora.

signal mudou(produto: String, estado: int) # para os botões. De COMPRADO para LIVRE: a loja devolveu o dinheiro, tire o item
signal avisar(texto: String)

enum Estado { LIVRE, ABRINDO, ESPERANDO_PAGAMENTO, ENTREGANDO, COMPRADO }
enum Tipo { CONSUMIVEL, PERMANENTE, ASSINATURA }
# Os números do BillingClient do plugin, repetidos para a loja rodar em teste, sem o Android.
const OK_LOJA := 0
const CANCELOU := 1
const JA_TEM := 7
const PAGA := 1 # PurchaseState.PURCHASED. PENDING é 2
const AVULSO := 0 # ProductType.INAPP
const RECORRENTE := 1 # ProductType.SUBS

var produtos := {} # {"gemas_100": Tipo.CONSUMIVEL, "sem_anuncio": Tipo.PERMANENTE, "vip": Tipo.ASSINATURA}
var planos := {} # {"vip": "mensal"}, o plano básico criado no Play Console
var estados := {}
var precos := {} # o texto que a loja manda, já na moeda da pessoa
var espera := 2.0 # s até tentar de novo; dobra a cada falha, até 60

var _cliente: Node
var _entregar: Callable
var _tratando := {}
var _fila: Array[int] = []
var _vistos := {}
var _abrindo := ""
var _falhas := 0

## entregar(compra) devolve true só depois de o crédito estar gravado, no disco ou no servidor. A mesma compra pode vir duas vezes.
## ja_tem: os permanentes que o save conhece. Sem isso, quem abre o jogo sem internet perde o que comprou.
func iniciar(cliente: Node, entregar: Callable, conta := "", ja_tem: Array = []) -> void:
	_cliente = cliente
	_entregar = entregar
	add_child(cliente)
	cliente.connected.connect(_ao_conectar)
	cliente.connect_error.connect(func(_codigo: int, _texto: String) -> void: _de_novo(cliente.start_connection))
	cliente.query_product_details_response.connect(_ao_receber_produtos)
	cliente.query_purchases_response.connect(_ao_receber_compras)
	cliente.on_purchase_updated.connect(_ao_comprar)
	cliente.consume_purchase_response.connect(_ao_confirmar)
	cliente.acknowledge_purchase_response.connect(_ao_confirmar)
	if conta != "":
		cliente.set_obfuscated_account_id(conta) # o id do jogo, nunca e-mail ou nome
	for p: String in produtos:
		estados[p] = Estado.COMPRADO if p in ja_tem else Estado.LIVRE
	cliente.start_connection()

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_APPLICATION_RESUMED and _cliente and _cliente.is_ready():
		buscar_compras() # pagou o boleto, usou código ou o responsável aprovou, com o jogo em segundo plano

func comprar(produto: String) -> void:
	if estados.get(produto) != Estado.LIVRE or _abrindo != "":
		return
	_abrindo = produto
	_mudar(produto, Estado.ABRINDO)
	var r: Dictionary = _cliente.purchase_subscription(produto, planos[produto]) if produtos[produto] == Tipo.ASSINATURA else _cliente.purchase(produto)
	if r.get("response_code", -1) != OK_LOJA: # fora do Android o plugin devolve {}; sem buscar os produtos antes, devolve 5
		_soltar_botao("A loja não abriu. Tente de novo.")

func buscar_compras() -> void:
	if _fila.is_empty(): # a resposta não diz o tipo pedido: uma consulta por vez
		_fila = [AVULSO, RECORRENTE]
		_vistos.clear()
		_cliente.query_purchases(_fila[0])

func _ao_conectar() -> void:
	_falhas = 0
	for tipo: int in [AVULSO, RECORRENTE]:
		var ids := PackedStringArray(produtos.keys().filter(func(p: String) -> bool: return (produtos[p] == Tipo.ASSINATURA) == (tipo == RECORRENTE)))
		if not ids.is_empty():
			_cliente.query_product_details(ids, tipo)
	buscar_compras()

func _ao_receber_produtos(r: Dictionary) -> void:
	for d: Dictionary in r.get("product_details", []):
		var avulsas: Variant = d.get("one_time_purchase_offer_details_list")
		if avulsas:
			precos[d.product_id] = avulsas[0].formatted_price
		else:
			for oferta: Dictionary in d.get("subscription_offer_details", []):
				if oferta.base_plan_id == planos.get(d.product_id) and not oferta.offer_id:
					precos[d.product_id] = oferta.pricing_phases[-1].formatted_price # a última fase é o preço cheio; as outras são teste e desconto
		mudou.emit(d.product_id, estados[d.product_id])

func _ao_comprar(r: Dictionary) -> void:
	match int(r.response_code):
		OK_LOJA:
			for compra: Dictionary in r.purchases:
				if _abrindo in compra.product_ids: # pode ser outra, paga agora em outro lugar
					_abrindo = ""
				_tratar(compra)
		JA_TEM:
			_soltar_botao("")
			buscar_compras() # comprada em outro aparelho, ou consumível que ficou sem consumir
		CANCELOU:
			_soltar_botao("")
		_:
			_soltar_botao("A compra não passou. Nada foi cobrado agora.")

func _ao_receber_compras(r: Dictionary) -> void:
	if r.response_code != OK_LOJA: # falha não é "não tem nada": não tire item de ninguém por causa da rede
		_fila.clear()
		_de_novo(buscar_compras)
		return
	for compra: Dictionary in r.purchases:
		for p: String in compra.product_ids:
			_vistos[p] = true
		_tratar(compra)
	_fila.pop_front()
	if not _fila.is_empty():
		_cliente.query_purchases(_fila[0])
		return
	for p: String in produtos: # a loja respondeu as duas consultas, e não listou: foi reembolso ou assinatura vencida
		if estados[p] in [Estado.COMPRADO, Estado.ESPERANDO_PAGAMENTO] and not _vistos.has(p):
			_mudar(p, Estado.LIVRE)

func _tratar(compra: Dictionary) -> void:
	var token: String = compra.purchase_token
	var produto: String = compra.product_ids[0]
	if not produtos.has(produto):
		push_warning("a loja tem um produto que o jogo não conhece: %s" % produto) # não confirme: em 3 dias a Google devolve o dinheiro
		return
	if compra.purchase_state != PAGA:
		_mudar(produto, Estado.ESPERANDO_PAGAMENTO)
		return
	if _tratando.has(token): # a mesma compra chega pelo sinal e pela consulta
		return
	_tratando[token] = true
	_mudar(produto, Estado.ENTREGANDO)
	var entregue: bool = await _entregar.call(compra)
	_tratando.erase(token)
	if not entregue: # disco cheio ou servidor fora: a compra continua na loja, e a próxima consulta traz de novo
		_de_novo(buscar_compras)
		return
	if produtos[produto] == Tipo.CONSUMIVEL:
		_cliente.consume_purchase(token) # já confirma, e libera comprar de novo
		_mudar(produto, Estado.LIVRE)
		return
	if not compra.is_acknowledged:
		_cliente.acknowledge_purchase(token)
	_mudar(produto, Estado.COMPRADO)

func _ao_confirmar(r: Dictionary) -> void:
	if r.response_code != OK_LOJA:
		_de_novo(buscar_compras) # a entrega já foi feita; a compra volta na consulta, e entregar() reconhece o token

func _soltar_botao(texto: String) -> void:
	var produto := _abrindo
	_abrindo = ""
	if produto != "":
		_mudar(produto, Estado.LIVRE)
	if texto != "":
		avisar.emit(texto)

func _mudar(produto: String, estado: Estado) -> void:
	if estados.get(produto) != estado:
		estados[produto] = estado
		mudou.emit(produto, estado)

func _de_novo(o_que: Callable) -> void:
	_falhas += 1
	await get_tree().create_timer(minf(espera * pow(2.0, _falhas - 1), 60.0), true, false, true).timeout # anda com o jogo em pausa
	o_que.call()
# fim: loja
