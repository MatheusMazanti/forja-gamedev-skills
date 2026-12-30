# Compra no app com Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`, contra um `BillingClient` de mentira que perde resposta, deixa compra pendente, repete e devolve item. Os sinais, os métodos e os argumentos dele foram comparados, um a um, com o `BillingClient.gd` do plugin 3.3.0, em 30/12/2026. Nada rodou em um Android nem na loja de verdade: confirme com uma compra de teste.

## Preparar

| Loja | Plugin | Cuidado |
|---|---|---|
| Google Play | [godot-google-play-billing](https://github.com/godot-sdk-integrations/godot-google-play-billing) **3.3.0**, com a Billing Library 9.1.0, do Godot 4.2 em diante | ligue em *Project > Project Settings > Plugins* e marque `gradle/use_gradle_build` na exportação de Android. Versão 2 ou mais velha já não entra na loja |
| App Store | [GodotApplePlugins](https://github.com/migueldeicaza/GodotApplePlugins), com StoreKit 2, a partir do iOS 17 | é da comunidade. O [plugin oficial de iOS](https://github.com/godot-sdk-integrations/godot-ios-plugins) ainda usa a API antiga, obsoleta desde o iOS 18 |

Repositórios lidos em 30/12/2026.

## A loja (testada em `demo/teste.gd`)

Copie [demo/loja.gd](../demo/loja.gd) para um autoload. Ela cuida da conexão, dos preços, da compra, da volta ao jogo e da nova tentativa, e diz ao botão em que estado ele está:

```gdscript demo/loja.gd#loja
extends Node
## A loja do jogo, em cima do BillingClient do plugin GodotGooglePlayBilling 3.3. Ponha em um autoload: compra chega a qualquer hora.

signal mudou(produto: String, estado: int) # para os botões. De COMPRADO para LIVRE: a loja devolveu o dinheiro, tire o item
signal avisar(texto: String)

enum Estado { LIVRE, ABRINDO, ESPERANDO_PAGAMENTO, ENTREGANDO, COMPRADO }
enum Entrega { FALHOU, ENTREGUE, DE_OUTRA_CONTA } # entregar() também pode devolver false e true, que valem como os dois primeiros
enum Tipo { CONSUMIVEL, PERMANENTE, ASSINATURA }
# Os números do BillingClient do plugin, repetidos para a loja rodar em teste, sem o Android.
const OK_LOJA := 0
const CANCELOU := 1
const JA_TEM := 7
const NAO_TEM := 8
const PAGA := 1 # PurchaseState.PURCHASED. PENDING é 2
const AVULSO := 0 # ProductType.INAPP
const RECORRENTE := 1 # ProductType.SUBS

var produtos := {} # {"gemas_100": Tipo.CONSUMIVEL, "sem_anuncio": Tipo.PERMANENTE, "vip": Tipo.ASSINATURA}
var planos := {} # {"vip": "mensal"}, o plano básico criado no Play Console
var estados := {}
var precos := {} # o texto que a loja manda, já na moeda da pessoa
var espera := 2.0 # s até tentar de novo; dobra a cada falha
var teto := 60.0 # s, a espera mais longa

var _cliente: Node
var _entregar: Callable
var _tratando := {}
var _confirmando := {}
var _marcadas := {} # o que já tem hora para tentar de novo
var _alheias := {} # compras de outra conta, já explicadas na tela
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
			_alheias.clear()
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
		_tratar(compra)
	_fila.pop_front()
	if not _fila.is_empty():
		_cliente.query_purchases(_fila[0])
		return
	for p: String in produtos: # a loja respondeu as duas consultas, e não listou: foi reembolso ou assinatura vencida
		if estados[p] in [Estado.COMPRADO, Estado.ESPERANDO_PAGAMENTO] and not _vistos.has(p):
			_mudar(p, Estado.LIVRE)
	_ver_se_acabou()

func _tratar(compra: Dictionary) -> void:
	var token: String = compra.purchase_token
	var produto: String = compra.product_ids[0]
	for p: String in compra.product_ids:
		_vistos[p] = true # vale também para a que chegou pelo sinal: a resposta de uma consulta mais antiga ainda não a conhece
	if not produtos.has(produto):
		push_warning("a loja tem um produto que o jogo não conhece: %s" % produto) # não confirme: em 3 dias a Google devolve o dinheiro
		return
	if compra.purchase_state != PAGA:
		_mudar(produto, Estado.ESPERANDO_PAGAMENTO)
		return
	if _tratando.has(token): # a mesma compra chega pelo sinal e pela consulta
		return
	_tratando[token] = true
	if estados[produto] != Estado.COMPRADO: # conferir de novo o que a pessoa já tem não pode ligar o anúncio dela
		_mudar(produto, Estado.ENTREGANDO)
	var saida := int(await _entregar.call(compra))
	_tratando.erase(token)
	if saida == Entrega.FALHOU: # disco cheio ou servidor fora: a compra continua na loja, e a próxima consulta traz de novo
		_de_novo(buscar_compras)
		return
	if saida == Entrega.DE_OUTRA_CONTA: # a mesma conta da Google, com outra conta do jogo: não confirme nem insista
		_mudar(produto, Estado.LIVRE)
		if not _alheias.has(token):
			_alheias[token] = true
			avisar.emit("Esta compra é de outra conta do jogo. Entre com ela para usar.")
		return
	var consumivel: bool = produtos[produto] == Tipo.CONSUMIVEL
	if consumivel or not compra.is_acknowledged:
		_confirmando[token] = true
	if consumivel:
		_cliente.consume_purchase(token) # já confirma, e libera comprar de novo
	elif not compra.is_acknowledged:
		_cliente.acknowledge_purchase(token)
	_mudar(produto, Estado.LIVRE if consumivel else Estado.COMPRADO)
	_ver_se_acabou()

func _ao_confirmar(r: Dictionary) -> void:
	_confirmando.erase(r.token)
	if r.response_code in [OK_LOJA, NAO_TEM]: # 8: o servidor já consumiu
		_ver_se_acabou()
	else:
		_de_novo(buscar_compras) # a entrega já foi feita; a compra volta na consulta, e entregar() reconhece o token

func _ver_se_acabou() -> void: # tudo entregue e confirmado: a próxima falha volta a esperar pouco
	if _fila.is_empty() and _tratando.is_empty() and _confirmando.is_empty() and _marcadas.is_empty():
		_falhas = 0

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
	if _marcadas.has(o_que): # três compras presas pedem uma busca só: senão cada aparelho multiplica a carga do servidor que caiu
		return
	_marcadas[o_que] = true
	_falhas += 1
	await get_tree().create_timer(minf(espera * pow(2.0, _falhas - 1), teto), true, false, true).timeout # anda com o jogo em pausa
	_marcadas.erase(o_que)
	o_que.call()
```

`entregar` é a função que grava o crédito. Com ela separada, a mesma loja serve ao jogo com servidor e ao jogo sem.

**Para esconder anúncio, leia `loja.estados["sem_anuncio"] == Loja.Estado.COMPRADO`.** Quem já comprou fica em `COMPRADO` mesmo com a loja ou o servidor fora do ar, e só sai no reembolso ou quando a assinatura vence.

## Sem servidor: a carteira no aparelho (testada em `demo/teste.gd`)

[demo/carteira.gd](../demo/carteira.gd) guarda o crédito e o id da compra no mesmo arquivo:

```gdscript demo/carteira.gd#carteira
extends RefCounted
## Para jogo sem servidor: o crédito e o token da compra vão juntos para o disco, antes de a loja ser avisada.

var dados := {"gemas": 0.0, "compras": {}} # token -> produto
var caminho: String
var gravar: Callable # Salvar.gravar, de save-system: func(caminho, dados) -> Error
var valem: Dictionary # {"gemas_100": 100.0}; o que não dá gema fica em 0

func _init(onde: String, como_gravar: Callable, quanto_vale: Dictionary) -> void:
	caminho = onde
	gravar = como_gravar
	valem = quanto_vale

func entregar(compra: Dictionary) -> bool:
	if dados.compras.has(compra.purchase_token):
		return true # já creditada: faltou só confirmar na loja
	var antes := dados.duplicate(true)
	dados.compras[compra.purchase_token] = compra.product_ids[0]
	for produto: String in compra.product_ids:
		dados.gemas += valem.get(produto, 0.0) * compra.get("quantity", 1)
	for i in 2: # save-system guarda o arquivo anterior como cópia: grave duas vezes, para a cópia também conhecer a compra
		if gravar.call(caminho, dados) != OK:
			dados = antes
			return false
	return true

func tem(produto: String) -> bool: # só para permanente e assinatura
	return produto in dados.compras.values()

func devolvida(produto: String) -> void: # ligue ao sinal mudou, quando o produto vira LIVRE
	if valem.has(produto): # consumível: apagar o id deixaria a mesma compra creditar outra vez
		return
	for token: String in dados.compras.keys():
		if dados.compras[token] == produto:
			dados.compras.erase(token)
	gravar.call(caminho, dados)
```

O teste fecha o jogo entre gravar e confirmar, abre a cópia de segurança e enche o disco. Em todos, o saldo termina certo e a compra não fica presa.

## Ligar no autoload

Não executado aqui; confirme na sua versão (o `BillingClient` só existe com o plugin instalado):

```gdscript
extends Node # autoload "Compras"

const Loja := preload("res://loja/loja.gd")
const Carteira := preload("res://loja/carteira.gd")
var loja := Loja.new()
var carteira := Carteira.new("user://carteira.json", Salvar.gravar, {"gemas_100": 100.0})

func _ready() -> void:
	var save := Salvar.ler("user://carteira.json") # Salvar é o de save-system
	if save.estado == Salvar.Estado.PRONTO:
		carteira.dados = save.dados
	loja.produtos = {"gemas_100": Loja.Tipo.CONSUMIVEL, "sem_anuncio": Loja.Tipo.PERMANENTE}
	loja.mudou.connect(_ao_mudar)
	add_child(loja)
	loja.iniciar(BillingClient.new(), carteira.entregar, "", ["sem_anuncio"].filter(carteira.tem))

func _ao_mudar(produto: String, estado: int) -> void:
	if estado == Loja.Estado.LIVRE and carteira.tem(produto):
		carteira.devolvida(produto) # reembolso: tira o item também do save
```

## Com servidor (testado em `demo/teste.gd`, contra um servidor HTTP de mentira)

Troque `carteira.entregar` pelo `entregar` de [demo/servidor.gd](../demo/servidor.gd), na mesma pasta de `loja.gd` e com o nó na árvore. As rotas estão em [servidor.md](servidor.md):

```gdscript demo/servidor.gd#servidor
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
```

A conta que vai no terceiro argumento de `iniciar` é o UUID do jogo, o mesmo que o servidor tem na sessão. Compra de outra conta (`minha: false`) não vira item aqui: a loja explica na tela e não insiste.

## No iPhone

A regra é a mesma, e só mudam os nomes (lidos no código do plugin, não executado aqui):

| Google, no `loja.gd` | StoreKit 2, no `StoreKitManager` |
|---|---|
| `start_connection()` e `query_purchases()` | `start()`: já entrega o que ficou sem terminar. Crie na abertura do jogo, e não na tela da loja |
| `on_purchase_updated` | `purchase_completed` para a compra feita ali, e `transaction_updated` para o resto |
| `purchase_token` | `str(transaction.transaction_id)`; no servidor, `"apple:" + id` |
| `consume_purchase()` e `acknowledge_purchase()` | `transaction.finish()`, só depois de `entregar()` devolver `true` |
| compra pendente | `purchase_completed` com `PURCHASE_PENDING`; a transação chega depois |
| compra que sumiu da consulta, por reembolso | `transaction_updated` com `transaction.revocation_date > 0`. **Olhe isso antes de tudo:** não chame `entregar()`, tire o permanente e termine com `finish()`. Sem essa linha, a compra devolvida é entregue outra vez |
| `set_obfuscated_account_id()` | a opção `StoreProductPurchaseOption.app_account_token(uuid)` na compra: precisa ser um UUID |
| nada | botão **Restaurar compras**, com `restore_purchases()`: pede a senha, então só no toque |

`fetch_current_entitlements()` manda cada item também por `transaction_updated`: sem entrega única, abrir a loja credita de novo. Consumível já terminado não aparece ali.

## Conferir no aparelho

1. Compre com o cartão de teste e force a parada do jogo assim que a tela da Google fechar. Abra: as gemas estão lá, uma vez.
2. Compre com o cartão lento que aprova. Feche o jogo, espere uns minutos e abra.
3. Compre com o cartão lento que recusa: o botão volta, e nada foi creditado.
4. Modo avião, com "sem anúncios" já comprado: o jogo abre sem anúncio.
5. No iPhone, com o arquivo `.storekit`, devolva o permanente pelo gerenciador de transações do Xcode: o item sai, e não volta ao abrir o jogo de novo.
6. Compre o mesmo consumível duas vezes seguidas. Se a segunda diz "você já tem este item", o consumo não está acontecendo.

## Só no Godot

- **No editor a loja nunca conecta.** O plugin só existe no Android: `purchase()` devolve um dicionário vazio. `loja.gd` trata isso e solta o botão.
- **`BillingClient` é um `Node`.** Fora da árvore, ele vaza ao fechar. `iniciar()` o adota.
- **`query_purchases_response` não diz se respondeu avulso ou assinatura.** Pergunte um de cada vez, senão a segunda resposta apaga a primeira.
- **O exemplo do plugin credita na resposta do consumo.** Se ela se perde, a compra já foi consumida e ninguém credita. Grave antes, consuma depois.
- **`purchase()` antes de `query_product_details()`** devolve erro 5.
- **O dicionário da compra não traz a conta.** Ela está dentro de `original_json`; no servidor, vem da consulta.
- **Preço da assinatura:** a primeira fase pode ser "Grátis", do período de teste. Mostre o preço cheio e diga quando ele começa.
