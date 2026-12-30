# trecho: servidor
extends Node
## entregar() do jogo com servidor: manda a chave da compra, e só aceita quando ele diz que gravou.

const Loja := preload("loja.gd")

var endereco := "" # "https://jogo.exemplo"
var sessao := ""
var assinaturas: Array[String] = [] # os ids que são assinatura: a chave deles é outra

func entregar(compra: Dictionary) -> int:
	var http := HTTPRequest.new()
	http.timeout = 15.0
	add_child(http)
	var chave: String = ("google_assinatura:" if compra.product_ids[0] in assinaturas else "google:") + compra.purchase_token
	var json := JSON.new()
	if http.request(endereco + "/compras", ["Content-Type: application/json", "Authorization: Bearer " + sessao], HTTPClient.METHOD_POST, JSON.stringify({"chave": chave})) == OK:
		var r: Array = await http.request_completed
		if r[0] == HTTPRequest.RESULT_SUCCESS and r[1] == 200:
			json.parse(r[3].get_string_from_utf8()) # página de erro do provedor não é JSON: data fica null
	http.queue_free()
	if not json.data is Dictionary:
		return Loja.Entrega.FALHOU # a compra continua na loja, e volta na próxima consulta
	if json.data.get("minha") == false:
		return Loja.Entrega.DE_OUTRA_CONTA
	return Loja.Entrega.ENTREGUE if json.data.get("estado") in ["entregue", "confirmada"] else Loja.Entrega.FALHOU
# fim: servidor
