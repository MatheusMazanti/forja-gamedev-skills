extends SceneTree
# Sem janela, o Godot não guarda os dados das instâncias. Aqui dá para conferir só se o MultiMesh aceitou
# o formato e as cores; posição, cor na tela e chamadas de desenho ficam em teste_render.gd.

const Povoar := preload("res://demo/povoar.gd")

func _initialize() -> void:
	var posicoes := PackedVector3Array()
	for i in 500:
		posicoes.append(Vector3(i % 25, 0, i / 25))
	var no: MultiMeshInstance3D = Povoar.povoar(BoxMesh.new(), posicoes, 21)
	var mm := no.multimesh
	var ok := mm.instance_count == 500 and mm.transform_format == MultiMesh.TRANSFORM_3D and mm.use_colors
	print("OK" if ok else "FALHOU: o MultiMesh recusou o formato 3D ou as cores")
	no.free()
	quit(0 if ok else 1)
