# Object pooling no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: nada nasce em jogo, o objeto guardado sai do desenho e da física (também quando é devolvido no sinal de colisão), dois toques no mesmo quadro guardam uma vez só, o corpo rígido renasce parado e em pé, e o custo de cada caminho.

## Quanto se ganha (medido em `demo/teste.gd`)

GDScript não tem coleta de lixo: o custo é instanciar a cena. Medido no 4.8, com o jogo rodando sem janela, em um Xeon de 2,3 GHz. São 500 objetos por rodada, e a conta inclui nascer e morrer:

| Cena | Instanciar e liberar | Pegar e devolver |
|---|---|---|
| Bala de 3 nós | 15 µs | 5 µs |
| Inimigo de 10 nós | 90 µs | 12 µs |

Faça a conta da sua cena: nascimentos por quadro × diferença. Trezentos inimigos por segundo são 5 por quadro, e a piscina economiza 0,4 ms: raramente vale o trabalho. Duzentos no mesmo quadro levam 10 ms só para nascer, contra menos de 2 ms com a piscina, e aí o engasgo some. Em celular, tudo isso custa mais: meça lá.

## A piscina (testada em `demo/teste.gd`)

```gdscript demo/teste.gd#piscina
class Piscina:
	var livres: Array[Node2D] = []
	var criados := 0
	var _cena: PackedScene
	var _pai: Node

	func _init(cena: PackedScene, pai: Node, tamanho: int) -> void:
		_cena = cena
		_pai = pai
		for i in tamanho:
			_guardar(_criar())  # tudo no carregamento, não no meio da ação

	func _criar() -> Node2D:
		criados += 1
		var no: Node2D = _cena.instantiate()
		_pai.add_child(no)
		return no

	func pegar(onde: Vector2) -> Node2D:
		while not livres.is_empty() and not is_instance_valid(livres.back()):
			livres.pop_back()  # um queue_free() antigo liberou o nó já guardado
		var no: Node2D = _criar() if livres.is_empty() else livres.pop_back()  # se criados subir em jogo, aumente o tamanho
		no.position = onde
		no.show()
		no.process_mode = Node.PROCESS_MODE_INHERIT
		if no is RigidBody2D:  # depois que andou, o corpo rígido ignora position e volta para onde foi guardado
			PhysicsServer2D.body_set_state(no.get_rid(), PhysicsServer2D.BODY_STATE_TRANSFORM, no.global_transform)
		return no

	func devolver(no: Node2D) -> void:
		_guardar.call_deferred(no)  # só no fim do quadro: em um sinal de colisão, o Godot se recusa a tirar o corpo da física

	func _guardar(no: Node2D) -> void:
		if no.process_mode == Node.PROCESS_MODE_DISABLED:
			return  # já guardado: a bala tocou dois alvos no mesmo quadro
		no.hide()
		no.process_mode = Node.PROCESS_MODE_DISABLED  # interrompe scripts, timers e animação, e tira o corpo da física
		livres.append(no)
```

- Chame `devolver` de qualquer lugar, inclusive no `area_entered` ou `body_entered` da bala: ela só é guardada no fim do quadro. Mudar `process_mode` direto nesses sinais dá erro no Godot, e a bala some da tela mas continua acertando.
- Já `pegar` pode criar um nó, e isso o Godot recusa nesses sinais. Se a piscina puder estar vazia ali, como a do efeito que nasce quando o tiro acerta, use `efeitos.pegar.call_deferred(onde)`.
- Guardado, o objeto sai da física sozinho, porque `disable_mode` vem em `DISABLE_MODE_REMOVE`. Não precisa mexer no `disabled` da colisão.
- A classe não conhece o seu estado: ao pegar, zere vida, alvo e velocidade. Em `RigidBody2D`, zere também `angular_velocity` e `rotation`, senão o caixote renasce tombado e girando.
