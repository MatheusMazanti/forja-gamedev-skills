extends Node
## Faz o papel do BillingClient do plugin no teste: mesmos sinais, métodos e campos. Perde resposta e deixa compra pendente.

signal connected
@warning_ignore("unused_signal")
signal disconnected
signal connect_error(response_code: int, debug_message: String)
signal query_product_details_response(response: Dictionary)
signal query_purchases_response(response: Dictionary)
signal on_purchase_updated(response: Dictionary)
signal consume_purchase_response(response: Dictionary)
signal acknowledge_purchase_response(response: Dictionary)

var nuvem: Dictionary # token -> compra; é o que sobra quando o jogo fecha
var perder: Array[String] = []
var chamadas: Array[String] = []
var pendente := false
var resposta := 0
var quantidade := 1
var atraso := 0.0 # s que a resposta da consulta leva para voltar
var consultas := 0
var consultados := {}

func _init(conta_da_google: Dictionary) -> void:
	nuvem = conta_da_google

func start_connection() -> void:
	(connect_error.emit.bind(2, "sem rede") if _perde("conectar") else connected.emit).call_deferred()

func is_ready() -> bool:
	return true

func set_obfuscated_account_id(conta: String) -> void:
	chamadas.append("conta " + conta)

func query_product_details(lista: PackedStringArray, tipo: int) -> void:
	var saida := []
	for p in lista:
		consultados[p] = true
		@warning_ignore("incompatible_ternary") # o que não existe vem null, como no plugin
		saida.append({"product_id": p, "one_time_purchase_offer_details_list": [{"formatted_price": "R$ 4,90"}] if tipo == 0 else null,
			"subscription_offer_details": null if tipo == 0 else [{"base_plan_id": "mensal", "offer_id": null, "pricing_phases": [{"formatted_price": "Grátis"}, {"formatted_price": "R$ 9,90"}]}]})
	query_product_details_response.emit.call_deferred({"response_code": 0, "product_details": saida})

func query_purchases(tipo: int, _suspensas := false) -> void:
	consultas += 1
	if _perde("consultar"):
		query_purchases_response.emit.call_deferred({"response_code": 12, "debug_message": "sem rede"})
		return
	var lista := {"response_code": 0, "purchases": nuvem.values().filter(func(c: Dictionary) -> bool: return c.tipo == tipo).map(func(c: Dictionary) -> Dictionary: return c.duplicate())}
	if atraso > 0.0:
		await get_tree().create_timer(atraso).timeout # a lista é a de quando a loja recebeu o pedido
	query_purchases_response.emit.call_deferred(lista)

func purchase(produto: String, _opcao := "", _oferta := "", _personalizada := false) -> Dictionary:
	return _abrir(produto, 0)

func purchase_subscription(produto: String, plano: String, _oferta := "", _personalizada := false) -> Dictionary:
	return _abrir(produto, 1) if plano == "mensal" else {"response_code": 5}

func _abrir(produto: String, tipo: int) -> Dictionary:
	if not consultados.has(produto):
		return {"response_code": 5, "debug_message": "consulte os produtos antes"}
	if nuvem.values().any(func(c: Dictionary) -> bool: return c.product_ids[0] == produto):
		on_purchase_updated.emit.call_deferred({"response_code": 7})
	elif resposta != 0:
		on_purchase_updated.emit.call_deferred({"response_code": resposta})
	else:
		var token := "tk%d" % randi()
		nuvem[token] = {"purchase_token": token, "product_ids": [produto], "purchase_state": 2 if pendente else 1, "is_acknowledged": false, "quantity": quantidade, "tipo": tipo}
		on_purchase_updated.emit.call_deferred({"response_code": 0, "purchases": [nuvem[token].duplicate()]})
	return {"response_code": 0}

func consume_purchase(token: String) -> void:
	chamadas.append("consumir")
	if _perde("consumir"):
		consume_purchase_response.emit.call_deferred({"response_code": 12, "token": token})
		return
	var tinha := nuvem.erase(token)
	consume_purchase_response.emit.call_deferred({"response_code": 0 if tinha else 8, "token": token}) # 8: o servidor já consumiu

func acknowledge_purchase(token: String) -> void:
	chamadas.append("reconhecer")
	nuvem[token].is_acknowledged = true
	acknowledge_purchase_response.emit.call_deferred({"response_code": 0, "token": token})

func _perde(o_que: String) -> bool:
	var i := perder.find(o_que)
	if i >= 0:
		perder.remove_at(i)
	return i >= 0
