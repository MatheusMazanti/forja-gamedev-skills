class_name Salvar
extends RefCounted
## Save em JSON com versão, gravação atômica, cópia de segurança e migração.

const VERSAO := 3
const PARTES: Array[String] = [".tmp", ".bak", ""] # os arquivos de um save, na ordem de apagar: o principal por último
enum Estado { PRONTO, NAO_EXISTE, CORROMPIDO, VERSAO_NOVA }

## Devolve OK, ou o erro. Recusa com ERR_FILE_UNRECOGNIZED quando o save, ou a cópia dele, veio de uma versão mais nova do jogo.
static func gravar(caminho: String, dados: Dictionary) -> Error:
	# Quem voltou para uma versão antiga do jogo perderia o progresso em dois autosaves: o primeiro empurra o save novo para a cópia, e o segundo apaga a cópia.
	if ler(caminho).estado == Estado.VERSAO_NOVA:
		return ERR_FILE_UNRECOGNIZED
	var texto := JSON.stringify({"versao": VERSAO, "dados": dados}, "", false, true) # sem os dois últimos, o Godot põe as chaves em ordem alfabética e corta casas dos números: o que abre não é o que foi salvo
	var pacote := JSON.stringify({"soma": texto.sha256_text(), "conteudo": texto})
	var tmp := caminho + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_string(pacote)
	f.close() # antes de fechar, o arquivo ainda está pela metade
	if _ler_um(tmp).estado != Estado.PRONTO:
		return ERR_FILE_CORRUPT
	if _ler_um(caminho).estado == Estado.PRONTO:
		DirAccess.rename_absolute(caminho, caminho + ".bak") # guarda o último que funcionava, e nunca um corrompido
	return DirAccess.rename_absolute(tmp, caminho) # troca de uma vez: nunca existe meio arquivo

## Apaga o save e a cópia. Devolve OK, ou o erro. Só com o principal apagado, ler() abre a cópia, e a partida perdida volta.
static func apagar(caminho: String) -> Error:
	if ler(caminho).estado == Estado.VERSAO_NOVA: # a mesma recusa de gravar()
		return ERR_FILE_UNRECOGNIZED
	for parte in PARTES: # se o jogo morre no meio, sobra o save de agora, e não o antigo
		if FileAccess.file_exists(caminho + parte):
			var erro := DirAccess.remove_absolute(caminho + parte)
			if erro != OK:
				return erro
	return OK

## Devolve {"estado": Estado, "dados": Dictionary}. Só há dados quando o estado é PRONTO.
static func ler(caminho: String) -> Dictionary:
	var principal := _ler_um(caminho)
	var copia := _ler_um(caminho + ".bak")
	for s in [principal, copia]: # vem antes da cópia boa: carregar a cópia antiga em silêncio faria o jogador achar que perdeu horas
		if s.estado == Estado.VERSAO_NOVA:
			return s
	for s in [principal, copia]:
		if s.estado == Estado.PRONTO:
			return {"estado": Estado.PRONTO, "dados": migrar(s.versao, s.dados)}
	var nenhum: bool = principal.estado == Estado.NAO_EXISTE and copia.estado == Estado.NAO_EXISTE
	return {"estado": Estado.NAO_EXISTE if nenhum else Estado.CORROMPIDO, "dados": {}}

static func _ler_um(caminho: String) -> Dictionary:
	if not FileAccess.file_exists(caminho):
		return {"estado": Estado.NAO_EXISTE, "dados": {}}
	var ruim := {"estado": Estado.CORROMPIDO, "dados": {}}
	var leitor := JSON.new()
	if leitor.parse(FileAccess.get_file_as_string(caminho)) != OK or not leitor.data is Dictionary:
		return ruim
	var pacote: Dictionary = leitor.data
	@warning_ignore("unsafe_method_access") # a linha confere o tipo antes de chamar
	if not pacote.get("conteudo") is String or pacote.conteudo.sha256_text() != pacote.get("soma"):
		return ruim
	if leitor.parse(pacote.conteudo) != OK or not leitor.data is Dictionary:
		return ruim
	var salvo: Dictionary = leitor.data
	if not salvo.get("versao") is float:
		return ruim
	if int(salvo.versao) > VERSAO:
		return {"estado": Estado.VERSAO_NOVA, "dados": {}}
	if not salvo.get("dados") is Dictionary:
		return ruim
	return {"estado": Estado.PRONTO, "versao": int(salvo.versao), "dados": salvo.dados}

## Um degrau por versão. Nunca edite um degrau publicado: acrescente o próximo.
static func migrar(versao: int, d: Dictionary) -> Dictionary:
	if versao < 2:
		d["moedas"] = d.get("ouro", 0)
		d.erase("ouro")
	if versao < 3:
		d["fases"] = {"1": true} if d.get("passou_fase_1", false) else {}
		d.erase("passou_fase_1")
	return d
