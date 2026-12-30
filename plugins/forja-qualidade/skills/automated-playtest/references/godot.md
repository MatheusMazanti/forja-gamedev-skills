# Automated playtest no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: em 6 partidas, o bot que procura vence todas, quem só anda e pula não vence nenhuma, e o plano se repete em uma partida nova.

## O que o jogo precisa ter

As regras ficam em um `RefCounted`, sem nó, e o jogo e o bot usam a mesma classe. A cena cria uma, chama `passo()` em `_physics_process` e desenha a posição. Com a regra dentro de um `CharacterBody2D`, não há como copiar o mundo e testar o futuro: aí o bot só pode reagir.

Dentro das regras não entra `randf()` global, `Time` nem `Input`: o sorteio é um `RandomNumberGenerator` em uma variável das regras, e a ação chega por parâmetro.

## As regras (testado em `demo/teste.gd`)

A chave fica para trás e no alto, e um raio liga e desliga no caminho:

```gdscript demo/plataforma.gd#regras
extends RefCounted
# As regras do jogo, sem nó nenhum. O jogo cria uma destas, chama passo() em _physics_process e desenha x e y; o bot copia e testa o futuro.
# Medidas em blocos e segundos.

const PASSO := 1.0 / 60.0
const VEL := 6.0
const PISOS: Array[Vector3] = [Vector3(-6, 8, 0), Vector3(11, 17, 0), Vector3(20.5, 30, 0), Vector3(-6, -2, 2)] # de x, até x, altura
const CHAVE := Vector2(-4, 2) # fica para trás e no alto
const RAIO := 14.0
const PORTA := 28.0
const CICLO := 2.1

var x := 0.0
var y := 0.0
var vy := 0.0
var chao := true
var com_chave := false
var vivo := true
var t := 0.0

func acoes() -> Array[StringName]: # o botão que está segurado; a entrada do jogo devolve um destes
	return [&"nada", &"direita", &"esquerda", &"pula", &"pula-direita", &"pula-esquerda"]

func passo(acao: StringName) -> void:
	t += PASSO
	x = maxf(-6.0, x + (int(acao.ends_with("direita")) - int(acao.ends_with("esquerda"))) * VEL * PASSO)
	if not com_chave:
		x = minf(x, PORTA)
	if chao and acao.begins_with("pula"):
		vy = 14.0
	var antes := y
	vy -= 40.0 * PASSO
	y += vy * PASSO
	chao = false
	for p in PISOS:
		if x > p.x and x < p.y and antes >= p.z and y <= p.z:
			y = p.z
			vy = 0.0
			chao = true
	if Vector2(x, y).distance_to(CHAVE) < 0.8:
		com_chave = true
	if absf(x - RAIO) < 0.5 and fmod(t, CICLO) < 1.3: # aceso 1,3 s a cada 2,1 s
		vivo = false

func fim() -> StringName:
	return &"derrota" if not vivo or y < -5.0 else &"vitoria" if x > PORTA else &""

## Quantos passos faltam, correndo e sem obstáculo. Precisa diminuir no caminho certo: primeiro a chave, depois a porta.
func falta() -> float:
	return (PORTA - x if com_chave else absf(x - CHAVE.x) + PORTA - CHAVE.x) / VEL / PASSO

## Igual para duas situações que dão na mesma. Uma jogada de 8 passos anda 0,8 bloco e 0,13 s: arredonde a posição para até dois terços disso, e o relógio para um pouco menos que a jogada.
func chave() -> Array:
	return [roundi(x * 2.0), roundi(y * 2.0), signi(int(vy)), chao, com_chave, int(fmod(t, CICLO) * 8.0)]

func copiar() -> RefCounted:
	var c: RefCounted = get_script().new()
	for p in get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE: # toda variável deste arquivo
			var v: Variant = get(p.name)
			if v is RandomNumberGenerator:
				c.get(p.name).state = v.state # o sorteio volta no tempo junto
			else: # lista e dicionário divididos com o original fariam a busca mexer na partida de verdade
				c.set(p.name, v.duplicate(true) if v is Array or v is Dictionary else v)
	return c
```

`copiar()` percorre todas as variáveis do arquivo, então um campo novo não fica de fora: número, lista, dicionário e gerador de sorte saem separados do original. Outro objeto, como um `Resource` ou uma classe sua, continua dividido.

## A busca (testado em `demo/teste.gd`)

```gdscript demo/procurar.gd#procurar
extends RefCounted
# Um bot que sabe jogar: testa jogadas em cópias das regras e devolve as ações que vencem, uma por passo.
# regras: um RefCounted com acoes(), passo(acao), fim(), falta(), chave() e copiar(). Veja plataforma.gd.

static func procurar(regras: RefCounted, segurar := 8, limite := 200000, peso := 1.5) -> Dictionary:
	var baldes := { 0: [{ regras = regras.copiar(), passos = 0, acao = &"", de = null }] } # tempo gasto mais tempo que falta: nós
	var menor := 0
	var vistos := {}
	var simulados := 0
	while not baldes.is_empty():
		while not baldes.has(menor):
			menor += 1
		var no: Dictionary = baldes[menor].pop_back()
		if baldes[menor].is_empty():
			baldes.erase(menor)
		if no.regras.fim() == &"vitoria":
			var acoes: Array[StringName] = []
			while no.de != null:
				for i in no.passos - no.de.passos:
					acoes.append(no.acao)
				no = no.de
			acoes.reverse()
			return { motivo = "achou", acoes = acoes, simulados = simulados }
		var chave: Variant = no.regras.chave()
		if vistos.has(chave): # já se chegou aqui, mais cedo
			continue
		vistos[chave] = true
		if simulados > limite:
			return { motivo = "limite", simulados = simulados }
		for acao: StringName in no.regras.acoes():
			var copia: RefCounted = no.regras.copiar()
			var n := 0
			while n < segurar and copia.fim() == &"":
				copia.passo(acao)
				n += 1
			simulados += n
			if copia.fim() != &"derrota":
				var nota := int(no.passos + n + peso * copia.falta())
				if not baldes.has(nota):
					baldes[nota] = []
				baldes[nota].append({ regras = copia, passos = no.passos + n, acao = acao, de = no })
				menor = mini(menor, nota)
	return { motivo = "esgotou", simulados = simulados } # nenhum caminho com esta chave e estas ações
```

No teste do projeto, um `SceneTree` com `const Procurar := preload("procurar.gd")` exige que cada fase tenha caminho:

```gdscript demo/teste.gd#conferir
## Procura o caminho e joga o plano em uma partida nova. nova: a função que cria a partida.
func vence(nova: Callable) -> bool:
	var plano := Procurar.procurar(nova.call())
	if plano.motivo != "achou":
		print("sem caminho: ", plano.motivo)
		return false
	var regras: RefCounted = nova.call()
	for acao in plano.acoes:
		regras.passo(acao)
	return regras.fim() == &"vitoria"
```

**`esgotou` nem sempre é fase impossível.** Antes de mexer na fase, corte pela metade o arredondamento da posição em `chave()`, de 0,5 para 0,25, e rode de novo: com o arredondamento perto do que se anda em uma jogada, a busca perde a entrada de um corredor estreito.

GDScript simula cerca de 80 mil passos por segundo destas regras (medido com a máquina ocupada). O limite de 200 mil dá de 2 a 3 s. Fase maior: procure de sala em sala, com `falta()` até a saída da sala.

## Só no Godot

- **`await` ou sinal dentro de `passo()`:** a cópia não espera, e o plano sai diferente do jogo.
- **`Resource` compartilhado:** a cópia aponta para o mesmo. Dado que muda durante a partida fica nas regras, e não no `.tres`.
