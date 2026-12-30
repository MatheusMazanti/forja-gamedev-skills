extends SceneTree
# Corta o arquivo, volta à cópia, migra a versão 1 e abre um save de versão mais nova sem apagá-lo.

const Salvar := preload("res://demo/salvar.gd")
var avisos: Array[String] = []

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

func avisar(texto: String) -> void:
	avisos.append(texto)

func _initialize() -> void:
	var c := "user://teste_save_%d.json" % OS.get_process_id() # user:// é o mesmo para testes em paralelo
	var falhas := []
	limpar(c)
	if abrir(c) != JOGO_NOVO or not avisos.is_empty(): falhas.append("inventou um save")
	autosave(c, {"moedas": 10, "fases": {}})
	autosave(c, {"moedas": 20, "fases": {}})
	if int(abrir(c).moedas) != 20: falhas.append("não leu o último")
	escrever(c, "{\"soma\": \"abc\", \"conte") # queda de energia no meio da gravação
	if int(abrir(c).moedas) != 10: falhas.append("não recorreu à cópia de segurança")
	autosave(c, {"moedas": 30, "fases": {}})
	if int(abrir(c).moedas) != 30: falhas.append("não se recuperou do arquivo corrompido")
	limpar(c)
	escrever(c, pacote(1, {"ouro": 7, "passou_fase_1": true}))
	var velho := abrir(c)
	if velho.get("moedas") != 7 or velho.has("ouro") or not velho.fases.has("1"): falhas.append("migração da versão 1 falhou: %s" % velho)
	if not avisos.is_empty(): falhas.append("avisou sem motivo: %s" % [avisos])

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
	var futuro := pacote(99, {"moedas": 500})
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
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)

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
