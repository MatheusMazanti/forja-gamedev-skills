# Turn-based systems no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: 1.800 comandos sorteados com desfazer e refazer, save em arquivo JSON, a mesma partida da versão web e uma partida inteira na cena, com Tweens e a máquina em outra linha de execução.

Copie [demo/mesa.gd](../demo/mesa.gd) (as regras e a grade), [demo/maquina.gd](../demo/maquina.gd) (o adversário) e [demo/fila_da_tela.gd](../demo/fila_da_tela.gd). Os três têm `class_name` e não usam nós. Precisam do Godot 4.3 ou mais novo, por causa de `get_or_add`.

Os dados são um `Dictionary` no formato que `node scripts/turnos.mjs --exemplo tatico` mostra. Ponha em um `.json` e carregue assim, porque o JSON do Godot devolve todo número como `float`:

```gdscript demo/teste.gd#carregar
func carregar(caminho: String) -> Dictionary:
	return Mesa.inteiros(JSON.parse_string(FileAccess.get_file_as_string(caminho)))
```

## Ligar na cena (testado em `demo/teste.gd`)

Um nó só chama `mesa.fazer()`. Cada boneco é um `Node2D` filho, com o id no nome. Copie este bloco, e não o arquivo `demo/partida.gd`, que tem três linhas só da bancada:

```gdscript demo/partida.gd#partida
extends Node2D
## Liga as regras à tela. Só este nó chama mesa.fazer(). Cada boneco é um Node2D filho, com o id no nome.
signal recusou(motivo: String) # "longe", "energia", "visao"...: a tela explica
signal acabou(lado: String)

const CASA := 64.0
@export var camada: TileMapLayer # o mapa desenhado; sem ele, quadrados de CASA pixels
var lados_da_maquina: Array[String] = ["rubro"]
var mesa: Mesa
var fila: FilaDaTela
var _tarefa := -1
var _resposta := {}

func comecar(dados: Dictionary, semente: int) -> void:
	mesa = Mesa.nova(dados, semente)
	fila = FilaDaTela.new(mesa.inicio, _tocar)
	fila.receber(mesa.fatos)
	_arrumar()

func _process(dt: float) -> void:
	if fila == null:
		return
	fila.quadro(dt)
	if fila.ocupada(): # a próxima jogada só sai depois da animação da anterior
		return
	if mesa.e.fim != "":
		fila = null
		acabou.emit(mesa.e.fim)
	elif mesa.lado_da_vez() in lados_da_maquina:
		if _tarefa < 0: # em outra linha de execução, porque pensar passa de um quadro; e em uma cópia, porque a tela ainda chama prever()
			var copia = mesa.copia()
			_tarefa = WorkerThreadPool.add_task(func() -> void: _resposta = Maquina.pensar(copia))
		elif WorkerThreadPool.is_task_completed(_tarefa):
			_largar()
			fila.receber(mesa.fazer(_resposta).fatos)

## O clique vira comando. Para acender as casas, use mesa.destinos(u).casas; para mostrar o golpe antes, mesa.prever(cmd).
func pedir(cmd: Dictionary) -> void:
	if fila == null or fila.ocupada() or mesa.lado_da_vez() in lados_da_maquina:
		return
	var r := mesa.fazer(cmd)
	fila.receber(r.fatos)
	if not r.ok:
		recusou.emit(r.motivo)

func desfazer() -> void:
	if fila and not fila.ocupada() and mesa.pode_desfazer():
		mesa.desfazer()
		fila.igualar(mesa.e.unidades)
		_arrumar()

func _lugar(casa: int) -> Vector2:
	var c := Vector2i(casa % mesa.grade.largura, casa / mesa.grade.largura)
	return camada.map_to_local(c) if camada else Vector2(c) * CASA

func _arrumar() -> void:
	for id in fila.visto:
		get_node(id).position = _lugar(fila.visto[id].em)
		get_node(id).visible = fila.visto[id].vida > 0

func _tocar(fato: Dictionary, _visto: Dictionary) -> float:
	if fato.has("casa"): # andou, ou foi empurrado
		create_tween().tween_property(get_node(fato.quem), "position", _lugar(fato.casa), 0.12)
		return 0.12
	match fato.tipo:
		"dano": # número, som e tremor entram aqui, com fato.n e fato.seguro
			create_tween().tween_property(get_node(fato.quem), "modulate", Color.WHITE, 0.3).from(Color.RED)
			return 0.3
		"caiu":
			get_node(fato.quem).hide()
	return 0.0

func _largar() -> void:
	WorkerThreadPool.wait_for_task_completion(_tarefa)
	_tarefa = -1

func _exit_tree() -> void: # trocar de cena com a máquina pensando
	if _tarefa >= 0:
		_largar()
```

Com o mapa em `TileMapLayer`, ligue-o em `camada`. No hexágono, deixe *Tile Layout* em `Stacked` e *Tile Offset Axis* em horizontal, que são o padrão: a grade daqui tem as linhas ímpares meia casa para a direita, igual a ele. Do clique para a casa: `camada.local_to_map(camada.get_local_mouse_position())` dá coluna e linha, e a casa é `linha * largura + coluna`, se as duas estão dentro do mapa.

| Para | Use |
|---|---|
| acender onde dá para andar | `mesa.destinos(u).casas` |
| desenhar o caminho | `Mesa.Grade.caminho(mesa.destinos(u).veio, casa)` |
| área que o inimigo alcança | `mesa.ameaca(inimigo)` |
| "70%, 2 a 4, derruba 47%" | `mesa.prever(cmd)` → `{"b1": {"chance", "min", "max", "cai"}}` |
| barra de ordem | `mesa.ordem(8)` |
| botões da reação | `mesa.e.espera.opcoes`, e responda com `{"tipo": "responder", "quem", "reacao"}` (`""` recusa) |

## O miolo (testado em `demo/teste.gd`)

Só estas funções escrevem no estado. Leia antes de mudar uma regra:

```gdscript demo/mesa.gd#miolo
## O único lugar que escreve no estado. Guarda o valor antigo: desfazer é ler o diário de trás para frente. Lista não leva append(): troque por outra.
func mudar(alvo: Dictionary, campo: String, valor: Variant) -> void:
	if not alvo.has(campo):
		erro = "campo que não existe: %s" % campo
		return
	diario.append([alvo, campo, alvo[campo]])
	alvo[campo] = valor

static func voltar(um_diario: Array) -> void:
	for i in range(um_diario.size() - 1, -1, -1):
		um_diario[i][0][um_diario[i][1]] = um_diario[i][2]

## O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior: nada muda sem a tela saber.
func fato(tipo: String, extra := {}) -> void:
	if explorar:
		return
	var muda := {}
	for k in range(contados, diario.size()):
		var alvo: Dictionary = diario[k][0]
		if alvo.has("lado"):
			muda.get_or_add(alvo.id, {})[diario[k][1]] = alvo[diario[k][1]]
	contados = diario.size()
	fatos.append({"tipo": tipo, "muda": muda}.merged(extra))

## Confere, aplica e devolve os fatos. Um erro no meio devolve o estado de antes.
func fazer(cmd: Dictionary) -> Dictionary:
	var motivo := validar(cmd)
	if motivo != "":
		return {"ok": false, "motivo": motivo, "fatos": []}
	limpar()
	call("cmd_" + cmd.tipo, cmd)
	resolver()
	if erro != "": # em GDScript não há exceção: quem achou o defeito anotou, e a jogada volta aqui
		voltar(diario)
		return {"ok": false, "motivo": "erro: " + erro, "fatos": []}
	if diario.slice(contados).any(func(x): return x[0].has("lado")):
		fato("ajuste") # efeito novo que mudou um boneco e esqueceu de avisar
	historico.append({"cmd": cmd, "diario": diario, "revelou": revelou})
	return {"ok": true, "motivo": "", "fatos": fatos}

func desfazer() -> Dictionary:
	if historico.is_empty():
		return {}
	var h: Dictionary = historico.pop_back()
	voltar(h.diario)
	return h.cmd

## Para o jogador: só volta o que não sorteou, não comprou carta e não passou a vez. Senão, desfazer vira espiar.
func pode_desfazer() -> bool:
	return not historico.is_empty() and not historico[-1].revelou

## A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta.
func empilhar(efeitos: Array) -> void:
	efeitos.reverse() # o primeiro da lista fica em cima
	mudar(e, "pilha", e.pilha + efeitos)

func resolver() -> void:
	var n := 0
	while e.fim == "" and e.espera.is_empty() and erro == "":
		if e.pilha.is_empty():
			if e.vez:
				return
			empilhar([{"tipo": "proximaVez"}]) # ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
		n += 1
		var x: Dictionary = e.pilha[-1]
		mudar(e, "pilha", e.pilha.slice(0, -1))
		if n > 500:
			erro = "laço de efeitos: %s" % x.tipo
		elif not has_method("ef_" + x.tipo):
			erro = "efeito que não existe: %s" % x.tipo
		else:
			call("ef_" + x.tipo, x)
```

GDScript não tem exceção. Quem acha um defeito nos dados preenche `erro`, e a jogada inteira volta com o motivo `erro: ...`. Mostre-o com `push_error`: não é culpa do jogador.

## Um efeito novo (testado em `demo/teste.gd`)

Quase tudo cabe nos dados. Quando não couber, acrescente uma função `ef_` com o nome do efeito. A prévia, o desfazer, a máquina e o save já contam com ela:

```gdscript demo/mesa.gd#empurrar
## Empurra o alvo n casas para longe de quem bateu de perto. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
func ef_empurrar(x: Dictionary) -> void:
	var alvo := vivo(x.em)
	if not alvo: # o golpe que veio antes já derrubou
		return
	var de := grade.eixo(e.unidades[x.de].em)
	var em := grade.eixo(alvo.em)
	for i in range(1, x.n + 1):
		var p := em + (em - de) * i
		var casa := grade.casa(p.x, p.y)
		if not grade.livre(p.x, p.y) or vivos().any(func(u): return u.em == casa):
			empilhar([{"tipo": "dano", "em": x.em, "n": 2}]) # o dano é outro efeito: a morte, a vez e o fim já estão lá
			return
		mudar(alvo, "em", casa)
		fato("empurrado", {"quem": x.em, "casa": casa})
```

## Salvar e repetir

Grave `{"versao", "semente", "comandos", "contas", "estado"}`: a cada comando aceito, acrescente o comando e `mesa.resumo()`. Para abrir, `mesa = Mesa.new(dados, Mesa.inteiros(lido.estado))`, `fila.igualar(mesa.e.unidades)` e `_arrumar()`. `Mesa.repetir(dados, registro)` diz em que comando a partida se perdeu, ou -1. O arquivo em si é com a `save-system`.

## Só no Godot

- **`JSON.stringify` põe as chaves em ordem alfabética** se você não passar `sort_keys` falso. A ordem dos campos e dos bonecos faz parte do estado, e a partida aberta segue outro caminho.
- **`sort_custom` não é estável** ([Array.xml do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/Array.xml), aberto em 30/12/2026). Empate sem critério muda de ordem sozinho.
- **`Array.shuffle()`, `randi()` e `pick_random()`** usam a sorte global. Uma partícula muda o baralho. Use `mesa.embaralhar`.
- **`lista[-1]` é o último, e não um erro.** Casa fora do mapa vale -1: sempre passe por `grade.livre()`.
- **Um `await tween.finished` entre duas regras** deixa meia jogada no estado se o nó sai da árvore. A regra termina antes, e só a tela espera.
