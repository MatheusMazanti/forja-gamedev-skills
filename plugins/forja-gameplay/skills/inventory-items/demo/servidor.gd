# trecho: servidor
extends Node
## O mesmo nó, no mesmo caminho, no servidor e em cada cliente. O cliente manda a intenção; só o servidor mexe nas bolsas.

signal respondeu(seq: int, motivo: String, mudou: Dictionary)

var bolsas := {} # só no servidor: { "mochila:12": Bolsa, "bau:1": Bolsa }
var alcanca: Callable # func(quem: int, nome: String) -> bool: é dele, ou o baú está aberto e perto?
var _vistos := {}
var _seq := 0

func _ready() -> void:
	multiplayer.peer_disconnected.connect(func(quem: int) -> void: _vistos.erase(quem))

## No cliente. item é o uid, ou o id, que a tela mostra naquela vaga.
func pedir(de: String, v: int, para: String, w: int, n: int, item: Variant) -> int:
	_seq += 1
	_pedido.rpc_id(1, _seq, de, v, para, w, n, item)
	return _seq

@rpc("any_peer", "call_remote", "reliable")
func _pedido(seq: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> void:
	var quem := multiplayer.get_remote_sender_id() # vem da conexão: nunca aceite o id de dentro do pedido
	if not multiplayer.is_server() or seq <= _vistos.get(quem, 0): # reenvio não faz de novo
		return
	_vistos[quem] = seq
	var motivo := _fazer(quem, de, v, para, w, n, item)
	var mudou := {}
	for nome in [de, para]:
		if bolsas.has(nome) and alcanca.call(quem, nome):
			mudou[nome] = bolsas[nome].vagas # recusado também recebe: a tela dele estava velha
	_resposta.rpc_id(quem, seq, motivo, mudou)

func _fazer(quem: int, de: String, v: int, para: String, w: int, n: int, item: Variant) -> String:
	for nome in [de, para]:
		if not bolsas.has(nome) or not alcanca.call(quem, nome):
			return "alcance"
	var p: Dictionary = bolsas[de].ver(v)
	if not p or str(p.get("uid", p.id)) != str(item): # outra pessoa pegou antes
		return "mudou"
	return bolsas[de].mover(bolsas[de], v, bolsas[para], w, n)

@rpc("authority", "call_remote", "reliable")
func _resposta(seq: int, motivo: String, mudou: Dictionary) -> void:
	respondeu.emit(seq, motivo, mudou)
# fim: servidor
