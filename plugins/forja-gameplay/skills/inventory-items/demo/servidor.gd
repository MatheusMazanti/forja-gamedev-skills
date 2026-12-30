# trecho: servidor
extends Node
## O mesmo nó, no mesmo caminho, no servidor e em cada cliente. O cliente manda a intenção; só o servidor mexe nas bolsas.

signal respondeu(seq: int, motivo: String, mudou: Dictionary) # seq 0: outra pessoa mexeu em uma bolsa que esta também vê

var bolsas := {} # só no servidor: { "mochila:12": Bolsa, "bau:1": Bolsa }
## As duas são func(quem: int, nome: String) -> bool, e não são a mesma pergunta.
var ve: Callable # a tela dele mostra esta bolsa? A mochila dele, o baú aberto e a loja
var mexe: Callable # pode tirar e pôr de graça? A mochila dele e o baú aberto. A loja, nunca: mover() não cobra
var _vistos := {}
var _seq := 0

func _ready() -> void:
	multiplayer.peer_disconnected.connect(func(quem: int) -> void: _vistos.erase(quem))

## Na tela, de quem entrou e de quem hospeda. item é o uid, ou o id, que ela mostra naquela vaga.
func pedir(de: String, v: int, para: String, w: int, n: int, item: Variant) -> int:
	_seq += 1
	var seq := _seq
	(func() -> void: _pedido.rpc_id(1, seq, de, v, para, w, n, item)).call_deferred() # quem hospeda teria a resposta antes de saber o número do pedido
	return seq

@rpc("any_peer", "call_local", "reliable")
func _pedido(seq: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> void:
	var quem := multiplayer.get_remote_sender_id() # vem da conexão: nunca aceite o id de dentro do pedido
	if not multiplayer.is_server() or seq <= _vistos.get(quem, 0): # reenvio não faz de novo
		return
	_vistos[quem] = seq
	var motivo := _fazer(quem, de, v, para, w, n, item)
	var todos := multiplayer.get_peers() + PackedInt32Array([1]) # quem hospeda não está em get_peers()
	for outro in todos if motivo == "" else PackedInt32Array([quem]): # recusado também recebe: a tela dele estava velha
		var mudou := {}
		for nome in [de, para]:
			if bolsas.has(nome) and ve.call(outro, nome):
				mudou[nome] = bolsas[nome].vagas
		if outro == quem or mudou:
			_resposta.rpc_id(outro, seq if outro == quem else 0, motivo, mudou)

func _fazer(quem: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> String:
	for nome in [de, para]:
		if not bolsas.has(nome) or not mexe.call(quem, nome):
			return "alcance"
	var p: Dictionary = bolsas[de].ver(v)
	if not p or str(p.get("uid", p.id)) != str(item): # outra pessoa pegou antes
		return "mudou"
	return bolsas[de].mover(bolsas[de], v, bolsas[para], w, n)

@rpc("authority", "call_local", "reliable")
func _resposta(seq: int, motivo: String, mudou: Dictionary) -> void:
	respondeu.emit(seq, motivo, mudou)
# fim: servidor
