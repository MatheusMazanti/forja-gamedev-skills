---
name: object-pooling
description: Reaproveita balas, faíscas, inimigos e textos de dano em vez de criar e destruir, eliminando engasgos de coleta de lixo e de instanciação. Use quando o jogo engasga ao atirar ou explodir, em bullet hell e survivors-like, ou quando pedirem "object pool", "piscina de objetos" ou "garbage collector".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: script, godot
---

# Object pooling

Criar um inimigo no meio da ação aloca memória, monta componentes e, mais tarde, cobra a limpeza. A piscina faz isso no carregamento: guarda objetos prontos, empresta e recebe de volta. O ganho é um quadro estável, não uma média maior.

## Quando usar

- Coisas que nascem e morrem às dezenas por segundo.
- `performance-triage` mostrou engasgos regulares, ou no instante do disparo.

**Não é esta skill:** partículas só visuais (`particles`, que nem cria objetos); lentidão constante (`draw-call-batching`).

## Peça assim

> Crie uma piscina para **[faíscas]** com **[300]** objetos, criados no carregamento. Função de limpeza que zera todo o estado: posição, velocidade, vida, alvo, cor, temporizadores e sinais. Devolver duas vezes não pode guardar o mesmo objeto em dobro. Registre o pico de uso e quantas vezes a piscina faltou. Mostre os engasgos antes e depois, no mesmo teste.

## Como fazer

1. **Meça o pico.** Tamanho = nascimentos por segundo × vida em segundos, mais 20%. Dez por quadro a 60 FPS, vivendo 0,5 s, são 300.
2. **Crie tudo no carregamento**, atrás da tela de abertura.
3. **Escreva a limpeza primeiro.** Quase todo defeito de piscina é estado antigo: inimigo que nasce com a vida ou o alvo do anterior.
4. **Desative de verdade:** fora da física, do desenho e da atualização.
5. **Decida a falta:** crescer (e registrar), recusar ou reciclar o mais antigo. Para faísca, reciclar é invisível. Para inimigo, cresça.
6. **Confirme o ganho.** Em objeto pequeno, a linguagem já é rápida. Multiplique os nascimentos por quadro pelo custo de cada um antes de escrever a piscina.

## Script

[scripts/piscina.mjs](scripts/piscina.mjs) traz a classe `Piscina`, com proteção contra devolução dupla e contagem de pico e faltas, e um medidor:

```bash
node scripts/piscina.mjs --medir
```

Medido aqui (Node 22, 400 objetos por quadro, 3 mil quadros): sem piscina, 36 coletas e 58 ms no total; com piscina, 4 coletas e 14 ms. O pior quadro isolado **não** melhorou nesse teste, porque objetos pequenos em JavaScript são baratos. O ganho grande vem de objetos caros: malhas, corpos de física, nós de cena e prefabs.

```js scripts/piscina.mjs#uso
const faiscas = new Piscina(
  () => ({ x: 0, y: 0, vx: 0, vy: 0, vida: 0, alvo: null }),       // criar
  (f) => { f.x = f.y = f.vx = f.vy = f.vida = 0; f.alvo = null; }, // limpar tudo
  300);
const f = faiscas.pegar();
// ...quando a vida acaba:
faiscas.devolver(f); // depois disto, ninguém mais pode guardar referência a f
```

### Godot 4 (testado em `demo/teste.gd`)

GDScript não tem coleta de lixo: o custo é instanciar a cena. Medido no 4.8, com o jogo rodando sem janela, em um Xeon de 2,3 GHz. São 500 objetos por rodada, e a conta inclui nascer e morrer:

| Cena | Instanciar e liberar | Pegar e devolver |
|---|---|---|
| Bala de 3 nós | 15 µs | 5 µs |
| Inimigo de 10 nós | 90 µs | 12 µs |

Faça a conta da sua cena: nascimentos por quadro × diferença. Trezentos inimigos por segundo são 5 por quadro, e a piscina economiza 0,4 ms: raramente vale o trabalho. Duzentos no mesmo quadro levam 10 ms só para nascer, contra menos de 2 ms com a piscina, e aí o engasgo some. Em celular, tudo isso custa mais: meça lá.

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

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** `UnityEngine.Pool.ObjectPool<T>`, com `collectionCheck` ligado em desenvolvimento.
- **Unreal:** atores são caros. Prefira componentes instanciados ou Niagara; se precisar de ator, desative colisão, tick e visibilidade.

## Verifique

- Jogue 5 minutos: o contador de faltas fica em zero e o de criados não sobe.
- Mate um inimigo congelado, envenenado e com alvo. O próximo que nascer precisa vir limpo.
- O p99 do tempo de quadro caiu, medido com `quadros.py` de `performance-triage`.
- `node scripts/piscina.mjs --teste` passa. Rode de novo se mexer na classe.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs object-pooling`.

## Armadilhas

- **Usar depois de devolver:** a bala ainda guarda o inimigo que já virou outro. Compare um número de geração, ou limpe as referências.
- **Sinal ou listener conectado de novo a cada empréstimo:** o dano dobra a cada reuso.
- **Trilha e partícula presas ao objeto** riscam a tela ao reaparecer em outro lugar. Reinicie-as.
- **Piscina para tudo** ocupa memória sem motivo.

## Skills vizinhas

`performance-triage` diz se o engasgo é este. `particles` evita objetos. `game-architecture` define quem é dono da piscina.
