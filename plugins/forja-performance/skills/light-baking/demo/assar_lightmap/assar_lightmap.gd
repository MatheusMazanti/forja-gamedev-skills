@tool
extends EditorPlugin
## Assa os LightmapGI de uma cena e fecha o editor. Sem --assar, não faz nada.
##   godot --editor --path . -- --assar=res://fase.tscn
## O bake só existe no editor, atrás de um botão: este plugin abre a cena, aperta o botão e salva. Sai com código 1 se a cena não abriu ou se o bake falhou.

func _enter_tree() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--assar="):
			assar.call_deferred(arg.trim_prefix("--assar="))

func assar(cena: String) -> void:
	await get_tree().process_frame
	while EditorInterface.get_resource_filesystem().is_scanning():
		await get_tree().process_frame
	var firme := 0  # quadros seguidos na cena certa: ao abrir, o editor ainda restaura as abas da sessão anterior e troca de cena sozinho
	for i in 300:
		firme = firme + 1 if na_cena(cena) else 0
		if firme == 30:
			break
		if firme == 0:
			EditorInterface.open_scene_from_path(cena)
		await get_tree().process_frame
	if firme < 30:
		return terminar(1, "não abriu %s" % cena)
	var raiz := EditorInterface.get_edited_scene_root()
	var nos: Array[Node] = raiz.find_children("*", "LightmapGI")
	for i in nos.size():
		if not await assar_no(nos[i], "%s%s.lmbake" % [cena.get_basename(), "" if i == 0 else "_%d" % i]):
			return terminar(1, "o bake de %s não gravou nenhuma textura" % nos[i].name)
	if nos.is_empty() or EditorInterface.save_scene() != OK:
		return terminar(1, "a cena não tem LightmapGI ou não pôde ser salva")
	terminar(0, "assados: %d" % nos.size())

func na_cena(cena: String) -> bool:
	var raiz := EditorInterface.get_edited_scene_root()
	return raiz != null and raiz.scene_file_path == cena

func assar_no(gi: LightmapGI, arquivo: String) -> bool:
	if gi.light_data == null:  # sem um arquivo já escolhido, o editor abriria uma janela para perguntar
		ResourceSaver.save(LightmapGIData.new(), arquivo)
		gi.light_data = load(arquivo)
	gi.light_data.clear_users()  # se este bake falhar, o resultado do anterior não pode passar por novo
	EditorInterface.edit_node(gi)  # o botão só aparece com o nó selecionado
	for i in 5:
		await get_tree().process_frame
	var rotulo := str(TranslationServer.get_or_add_domain("godot.editor").translate("Bake Lightmaps"))  # o editor pode estar em português
	for botao: Button in EditorInterface.get_base_control().find_children("*", "Button", true, false):
		if botao.text in ["Bake Lightmaps", rotulo] and botao.is_visible_in_tree():
			botao.pressed.emit()  # só volta quando o bake termina
			return gi.light_data.get_user_count() > 0 and not gi.light_data.lightmap_textures.is_empty()
	return false

func terminar(codigo: int, recado: String) -> void:
	print("assar_lightmap: " + recado)
	get_tree().quit(codigo)
