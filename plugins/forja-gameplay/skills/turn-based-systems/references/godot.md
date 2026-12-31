# Turn-based systems no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: 2.400 comandos sorteados com desfazer e refazer, save em arquivo JSON, a mesma partida da versão web, uma partida inteira na cena, com Tweens e a máquina em outra linha de execução, um jogo de cartas sem mapa, e inimigos que cumprem o que anunciaram.

**Cartas contra um inimigo só?** Não precisa deste motor: abra [cartas-contra-um.md](cartas-contra-um.md).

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
@export var velocidade := 1.0 # 3 no botão de acelerar
var lados_da_maquina: Array[String] = ["rubro"]
var mesa: Mesa
var fila: FilaDaTela
var _tarefa := -1
var _resposta := {}
var _tweens := {} # um por boneco e propriedade

func comecar(dados: Dictionary, semente: int) -> void:
	mesa = Mesa.nova(dados, semente)
	fila = FilaDaTela.new(mesa.inicio, _tocar)
	fila.receber(mesa.fatos)
	_arrumar()

func _process(dt: float) -> void:
	if fila == null:
		return
	fila.velocidade = velocidade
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
		fila.igualar(mesa.e)
		_arrumar()

func pular() -> void: # o resultado é o mesmo, sem esperar
	if fila:
		fila.pular()
		_arrumar()

func _lugar(casa: int) -> Vector2:
	@warning_ignore("integer_division") # a linha é a parte inteira
	var c := Vector2i(casa % mesa.grade.largura, casa / mesa.grade.largura)
	return camada.map_to_local(c) if camada else Vector2(c) * CASA

func _arrumar() -> void:
	for t: Tween in _tweens.values(): # senão, depois de pular ou desfazer, a animação velha ainda leva o boneco embora
		t.kill()
	_tweens.clear()
	for id in fila.visto:
		var n: Node2D = get_node(id)
		if mesa.grade != null: # em jogo de cartas, o lugar de cada um é o da sua cena
			n.position = _lugar(fila.visto[id].em)
		n.modulate = Color.WHITE
		n.visible = fila.visto[id].vida > 0

func _animar(id: String, propriedade: String, ate: Variant, segundos: float) -> float:
	if _tweens.has(id + propriedade):
		_tweens[id + propriedade].kill()
	var t := create_tween()
	t.tween_property(get_node(id), propriedade, ate, segundos / velocidade)
	_tweens[id + propriedade] = t
	return segundos

func _tocar(fato: Dictionary, _visto: Dictionary) -> float:
	if fato.has("casa"): # andou, ou foi empurrado
		return _animar(fato.quem, "position", _lugar(fato.casa), 0.12)
	match fato.tipo:
		"dano": # número, som e tremor entram aqui, com fato.n e fato.seguro
			get_node(fato.quem).modulate = Color.RED
			return _animar(fato.quem, "modulate", Color.WHITE, 0.3)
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

Sem mapa, em jogo de cartas ou RPG, ele não mexe na posição de ninguém. Com o mapa em `TileMapLayer`, ligue-o em `camada`. No hexágono, deixe *Tile Layout* em `Stacked` e *Tile Offset Axis* em horizontal, que são o padrão: a grade daqui tem as linhas ímpares meia casa para a direita, igual a ele. Do clique para a casa: `camada.local_to_map(camada.get_local_mouse_position())` dá coluna e linha, e a casa é `linha * largura + coluna`, se as duas estão dentro do mapa.

| Para | Use |
|---|---|
| acender onde dá para andar | `mesa.destinos(u).casas` |
| desenhar o caminho | `Mesa.Grade.caminho(mesa.destinos(u).veio, casa)` |
| área que o inimigo alcança | `mesa.ameaca(inimigo)` |
| "70%, 2 a 4, derruba 47%, pode aparar" | `mesa.prever(cmd)` → `{"b1": {"chance", "min", "max", "cai", "pergunta", "aproximado"}}`. Com `aproximado`, o erro chega a 3 pontos: escreva "cerca de" |
| desenhar a mão | `fila.visto.h1.mao` são números. A carta `n` é `fila.cartas[n]`, com `acao` e `custo` de agora; o texto dela está em `dados.acoes[acao]` |
| jogar a carta que muda outra | `{"tipo": "agir", "quem": "h1", "carta": 4, "alvo": "", "outra": 7}` |
| acelerar e pular | `velocidade = 3.0` e `pular()`, no nó |
| barra de ordem | `mesa.ordem(8)` |
| ícone da intenção, com a fila vazia | `mesa.anuncio("m1")` → `{"acao", "alvo", "bruto": {"h1": {"min", "max", ...}}, "previsto"}`. `bruto` é o número do ícone; `previsto`, a vida que sai mesmo. Durante a animação, só o nome: `fila.visto.m1.intencao` |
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

## O que a tela vai mostrar. "muda" leva todo campo de boneco que mudou desde o fato anterior, e "cartas", o das cópias de carta: nada muda sem a tela saber.
func fato(nome: String, extra := {}) -> void:
	if explorar:
		return
	var muda := {}
	var cartas := {}
	for k in range(contados, diario.size()):
		var alvo: Dictionary = diario[k][0]
		if alvo.has("lado"):
			muda.get_or_add(alvo.id, {})[diario[k][1]] = alvo[diario[k][1]]
		elif alvo.has("carta"):
			cartas.get_or_add(alvo.carta, {})[diario[k][1]] = alvo[diario[k][1]]
	contados = diario.size()
	fatos.append({"tipo": nome, "muda": muda, "cartas": cartas}.merged(extra))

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
	if diario.slice(contados).any(func(x): return not x[0].has("sorte")): # tudo menos o próprio estado
		fato("ajuste") # efeito novo que mudou um boneco ou uma carta e esqueceu de avisar
	historico.append({"cmd": cmd, "diario": diario, "revelou": revelou})
	return {"ok": true, "motivo": "", "fatos": fatos}

func desfazer() -> Dictionary:
	if historico.is_empty():
		return {}
	var h: Dictionary = historico.pop_back()
	voltar(h.diario)
	return h.cmd

## Para o jogador: só volta o que não sorteou, não comprou carta, não causou reação e não passou a vez. Senão, desfazer vira espiar.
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
		elif not x.has("de") or vivo(x.de): # quem cai no meio da própria ação não termina o resto dela
			call("ef_" + x.tipo, x)
```

GDScript não tem exceção. Quem acha um defeito nos dados preenche `erro`, e a jogada inteira volta com o motivo `erro: ...`. Mostre-o com `push_error`: não é culpa do jogador.

## A intenção do inimigo (testada em `demo/teste.gd`)

Dê um `plano` ao tipo do inimigo. `Maquina.pensar()` já devolve a jogada anunciada, então a cena não muda:

```gdscript demo/mesa.gd#intencao
## O inimigo que tem "plano" escolhe a próxima jogada no fim da vez dele e guarda a ação e o alvo. O número nunca é guardado: ele sai de anuncio(), com o jogo de agora.
func ef_planejar(x: Dictionary) -> void:
	var u := vivo(x.quem)
	if not u or not tipo(u).has("plano"):
		return
	var plano: Array = tipo(u).plano # roda em ordem; uma lista dentro dele é sorteio
	var jogada: Variant = plano[u.plano % plano.size()]
	var opcoes: Array = jogada if jogada is Array else [jogada]
	mudar(u, "plano", u.plano + 1)
	mudar(u, "intencao", opcoes[escolha(opcoes.map(func(_o): return 1))])
	mudar(u, "contra", mirar(u))
	fato("planejou", {"quem": x.quem, "acao": u.intencao, "alvo": u.contra})

## Contra quem vai a jogada anunciada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, ef_dano() chama de novo.
func mirar(u: Dictionary) -> String:
	var quer: String = dados.acoes[u.intencao].get("alvo", "inimigo")
	if quer == "aliado":
		var falta := func(y: Dictionary) -> int: return tipo(y).vida - y.vida
		return vivos().filter(func(y): return y.lado == u.lado).reduce(func(a, b): return b if falta.call(b) > falta.call(a) else a).id
	var lista := inimigos(u) if quer == "inimigo" else []
	return lista[escolha(lista.map(func(_y): return 1))].id if lista else ""

## O comando de quem anunciou e está na vez; {} se ninguém anunciou. Atordoado (mudar(u, "intencao", "")) ou sem poder agir, passa a vez.
func anunciado(quem: String = e.vez[0] if e.vez else "") -> Dictionary:
	if e.fim != "" or e.espera or quem == "" or not tipo(e.unidades[quem]).has("plano"):
		return {}
	var cmd := {"tipo": "agir", "quem": quem, "acao": e.unidades[quem].intencao, "alvo": e.unidades[quem].contra}
	return cmd if validar(cmd) == "" else {"tipo": "passar", "quem": quem}

## Para desenhar em cima do inimigo: {"acao", "alvo", "bruto", "previsto"}, os dois no formato de prever(). bruto.h1.max é o número do ícone; previsto.h1, a vida que sai mesmo, com o bloqueio de agora.
## É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato.
func anuncio(quem: String) -> Dictionary:
	var u := vivo(quem)
	if e.fim != "" or u.get("intencao", "") == "":
		return {}
	var m = copia()
	for k in 99: # até a vez dele, com todos passando
		if m.e.fim != "" or (not m.e.espera and m.e.vez.has(quem)):
			break
		m.fazer({"tipo": "responder", "quem": m.e.espera.quem, "reacao": ""} if m.e.espera else {"tipo": "passar", "quem": m.e.vez[0]})
	var cmd := {"tipo": "agir", "quem": quem, "acao": u.intencao, "alvo": u.contra}
	var previsto: Dictionary = m.prever(cmd)
	for y in m.inimigos(u): # a vida que sobra é para o golpe que mata não esconder os seguintes
		y.bloqueio = 0
		y.vida += 9999
	return {"acao": u.intencao, "alvo": u.contra, "bruto": m.prever(cmd), "previsto": previsto}
```

## Um efeito novo (testado em `demo/teste.gd`)

Quase tudo cabe nos dados. Quando não couber, acrescente uma função `ef_` com o nome do efeito. A prévia, o desfazer, a máquina e o save já contam com ela:

```gdscript demo/mesa.gd#empurrar
## Empurra o alvo n casas para longe de quem bateu. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
func ef_empurrar(x: Dictionary) -> void:
	var alvo := vivo(x.em)
	if not alvo: # o golpe que veio antes já derrubou
		return
	var rumo := grade.rumo(e.unidades[x.de].em, alvo.em)
	var em := grade.eixo(alvo.em)
	for i in range(1, x.n + 1):
		var p := em + rumo * i
		var casa := grade.casa(p.x, p.y)
		if not grade.livre(p.x, p.y) or vivos().any(func(u): return u.em == casa):
			empilhar([{"tipo": "dano", "em": x.em, "n": 2}]) # o dano é outro efeito: a morte, a vez e o fim já estão lá
			return
		mudar(alvo, "em", casa)
		fato("empurrado", {"quem": x.em, "casa": casa})
```

Uma carta que muda outra da mão, com `"alvo": "carta"` na ação:

```gdscript demo/mesa.gd#baratear
## Muda outra carta da mão, a que o comando trouxe em "outra". Cada cópia é um registro em e.copias: as outras iguais não mudam. Para melhorar, troque acao em vez de custo.
func ef_baratear(x: Dictionary) -> void:
	@warning_ignore("shadowed_variable") # copia() é a da mesa inteira
	var copia: Dictionary = e.copias[x.outra]
	mudar(copia, "custo", maxi(0, copia.custo - x.n))
	fato("barateou", {"quem": x.de, "carta": x.outra})
```

Defesa, altura e vantagem de arma entram nesta função, e em nenhuma outra:

```gdscript demo/mesa.gd#acerto
## O único lugar em que atacante, alvo e casa mexem no golpe. Defesa, altura e vantagem de arma entram aqui: a prévia e a máquina já contam com elas.
func acerto(a: Dictionary, t: Dictionary, x: Dictionary) -> Dictionary:
	var por := 100 # do dano, em porcentagem
	for nome in dados.estados:
		if a[nome] > 0:
			por = por * dados.estados[nome].get("forca", 100) / 100
		if t[nome] > 0:
			por = por * dados.estados[nome].get("sofre", 100) / 100
	return {"chance": maxi(0, x.chance - (grade.cobertura[t.em] if grade else 0)), "por": por}
```

## Salvar e repetir

Grave `{"versao", "semente", "comandos", "contas", "estado"}`: a cada comando aceito, acrescente o comando e `mesa.resumo()`. Para abrir, `mesa = Mesa.new(dados, Mesa.inteiros(lido.estado))`, `fila.igualar(mesa.e)` e `_arrumar()`. `Mesa.repetir(dados, registro)` diz em que comando a partida se perdeu, ou -1. O arquivo em si é com a `save-system`.

## Só no Godot

- **`JSON.stringify` põe as chaves em ordem alfabética** se você não passar `sort_keys` falso. A ordem dos campos e dos bonecos faz parte do estado, e a partida aberta segue outro caminho. O `salvar.gd` da `save-system` já passa.
- **`sort_custom` não é estável** ([Array.xml do 4.8](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/Array.xml), aberto em 30/12/2026). Empate sem critério muda de ordem sozinho.
- **`Array.shuffle()`, `randi()` e `pick_random()`** usam a sorte global. Uma partícula muda o baralho. Use `mesa.embaralhar`.
- **`lista[-1]` é o último, e não um erro.** Casa fora do mapa vale -1: sempre passe por `grade.livre()`.
- **Um `await tween.finished` entre duas regras** deixa meia jogada no estado se o nó sai da árvore. A regra termina antes, e só a tela espera.
