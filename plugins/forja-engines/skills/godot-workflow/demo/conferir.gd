extends SceneTree
# Confere todos os scripts do projeto de uma vez: erro de compilação, aviso do editor e nome que não existe. Sai com 1 se achar algo.
#   godot --headless --import --path . && godot --headless --quit-after 600 --path . --script /caminho/desta/skill/demo/conferir.gd
# O --import vem antes porque é ele que registra os class_name. Não precisa copiar este arquivo para o projeto.

const AVISOS := "debug/gdscript/warnings/"
const INSEGUROS := [AVISOS + "unsafe_method_access", AVISOS + "unsafe_property_access"]

class Escuta extends Logger:
	var ouvidos: Array[Dictionary] = []
	func _log_error(_funcao: String, arquivo: String, linha: int, texto: String, _motivo: String, _editor: bool, tipo: int, _pilha: Array[ScriptBacktrace]) -> void:
		if tipo == ERROR_TYPE_SCRIPT and not texto.begins_with("Compile Error: Failed to compile depended"):
			ouvidos.append({onde = "%s:%d" % [arquivo, linha], texto = texto.trim_prefix("Parse Error: ").trim_suffix(" (Warning treated as error.)")})

var da_engine := {} # membro: classes que o declaram
var do_projeto := {} # nomes escritos nos scripts do projeto e dos addons
var classes: PackedStringArray = []
var scripts: PackedStringArray = []
var achados := {}

func _initialize() -> void:
	listar("res://")
	var registradas := ProjectSettings.get_global_class_list().map(func(c: Dictionary) -> String: return c["class"])
	for c in classes:
		if c not in registradas:
			print("FALHOU: a classe %s não está registrada. Rode antes: godot --headless --import --path ." % c)
			return quit(1)
	for c in ClassDB.get_class_list():
		for m: Dictionary in ClassDB.class_get_method_list(c, true) + ClassDB.class_get_property_list(c, true) + ClassDB.class_get_signal_list(c, true):
			da_engine.get_or_add(m.name, []).append(c)
	for p in ProjectSettings.get_property_list(): # o aviso só aparece no editor; como erro, chega aqui
		if p.name.begins_with(AVISOS) and p.name not in INSEGUROS and str(ProjectSettings.get_setting(p.name)) == "1":
			ProjectSettings.set_setting(p.name, 2)
	for autoload in root.get_children(): # já serviram. O que ainda faz conta em outra linha de execução quebra com o script recompilado embaixo dele, e às vezes derruba o Godot
		autoload.queue_free()
	for erro in await compilar():
		achados["%s: %s" % [erro.onde, erro.texto]] = true
	for nome: String in INSEGUROS:
		ProjectSettings.set_setting(nome, 2)
	var membro := RegEx.create_from_string("^The (method|property) \"(\\w+).*?\" is not present on the inferred type \"(.+?)\"")
	for erro in await compilar(): # sozinhos, estes dois acusam todo Dictionary e todo InputEvent: só fica o nome que ninguém tem
		var m := membro.search(erro.texto)
		if m and not existe(m.get_string(2), m.get_string(3), m.get_string(1) == "method"):
			achados["%s: %s não existe em %s" % [erro.onde, m.get_string(2), "classe nenhuma" if m.get_string(3) == "Variant" else m.get_string(3)]] = true
	for a: String in achados:
		print(a)
	print("%d problema(s) em %d scripts" % [achados.size(), scripts.size()] if achados else "OK, %d scripts" % scripts.size())
	quit(1 if achados else 0)

func listar(pasta: String) -> void:
	for f in DirAccess.get_files_at(pasta):
		var arquivo := pasta.path_join(f)
		if f.get_extension() not in ["gd", "cs"] or arquivo == get_script().resource_path:
			continue
		var texto := FileAccess.get_file_as_string(arquivo)
		var nomes := "(?:func|var|signal|const|enum)\\s+(\\w+)" if f.ends_with(".gd") else "(\\w+)"
		for m in RegEx.create_from_string("\\b" + nomes).search_all(texto):
			do_projeto[m.get_string(1)] = true
		if f.ends_with(".gd") and not arquivo.begins_with("res://addons/"):
			scripts.append(arquivo)
			for m in RegEx.create_from_string("(?m)^(?:@\\w+ )*class_name (\\w+)").search_all(texto):
				classes.append(m.get_string(1))
	for d in DirAccess.get_directories_at(pasta):
		if not FileAccess.file_exists(pasta.path_join(d).path_join(".gdignore")):
			listar(pasta.path_join(d))

func compilar() -> Array[Dictionary]:
	await process_frame # o compilador só lê as opções novas no quadro seguinte
	var escuta := Escuta.new()
	OS.add_logger(escuta)
	for s in scripts: # sem o cache: os autoloads já foram compilados ao abrir
		ResourceLoader.load(s, "", ResourceLoader.CACHE_MODE_IGNORE)
	OS.remove_logger(escuta)
	return escuta.ouvidos

func existe(membro: String, tipo: String, metodo: bool) -> bool:
	if tipo == "Variant": # pode ser qualquer coisa, e propriedade de Dictionary é livre
		return not metodo or da_engine.has(membro) or do_projeto.has(membro) or range(1, TYPE_MAX).any(func(t: int) -> bool:
			return t != TYPE_OBJECT and Callable.create(type_convert(null, t), membro).is_valid())
	return ClassDB.class_exists(tipo) and (do_projeto.has(membro) or da_engine.get(membro, []).any(func(c: StringName) -> bool: return ClassDB.is_parent_class(c, tipo)))
