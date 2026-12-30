extends SceneTree
## A prova sem janela: 500 corridas de cada robô, com semente fixa, e o save no meio.
##   godot --headless --path . --script testes/partidas.gd            (-- 60 joga menos: mostra os números e não cobra as faixas)

const AMOSTRA := 500 # com menos corridas, o acaso sozinho tira o robô da faixa: com 60, o médio dá um salto de 38 pontos
const LIMITE := 40 # turnos em uma luta. Passou disso, ninguém ganha nem perde: é defeito
## Quantas corridas em cem cada robô deve vencer, e o porquê, em LEIAME.md.
const FAIXAS := {"simples": [5, 25], "medio": [20, 50], "bom": [90, 100]}
var falhas := 0

func certo(passou: bool, o_que: String) -> void:
	falhas += int(not passou)
	print("%s %s" % ["ok     " if passou else "FALHOU ", o_que])

func _initialize() -> void:
	var corridas := int(OS.get_cmdline_user_args()[0]) if OS.get_cmdline_user_args() else AMOSTRA
	textos()
	previa()
	escuta()
	save()
	laco()
	for nome: String in FAIXAS:
		corridas_de(nome, Callable(Robos, nome), corridas)
	if corridas < AMOSTRA:
		print("       com menos de %d corridas, as faixas não são cobradas" % AMOSTRA)
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(mini(falhas, 1))

func corridas_de(nome: String, robo: Callable, quantas: int) -> void:
	var fins := []
	fins.resize(quantas)
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(func(k: int) -> void: fins[k] = Robos.correr(k + 1, robo, LIMITE), quantas))
	var lutas: int = Peleja.dados.inimigos.size()
	var passou := []
	passou.resize(lutas + 1)
	passou.fill(0) # passou[n]: quantas corridas venceram n lutas
	var turnos := 0
	for f: Dictionary in fins:
		turnos += f.turnos
		for n: int in f.vencidas + 1:
			passou[n] += 1
	var taxas := range(lutas).map(func(n): return 100 * passou[n + 1] / maxi(1, passou[n]))
	var vence: int = 100 * passou[lutas] / quantas
	print("       %s: vence %d%% das corridas; luta a luta, %s%%; %.1f turnos por corrida" % [nome, vence, taxas, float(turnos) / quantas])
	var erros := fins.filter(func(f): return f.erro != "").map(func(f): return "semente %d: %s" % [f.semente, f.erro])
	certo(erros.is_empty(), "%s: nenhuma corrida trava, passa do limite ou quebra regra %s" % [nome, erros.slice(0, 3)])
	if quantas < AMOSTRA:
		return
	certo(vence >= FAIXAS[nome][0] and vence <= FAIXAS[nome][1], "%s: vence de %d%% a %d%%" % ([nome] + FAIXAS[nome]))
	certo(passou[2] * 2 >= quantas, "%s: metade das corridas chega à terceira luta" % nome)
	if nome == "medio":
		certo(range(1, lutas).all(func(n): return taxas[n - 1] - taxas[n] <= 35), "medio: nenhuma luta é um salto de mais de 35 pontos sobre a anterior")

## A carta mostra um número, e o golpe tira aquele número.
func previa() -> void:
	var erros := 0
	for semente in 200:
		var p := Peleja.nova(semente % 5, Peleja.dados.baralho + ["procissao", "olhar", "assombracao"], 50, semente)
		for vez in 12:
			var i := vez % maxi(1, p.e.mao.size())
			if not p.pode(i):
				p.passar()
				continue
			var faz: Array = p.carta(p.e.mao[i]).faz
			var lido := p.ler(p.e.mao[i])
			var antes: int = p.e.bicho.vida + p.e.bicho.defesa
			var espera := 0
			for k in faz.size():
				espera += lido.n[k] * faz[k].get("golpes", 1) if faz[k].tipo == "dano" else 0
			p.jogar(i)
			erros += int(antes - p.e.bicho.vida - p.e.bicho.defesa != mini(espera, antes))
			var leva := p.ameaca()
			var vida: int = p.e.zefa.vida
			if vez % 4 == 3 and p.e.fim == "":
				p.passar()
				erros += int(vida - p.e.zefa.vida != leva)
	certo(erros == 0, "a prévia e o golpe dão o mesmo número")

## O Cão canta na rima que Zefa mais usou no turno. O verso dele não conta.
func escuta() -> void:
	var certos := 0
	for semente in 100:
		var p := Peleja.nova(Peleja.dados.inimigos.size() - 1, Peleja.dados.baralho, 50, semente)
		var usadas := []
		while p.pode(0):
			usadas.append(p.carta(p.e.mao[0]).rima)
			p.jogar(0)
		p.passar()
		certos += int(Peleja.RIMAS.all(func(r): return usadas.count(p.e.rima) >= usadas.count(r)))
	certo(certos == 100, "o Cão canta na rima mais usada (%d de 100)" % certos)

## Grava em arquivo no meio da luta, abre e continua: a corrida termina igual à que não parou.
func save() -> void:
	var iguais := true
	for semente: int in [3, 8, 21]:
		var a := Jornada.nova(semente)
		for passo in 25 + semente:
			Robos.passo(a, Robos.bom)
		certo(Salvar.gravar("user://teste.save", a.guardar()) == OK, "gravou no turno %d da luta %d" % [a.peleja.e.turno, a.e.luta + 1])
		var b := Jornada.abrir(Salvar.ler("user://teste.save").dados)
		while a.e.fase in ["luta", "premio"]:
			Robos.passo(a, Robos.bom)
		while b.e.fase in ["luta", "premio"]:
			Robos.passo(b, Robos.bom)
		iguais = iguais and JSON.stringify(a.guardar()) == JSON.stringify(b.guardar())
	certo(iguais, "salvar e abrir no meio dá a mesma corrida")
	var velho := Jornada.nova(1).guardar()
	velho.baralho[0] = "carta_que_saiu_do_jogo"
	certo(Jornada.abrir(velho) == null and Jornada.abrir({}) == null, "save de outra montagem do jogo é recusado, sem quebrar")

## Ao dar a volta, o Godot lê a amostra depois de loop_end. Se ela não for igual à primeira, a música faz tic a cada 18 s.
func laco() -> void:
	var som: Node = load("res://base/som.gd").new()
	var w: AudioStreamWAV = som._onda(PackedFloat32Array([0.5, 0.2, -0.3]), true)
	certo(w.data.size() == (w.loop_end + 1) * 2 and w.data.decode_s16(w.loop_end * 2) == w.data.decode_s16(0), "a música dá a volta sem tic")
	som._musica.free()
	som.free()

## A rima mora na tradução: em todo idioma, a carta e a fala do bicho precisam terminar no som da rima delas.
func textos() -> void:
	var ruins := []
	for idioma in TranslationServer.get_loaded_locales():
		var t := TranslationServer.get_translation_object(idioma)
		for r in Peleja.RIMAS:
			var som := String(t.get_message("RIMA_" + r.to_upper()))
			var chaves: Array = Peleja.dados.cartas.keys().filter(func(c): return Peleja.dados.cartas[c].rima == r).map(func(c): return "CARTA_" + c.to_upper())
			chaves += Peleja.dados.inimigos.map(func(b): return "FALA_%s_%s" % [b.id.to_upper(), r.to_upper()])
			for c: String in chaves:
				if not String(t.get_message(c)).trim_suffix("!").ends_with(som):
					ruins.append("%s em %s" % [c, idioma])
	certo(ruins.is_empty(), "toda carta e toda fala rimam, em %s %s" % [TranslationServer.get_loaded_locales(), ruins])
