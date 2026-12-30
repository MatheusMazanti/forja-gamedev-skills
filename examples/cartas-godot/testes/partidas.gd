extends SceneTree
## 500 corridas de cada robô, sem tela:  godot --headless --path . --script testes/partidas.gd

var CORRIDAS := int(OS.get_cmdline_user_args()[0]) if OS.get_cmdline_user_args() else 500

func _initialize() -> void:
	for par in [["simples", Robos.simples], ["medio", Robos.medio], ["bom", Robos.bom]]:
		var t := Time.get_ticks_msec()
		var fins := []
		fins.resize(CORRIDAS)
		var tarefa := WorkerThreadPool.add_group_task(func(k: int) -> void:
			var j := Robos.correr(k + 1, par[1])
			fins[k] = j.guardar(), CORRIDAS)
		WorkerThreadPool.wait_for_group_task_completion(tarefa)
		var chegou := [0, 0, 0, 0, 0, 0]
		var turnos := 0
		for f in fins:
			for l in f.luta + 1:
				chegou[l] += 1
			if f.fase == "vitoria":
				chegou[5] += 1
			turnos += f.turnos
		var porcarta := {}
		for f in fins:
			for c in f.baralho.slice(10):
				var x: Array = porcarta.get_or_add(c, [0, 0])
				x[1] += 1
				x[0] += int(f.fase == "vitoria")
		for c in porcarta: porcarta[c] = "%d%%/%d" % [100 * porcarta[c][0] / porcarta[c][1], porcarta[c][1]]
		print(porcarta)
		print("%s: vence %d%%, luta a luta %s, %.1f turnos, %d ms" % [par[0], 100 * chegou[5] / CORRIDAS, str(range(5).map(func(l): return 100 * chegou[l + 1] / maxi(1, chegou[l]))), float(turnos) / CORRIDAS, Time.get_ticks_msec() - t])
	quit()
