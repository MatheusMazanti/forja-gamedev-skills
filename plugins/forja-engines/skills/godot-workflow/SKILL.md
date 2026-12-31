---
name: godot-workflow
description: Mostra como um agente cria, roda e testa jogos no Godot 4 pela linha de comando, sem quebrar cenas e sem inventar API antiga. Use em qualquer projeto Godot ou GDScript, com erro de "Parse Error", "Invalid call", cena vazia, sinal que não dispara, código de Godot 3, ou exportação que falha.
metadata:
  forja-origem: complementar
  forja-verificacao: godot, fonte
---

# Godot workflow

O Godot é a engine mais amigável para agentes: projeto em texto, um executável, tudo por comando. Os erros mais comuns vêm de memória velha, já que metade dos exemplos da internet é de Godot 3, e de editar `.tscn` à mão.

## Quando usar

- Qualquer tarefa em projeto com `project.godot`.

**Não é esta skill:** escolher a engine (`engine-choice`); os sistemas do jogo em si (`character-controller`, `enemy-ai` e outras).

## Peça assim

> Projeto Godot **[4.8]**, GDScript com tipos. Implemente **[porta que abre com chave]**. Antes de usar um método que não tenha certeza, confira com `ClassDB`. Crie cenas por script, não editando `.tscn` à mão. Rode `--import`, depois o `conferir.gd` e os testes pelo `rodar.gd`, e só siga com `OK` no fim dos dois. Mostre uma captura.

## Comandos

```bash
godot --headless --import --path .   # importa assets e registra os class_name; rode em cópia nova e ao somar arquivos
godot --headless --quit-after 600 --path . --script /caminho/da/skill/demo/conferir.gd 2>/dev/null   # todos os scripts de uma vez
godot --headless --fixed-fps 60 --quit-after 36000 --path . --script res://testes/rodar.gd -- res://testes/carta.gd
godot --headless --path . --export-pack "Web" build/jogo.zip        # mostra o que vai no jogo; não pede modelos
godot --headless --path . --export-release "Web" build/index.html   # exige modelos de exportação da mesma versão
```

**Só vale com `OK` no fim.** O Godot sai com código 0 mesmo quando o script quebra, e com `--quit-after` também. Falhe se a saída tiver `SCRIPT ERROR` ou `Parse Error`.

[demo/conferir.gd](demo/conferir.gd) lê todos os `.gd` do projeto e diz arquivo e linha de três coisas: o que não compila, o que o editor mostraria como aviso e o nome que não existe. Um projeto com mais de cem scripts leva 2 a 3 s. Ele supre duas faltas: o `--import` não acusa o script quebrado que nenhuma cena usa, e o `--check-only` reprova todo script certo que cita um autoload (`Identifier not found`).

Para testar muitas partidas, passe a semente depois de `--`, leia com `OS.get_cmdline_user_args()` e abra um processo por semente. No fim, imprima um resumo do estado: a mesma semente precisa dar o mesmo resumo. Sem `--fixed-fps`, 20 s de jogo levam 20 s.

## Teste que sempre sai

Um `SceneTree` passado direto em `--script` tem três armadilhas:

- **Qualquer erro antes do `quit()` prende o processo para sempre,** com a tela vazia: uma classe que não compila basta. O `--quit-after` limita os quadros, mas sai com código 0. Laço infinito, só um limite de fora resolve: `timeout 60 godot ...` no Linux.
- **Ele é compilado antes de os autoloads existirem.** Se citar pelo nome uma classe que usa um autoload, dá `Identifier not found`, e o teste inteiro cai.
- **No `_initialize()`, a árvore ainda não começou.** Som não toca e `global_position` dá erro até o primeiro `await process_frame`.

Copie [demo/rodar.gd](demo/rodar.gd) para `testes/` e abra os testes por ele. O teste vira um `Node` comum, que cita o que quiser:

```gdscript demo/rodar.gd#rodar
extends SceneTree
# Roda testes que citam qualquer classe e autoload do projeto. Cada um é um arquivo com `extends Node` e `func testar() -> void`, que acusa a falha com push_error().
#   godot --headless --fixed-fps 60 --quit-after 36000 --path . --script res://testes/rodar.gd -- res://testes/carta.gd res://testes/loja.gd
# Sai com 0 só se todos foram até o fim sem erro nenhum no console, nem da engine.

class Vigia extends Logger:
	var erros := 0
	func _log_error(_funcao: String, _arquivo: String, _linha: int, _texto: String, _motivo: String, _editor: bool, tipo: int, _pilha: Array[ScriptBacktrace]) -> void:
		erros += int(tipo != ERROR_TYPE_WARNING)

var vigia := Vigia.new()
var faltam := OS.get_cmdline_user_args()

func _initialize() -> void:
	OS.add_logger(vigia)
	if faltam.is_empty():
		push_error("diga os testes depois de --")
	await process_frame # antes disto, os nós ainda não estão na árvore: som não toca e global_position dá erro
	while faltam:
		var codigo: GDScript = load(faltam[0]) # agora os autoloads existem. Classe citada pelo nome neste arquivo seria compilada antes deles
		if not codigo or not codigo.can_instantiate(): # não achou ou não compila: o motivo já saiu no console
			break
		var teste: Node = codigo.new()
		root.add_child(teste)
		await teste.testar()
		teste.free()
		faltam.remove_at(0)
	for no in root.get_children(): # sair com som tocando acusa "ObjectDB instances were leaked at exit"
		no.queue_free() # e não free(), que recusa o autoload que ainda faz conta em outra linha de execução
	await process_frame
	OS.delay_msec(200) # quem solta o som é a linha do áudio, que anda no relógio de verdade, e não no do --fixed-fps
	await process_frame
	quit()

func _finalize() -> void: # o --quit-after também termina aqui, e sozinho ele sai com 0
	var parou := " Parou em %s." % faltam[0] if faltam else ""
	print("FALHOU: %d erro(s).%s" % [vigia.erros, parou] if vigia.erros or faltam else "OK")
	quit(1 if vigia.erros or faltam else 0)
```

O teste:

```gdscript demo/exemplo_carta.gd#exemplo
extends Node
# testes/carta.gd: Carta é uma classe do jogo, com um autoload dentro.

func testar() -> void:
	var carta := Carta.new()
	get_tree().root.add_child(carta)
	await get_tree().create_timer(1.0).timeout # com --fixed-fps, 1 s de jogo passa em poucos ms
	var dano := carta.jogar()
	if dano != 3:
		push_error("a carta deu %d de dano, e não 3" % dano)
	carta.free()
```

Para clicar, tocar e tirar foto da tela, a parte de Godot de `automated-playtest`.

## Como fazer

1. **Confira a versão** com `godot --version` e em `config/features` no projeto.
2. **Confirme a API antes de usar.** Vale mais que a memória. Este script responde em um décimo de segundo:

```gdscript demo/consulta.gd#consulta
extends SceneTree
# Diz o que existe na versão instalada:
#   godot --headless --path . --script consulta.gd -- CharacterBody3D KinematicBody

func _initialize() -> void:
	for classe in OS.get_cmdline_user_args():
		if not ClassDB.class_exists(classe):
			print(classe, ": não existe nesta versão")
			continue
		for metodo in ClassDB.class_get_method_list(classe, true): # true: sem os métodos herdados
			print("%s.%s(%s)" % [classe, metodo.name, ", ".join(metodo.args.map(func(a): return a.name))])
	quit()
```

   Para as duas classes do exemplo, ele mostra `CharacterBody3D.move_and_slide()`, sem argumento nenhum, e `KinematicBody: não existe nesta versão`.

3. **Crie cenas por código** e salve com `PackedScene`. Todo nó precisa de `owner = raiz`, senão some ao salvar, sem aviso.
4. **Use tipos** em variáveis e funções, e rode o `conferir.gd` a cada mudança. Só com os tipos, `corpo.pular_alto()` em um `CharacterBody3D` ainda compila e quebra no meio do jogo; ele diz `pular_alto não existe em CharacterBody3D`. Nome que existe em outro script do projeto passa.
   **Não ligue `unsafe_method_access` nem `unsafe_property_access` como erro** no `project.godot`. Os dois acusam também o certo: todo estado em `Dictionary`, todo JSON e `evento.keycode` depois de `evento is InputEventKey`. Medido em 30/12/2026 com os 118 scripts das skills da Forja: 49 deixariam de compilar, e nenhum tinha nome inventado. O `conferir.gd` usa os dois por dentro e só mostra o nome que ninguém tem.
5. **Ligue sinais por código:** `botao.pressed.connect(_ao_apertar)`.
6. **Separe regras de nós** (`game-architecture`), para testar sem cena.
7. **Física em `_physics_process`**, desenho em `_process`.

## De Godot 3 para 4

| Antigo | Atual |
|---|---|
| `move_and_slide(vel, up)` | `velocity = ...; move_and_slide()` |
| `yield(x, "sinal")` | `await x.sinal` |
| `export var` / `onready var` | `@export var` / `@onready var` |
| `connect("sinal", self, "f")` | `sinal.connect(f)` |
| `KinematicBody`, `Spatial` | `CharacterBody3D`, `Node3D` |
| `instance()` | `instantiate()` |
| `TileMap` com camadas | `TileMapLayer`, um nó por camada |

## O que cada renderizador não faz

Medido no Godot 4.8: `demo/teste_render.gd` liga um recurso por vez nos três métodos e conta os pixels que mudam. Onde não há suporte, a imagem fica idêntica.

| Recurso | Só funciona em |
|---|---|
| SSR, SSIL, SDFGI, VoxelGI, névoa volumétrica, subsurface, TAA | Forward+ |
| SSAO | Forward+ e Compatibility |
| Trilhas e subemissores de partícula, FXAA/SMAA, desfoque de campo | Forward+ e Mobile |

Quase todos avisam no console quando são ignorados. O VoxelGI não: no Mobile o `bake()` roda até o fim, sem erro, e a luz não aparece. A [documentação da classe](https://github.com/godotengine/godot/blob/4.8-stable/doc/classes/VoxelGI.xml) confirma que ele é só do Forward+ (lida em 29/12/2026).

A exportação para web usa o Compatibility. Escolha o renderizador antes de escolher os efeitos.

## O que entra no jogo exportado

De fábrica, entra tudo que o editor importa, usado ou não: a captura do README, as fotos de teste e a pasta `testes/` inteira. Uma captura em JPG de 179 KB virou 674 KB dentro do jogo. E fica de fora, sem aviso, o que o editor não conhece, como `.txt` e extensão própria: o `FileAccess` que lê o arquivo no editor só falha no jogo exportado. `.json` entra.

- **O que não é do jogo** (captura, documento, foto de teste) mora em pasta com um arquivo vazio chamado `.gdignore`: o editor não importa nada dela. A pasta `build/` também precisa de um.
- **Teste e dado com extensão própria** se resolvem no filtro. Este `export_presets.cfg`, na raiz do projeto, basta para o `--export-pack`:

```ini demo/export_presets.cfg#exportar
[preset.0]

name="Web"
platform="Web"
export_filter="all_resources"
include_filter="*.txt"
exclude_filter="testes/*, capturas/*"

[preset.0.options]

variant/thread_support=false
```

Confira com `unzip -l build/jogo.zip`: nenhuma linha com `testes/`, `capturas/` nem imagem que o jogo não usa.

## Novidades do 4.8 que mudam o trabalho

Lançado em 10/12/2026. `Trail3D` faz rastros sem addon. C# agora exige .NET 10. Há streaming de textura no Forward+ e no Mobile, desligado de fábrica (`rendering/textures/streaming/enabled`). Renomear símbolos em GDScript é experimental, e o próprio editor avisa que pode perder dados: faça commit antes.

## O que foi executado aqui

- **Sem janela, em `demo/teste.gd`:** a consulta da API, o `conferir.gd`, o `rodar.gd` e cada armadilha do `--script`, cena montada por código, sinais, `queue_free`, os comandos `--import`, `--check-only`, `--fixed-fps` e `--quit-after`, a saída 0 com script quebrado e a tabela de Godot 3 para 4. Da linha do `TileMap`, só que a classe nova existe.
- **Com janela, em `demo/teste_render.gd`:** a tabela de renderizadores.
- **No pacote do `--export-pack`:** o que entra e o que o filtro tira.
- **Não executado:** a exportação completa, que pede os modelos da mesma versão, e C#. As novidades do 4.8 vêm do [changelog oficial](https://github.com/godotengine/godot/blob/4.8-stable/CHANGELOG.md), lido em 29/12/2026, e dos avisos do editor.

## Verifique

- Apague a pasta `.godot`, rode o `--import` e depois `godot --headless --path . --quit`, que abre a cena principal por um quadro. Nenhuma das duas saídas tem `SCRIPT ERROR` nem `Parse Error`.
- O `conferir.gd` termina com `OK`. Escreva de propósito um método que não existe: ele acusa arquivo e linha.
- Ponha um erro de propósito em um teste: o `rodar.gd` sai com 1, e não fica preso.
- A lista do `--export-pack` só tem o que é do jogo.
- A exportação foi rodada no aparelho alvo ainda no primeiro mês.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs godot-workflow`.

## Armadilhas

- **Sair com som tocando** acusa `ObjectDB instances were leaked at exit` em umas 9 de cada 10 vezes (medido). O `rodar.gd` já cuida disso no teste. No jogo, chame `parar_tudo()`, de `sound-mix`, antes do `get_tree().quit()`.
- **Versionar `.godot/`.** Não versione. Versione os arquivos `.import` e `.uid`.
- **`get_node` em `_init`:** os filhos ainda não existem. Use `@onready`.
- **Física padrão:** em projeto criado à mão, `DEFAULT` não é Jolt. Veja `jolt-physics`.
- **`queue_free()` e usar no mesmo quadro:** o nó só some no fim do quadro. Até lá, `is_instance_valid(no)` devolve `true`, e o inimigo morto ainda leva tiro. Cheque as duas coisas:

```gdscript demo/teste.gd#vivo
# Serve para nó, recurso ou variável de um objeto que já sumiu.
func vivo(no) -> bool:
	return is_instance_valid(no) and not no.is_queued_for_deletion()
```

  Teste o nó que recebeu o `queue_free()`: a marca não desce para os filhos, e a área de dano do inimigo removido ainda conta como viva. Se a colisão entrega a área, teste o inimigo, com `vivo(area.get_parent())`.

## Skills vizinhas

`automated-playtest` joga pela interface, com clique, toque e foto. `ci-builds` exporta sozinho. `engine-mcp` se precisar controlar o editor aberto.
