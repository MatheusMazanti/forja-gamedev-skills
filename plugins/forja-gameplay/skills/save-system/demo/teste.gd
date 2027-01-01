extends SceneTree
# mede: arquivo
# Corta o arquivo, volta à cópia, migra saves antigos, abre um save de versão mais nova sem apagá-lo e mata o jogo no meio da gravação.

const Salvar := preload("res://demo/salvar.gd")
var avisos: Array[String] = []

# trecho: uso
const JOGO_NOVO := {"moedas": 0, "fases": {}} # o estado de quem começa; ponha aqui os campos do seu jogo

func abrir(caminho: String) -> Dictionary:
	var save := Salvar.ler(caminho)
	match save.estado:
		Salvar.Estado.PRONTO: return save.dados
		Salvar.Estado.CORROMPIDO: avisar("O save e a cópia estão danificados.")
		Salvar.Estado.VERSAO_NOVA: avisar("Save de uma versão mais nova. Atualize o jogo para continuar.")
	return JOGO_NOVO.duplicate(true)

func autosave(caminho: String, dados: Dictionary) -> void:
	if Salvar.gravar(caminho, dados) != OK:
		avisar("Não foi possível salvar.") # nunca falhe calado: o jogador fecha achando que salvou

func acabou_a_corrida(caminho: String) -> void: # morreu, venceu ou desistiu. O progresso que fica mora em outro arquivo, gravado antes
	if Salvar.apagar(caminho) != OK: # e não DirAccess.remove_absolute(caminho): a cópia traria a corrida de volta
		avisar("Não foi possível apagar a corrida.")
# fim: uso

func moedas(caminho: String) -> int:
	return int(abrir(caminho).get("moedas", -1))

func avisar(texto: String) -> void:
	avisos.append(texto)

func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.has("--gravar-sem-parar"):
		return gravar_sem_parar(args[1], args[2] == "simples")
	if args.has("--gravar-uma-vez"):
		return quit(Salvar.gravar(args[1], save_grande()))
	var c := "user://teste_save_%d.json" % OS.get_process_id() # user:// é o mesmo para testes em paralelo
	var falhas := []
	limpar(c)
	if abrir(c) != JOGO_NOVO or not avisos.is_empty(): falhas.append("inventou um save")
	autosave(c, {"moedas": 10, "fases": {}})
	autosave(c, {"moedas": 20, "fases": {}})
	if moedas(c) != 20: falhas.append("não leu o último")
	escrever(c, "{\"soma\": \"abc\", \"conte") # queda de energia no meio da gravação
	if moedas(c) != 10: falhas.append("não recorreu à cópia de segurança")
	autosave(c, {"moedas": 30, "fases": {}})
	if moedas(c) != 30: falhas.append("não se recuperou do arquivo corrompido")
	escrever(c, FileAccess.get_file_as_string(c).replace("30", "99")) # ainda é JSON, mas o valor mudou
	if moedas(c) != 10: falhas.append("a soma não pegou um número trocado, ou a cópia boa foi trocada pelo arquivo corrompido")
	if typeof(abrir(c).get("moedas")) != TYPE_FLOAT: falhas.append("o JSON deveria devolver float, como o texto diz")
	voltar_identico(c, falhas)
	apagar_a_corrida(c, falhas)
	limpar(c)
	escrever(c, pacote(1, {"ouro": 7, "passou_fase_1": true}))
	var velho := abrir(c)
	if velho.get("moedas") != 7 or velho.has("ouro") or not velho.get("fases", {}).has("1"): falhas.append("migração da versão 1 falhou: %s" % velho)
	limpar(c)
	escrever(c, pacote(2, {"moedas": 5, "passou_fase_1": false}))
	velho = abrir(c)
	if velho.get("moedas") != 5 or velho.get("fases") != {}: falhas.append("migração da versão 2 repetiu o degrau 1: %s" % velho)
	if not avisos.is_empty(): falhas.append("avisou sem motivo: %s" % [avisos])
	autosave("user://pasta_que_nao_existe/save.json", {"moedas": 1})
	if avisos.size() != 1: falhas.append("falhou ao salvar e não avisou")
	avisos.clear()
	var pasta := "user://ação_%d" % OS.get_process_id()
	DirAccess.make_dir_absolute(pasta)
	autosave(pasta + "/save.json", {"moedas": 8, "fases": {}})
	if moedas(pasta + "/save.json") != 8: falhas.append("não salvou em pasta com acento no nome")
	limpar(pasta + "/save.json")
	DirAccess.remove_absolute(pasta)

	# Os três motivos para não haver save pedem reações diferentes: começar, avisar do estrago, mandar atualizar.
	limpar(c)
	var estados := [Salvar.ler(c).estado]
	escrever(c, "{\"soma")
	estados.append(Salvar.ler(c).estado)
	escrever(c, pacote(99, {"moedas": 500}))
	estados.append(Salvar.ler(c).estado)
	if estados != [Salvar.Estado.NAO_EXISTE, Salvar.Estado.CORROMPIDO, Salvar.Estado.VERSAO_NOVA]:
		falhas.append("não separa save inexistente, corrompido e de versão mais nova: %s" % [estados])

	# A pessoa volta para a versão antiga do jogo, e o autosave dispara duas vezes.
	var futuro := pacote(4, {"moedas": 500}) # a versão seguinte, a de quem voltou uma só
	for caso in [["principal", futuro, pacote(3, {"moedas": 1})], ["cópia", "{\"soma", futuro]]:
		escrever(c, caso[1])
		escrever(c + ".bak", caso[2])
		avisos.clear()
		abrir(c)
		autosave(c, {"moedas": 1})
		autosave(c, {"moedas": 2})
		if FileAccess.get_file_as_string(c) != caso[1] or FileAccess.get_file_as_string(c + ".bak") != caso[2]:
			falhas.append("dois autosaves apagaram o save de versão mais nova (%s)" % caso[0])
		if avisos.size() != 3: falhas.append("recusou calado (%s): %s" % [caso[0], avisos])
	limpar(c)
	var mortes := [matar_no_meio(c, "simples"), matar_no_meio(c, "salvar")]
	print("jogo morto 3 vezes no meio da gravação: %d saves perdidos gravando direto no arquivo, %d com salvar.gd" % mortes)
	if mortes[0] == 0 or mortes.has(-1): falhas.append("o teste não acertou o meio da gravação")
	if mortes[1] > 0: falhas.append("matar o jogo no meio da gravação perdeu o save %d vezes" % mortes[1])
	var cheio := encher_o_disco(c)
	if cheio != "": falhas.append("com o disco cheio, " + cheio)
	if not roda_codigo_do_save(): falhas.append("o .tres alterado deveria rodar o script dele ao ser carregado")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

## O que abre é o que foi salvo: a mesma ordem das chaves, que em jogo de turnos é a ordem em que os bonecos agem, e todas as casas dos números.
func voltar_identico(c: String, falhas: Array) -> void:
	var dados := {"zefa": 1.0, "bicho": 0.1 + 0.2, "ana": {"m2": 1.0 / 3.0, "a1": 4294967295.0}}
	autosave(c, dados)
	var lido := abrir(c)
	if lido.keys() != dados.keys() or lido.ana.keys() != dados.ana.keys(): falhas.append("o save trocou a ordem das chaves: %s" % lido)
	if lido.bicho != dados.bicho or lido.ana != dados.ana: falhas.append("o save cortou casas dos números")

## A corrida acabou: ela não pode voltar pela cópia, nem se o jogo morrer no meio de apagar.
func apagar_a_corrida(c: String, falhas: Array) -> void:
	for quantas in Salvar.PARTES.size() + 1:
		limpar(c)
		autosave(c, {"moedas": 10, "fases": {}})
		autosave(c, {"moedas": 20, "fases": {}})
		escrever(c + ".tmp", "{") # sobra de uma gravação cortada
		for parte in Salvar.PARTES.slice(0, quantas):
			DirAccess.remove_absolute(c + parte)
		if quantas < Salvar.PARTES.size() and moedas(c) != 20: falhas.append("o jogo morreu no meio de apagar, e abriu o save antigo")
		acabou_a_corrida(c)
		if Salvar.ler(c).estado != Salvar.Estado.NAO_EXISTE: falhas.append("o save apagado voltou pela cópia")
		if FileAccess.file_exists(c + ".tmp"): falhas.append("apagar deixou o arquivo temporário")
	var futuro := pacote(4, {"moedas": 500})
	escrever(c, futuro)
	if not avisos.is_empty(): falhas.append("apagar avisou sem motivo: %s" % [avisos])
	acabou_a_corrida(c)
	if avisos.size() != 1 or FileAccess.get_file_as_string(c) != futuro: falhas.append("apagou um save de versão mais nova")
	avisos.clear()

## Mata três vezes um jogo que grava sem parar, com o arquivo pela metade, e conta quantas vezes não sobrou save que abre. -1: não conseguiu matar na hora certa.
func matar_no_meio(c: String, modo: String) -> int:
	var cheio := pacote(3, save_grande()).length()
	var arquivo := "%s_%s" % [c, modo]
	var cortado := func() -> bool: return not (tamanho(arquivo) in [cheio, -1] and tamanho(arquivo + ".tmp") in [cheio, -1])
	var mortes := 0
	var perdidos := 0
	for k in 20: # em máquina ocupada, a gravação pode acabar entre ver o arquivo pela metade e matar: essa morte não conta
		if mortes == 3:
			break
		limpar(arquivo)
		escrever(arquivo, pacote(3, {"moedas": 1, "fases": {}}))
		var jogo := OS.create_process(OS.get_executable_path(), ["--headless", "--no-header", "--path", ProjectSettings.globalize_path("res://"), "--script", "res://demo/teste.gd", "--", "--gravar-sem-parar", arquivo, modo])
		while tamanho(arquivo) != cheio and OS.is_process_running(jogo): # espera a primeira gravação grande
			OS.delay_msec(1)
		if not OS.is_process_running(jogo): # acabou sozinho, sem gravar
			break
		while not cortado.call() and OS.is_process_running(jogo):
			pass # até ver um dos dois pela metade
		OS.kill(jogo)
		OS.delay_msec(20)
		if cortado.call():
			mortes += 1
			perdidos += int(Salvar.ler(arquivo).estado != Salvar.Estado.PRONTO)
	limpar(arquivo)
	return perdidos if mortes == 3 else -1

## Grava 2 MB em um processo que só pode escrever 50 KB por arquivo, como em um disco cheio. Devolve o que saiu errado.
func encher_o_disco(c: String) -> String:
	if OS.get_name() == "Windows": return "" # lá não há ulimit
	limpar(c)
	escrever(c, pacote(3, {"moedas": 1, "fases": {}}))
	var antes := FileAccess.get_file_as_string(c)
	var erro := OS.execute("sh", ["-c", "trap '' XFSZ; ulimit -f 100; exec '%s' --headless --path '%s' --script res://demo/teste.gd -- --gravar-uma-vez '%s'" % [OS.get_executable_path(), ProjectSettings.globalize_path("res://"), c]])
	print("disco cheio: gravar() devolveu %d, e o save anterior %s" % [erro, "ficou inteiro" if FileAccess.get_file_as_string(c) == antes else "se perdeu"])
	var certo := erro == ERR_FILE_CORRUPT and FileAccess.get_file_as_string(c) == antes
	limpar(c)
	return "" if certo else "gravar() deveria devolver erro e não mexer no save anterior: devolveu %d" % erro

func gravar_sem_parar(arquivo: String, direto: bool) -> void:
	var dados := save_grande()
	var texto := pacote(3, dados)
	while Time.get_ticks_msec() < 15000:
		if direto:
			escrever(arquivo, texto) # como a maioria dos tutoriais: abre o próprio save e escreve por cima
		else:
			Salvar.gravar(arquivo, dados)
	quit()

func save_grande() -> Dictionary: # 2 MB, para a gravação demorar o bastante para ser interrompida
	return {"moedas": 1, "fases": {}, "mapa": "x".repeat(2000000)}

func tamanho(caminho: String) -> int:
	var f := FileAccess.open(caminho, FileAccess.READ)
	return f.get_length() if f else -1

## Um save em .tres é código de quem o editou: este deixa uma marca só de ser carregado.
func roda_codigo_do_save() -> bool:
	var tres := "user://mau_%d.tres" % OS.get_process_id()
	escrever(tres, "[gd_resource type=\"Resource\" format=3]\n[sub_resource type=\"GDScript\" id=\"1\"]\nscript/source = \"extends Resource\nfunc _init() -> void:\n\tEngine.set_meta(\\\"invadiu\\\", true)\n\"\n[resource]\nscript = SubResource(\"1\")\n")
	ResourceLoader.load(tres)
	DirAccess.remove_absolute(tres)
	return Engine.has_meta("invadiu")

## Monta um save como outra versão do jogo gravaria.
func pacote(versao: int, dados: Dictionary) -> String:
	var texto := JSON.stringify({"versao": versao, "dados": dados})
	return JSON.stringify({"soma": texto.sha256_text(), "conteudo": texto})

func escrever(caminho: String, texto: String) -> void:
	var f := FileAccess.open(caminho, FileAccess.WRITE)
	f.store_string(texto)
	f.close()

func limpar(caminho: String) -> void:
	for x in [caminho, caminho + ".bak", caminho + ".tmp"]:
		if FileAccess.file_exists(x):
			DirAccess.remove_absolute(x)
