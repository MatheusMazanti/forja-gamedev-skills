class_name Salvar
extends RefCounted
## Save em JSON com versão, gravação atômica, cópia de segurança e migração.

const VERSAO := 3

static func gravar(caminho: String, dados: Dictionary) -> Error:
	var texto := JSON.stringify({"versao": VERSAO, "dados": dados})
	var pacote := JSON.stringify({"soma": texto.sha256_text(), "conteudo": texto})
	var tmp := caminho + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_string(pacote)
	f.close() # só depois de fechado o arquivo está completo no disco
	if _ler_um(tmp).is_empty():
		return ERR_FILE_CORRUPT
	if FileAccess.file_exists(caminho) and not _ler_um(caminho).is_empty():
		DirAccess.rename_absolute(caminho, caminho + ".bak") # guarda o último que funcionava
	return DirAccess.rename_absolute(tmp, caminho) # troca de uma vez: nunca existe meio arquivo

static func ler(caminho: String) -> Dictionary:
	for c in [caminho, caminho + ".bak"]:
		var d := _ler_um(c)
		if not d.is_empty():
			return migrar(d)
	return {}

static func _ler_um(caminho: String) -> Dictionary:
	if not FileAccess.file_exists(caminho):
		return {}
	var leitor := JSON.new()
	if leitor.parse(FileAccess.get_file_as_string(caminho)) != OK or not leitor.data is Dictionary:
		return {}
	var pacote: Dictionary = leitor.data
	if not pacote.has("conteudo") or String(pacote.conteudo).sha256_text() != pacote.get("soma"):
		return {}
	return JSON.parse_string(pacote.conteudo)

## Um degrau por versão. Nunca edite um degrau publicado: acrescente o próximo.
static func migrar(salvo: Dictionary) -> Dictionary:
	var v := int(salvo.versao)
	var d: Dictionary = salvo.dados
	if v > VERSAO:
		return {} # save de versão mais nova: melhor recusar que estragar
	if v < 2:
		d["moedas"] = d.get("ouro", 0)
		d.erase("ouro")
	if v < 3:
		d["fases"] = {"1": true} if d.get("passou_fase_1", false) else {}
		d.erase("passou_fase_1")
	return d
