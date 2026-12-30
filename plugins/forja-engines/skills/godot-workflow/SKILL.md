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

> Projeto Godot **[4.8]**, GDScript com tipos. Implemente **[porta que abre com chave]**. Antes de usar um método que não tenha certeza, confira com `ClassDB`. Crie cenas por script, não editando `.tscn` à mão. Rode `--import`, depois o teste sem janela, e leia a saída inteira procurando `SCRIPT ERROR`. Mostre uma captura.

## Comandos

```bash
godot --headless --import --path .                               # importa assets; rode em cópia nova e ao somar arquivos
godot --headless --path . --check-only --script res://jogador.gd # só confere a sintaxe
godot --headless --fixed-fps 60 --path . --script res://testes/t.gd # roda mais rápido que o tempo real
godot --headless --path . --export-release "Web" build/index.html   # exige modelos de exportação da mesma versão
```

Para testar muitas partidas, passe a semente depois de `--`, leia com `OS.get_cmdline_user_args()` e abra um processo por semente. No fim, imprima um resumo do estado: a mesma semente precisa dar o mesmo resumo. Sem `--fixed-fps`, 20 s de jogo levam 20 s.

O Godot pode sair com código 0 mesmo com erro em script. Falhe também se a saída tiver `SCRIPT ERROR` ou `Parse Error`. O `--import` não acusa o script quebrado que nenhuma cena usa: passe cada um pelo `--check-only`.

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
4. **Use tipos** em variáveis e funções, e ligue dois avisos como erro. Só com os tipos, `corpo.pular_alto()` em um `CharacterBody3D` ainda passa no `--check-only` e quebra no meio do jogo. Com este trecho no `project.godot`, o nome inventado já reprova ali:

```ini demo/avisos.cfg#avisos
[debug]

; 2 trata o aviso como erro. A pasta addons/ fica de fora.
gdscript/warnings/unsafe_method_access=2
gdscript/warnings/unsafe_property_access=2
```

   Em projeto antigo e sem tipos, os dois acusam muita coisa: ponha tipos primeiro.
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

## Novidades do 4.8 que mudam o trabalho

Lançado em 10/12/2026. `Trail3D` faz rastros sem addon. C# agora exige .NET 10. Há streaming de textura no Forward+ e no Mobile, desligado de fábrica (`rendering/textures/streaming/enabled`). Renomear símbolos em GDScript é experimental, e o próprio editor avisa que pode perder dados: faça commit antes.

## O que foi executado aqui

- **Sem janela, em `demo/teste.gd`:** a consulta da API, os avisos como erro, cena montada por código, sinais, `queue_free`, os comandos `--import`, `--check-only` e `--fixed-fps`, a saída 0 com script quebrado e a tabela de Godot 3 para 4. Da linha do `TileMap`, só que a classe nova existe.
- **Com janela, em `demo/teste_render.gd`:** a tabela de renderizadores.
- **Não executado:** a exportação, que pede os modelos da mesma versão, e C#. As novidades do 4.8 vêm do [changelog oficial](https://github.com/godotengine/godot/blob/4.8-stable/CHANGELOG.md), lido em 29/12/2026, e dos avisos do editor.

## Verifique

- Apague a pasta `.godot`, rode o `--import` e depois `godot --headless --path . --quit`, que abre a cena principal por um quadro. Nenhuma das duas saídas tem `SCRIPT ERROR` nem `Parse Error`.
- Escreva de propósito um método que não existe: o `--check-only` reprova.
- A exportação foi rodada no aparelho alvo ainda no primeiro mês.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs godot-workflow`.

## Armadilhas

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

`automated-playtest` monta os testes. `ci-builds` exporta sozinho. `engine-mcp` se precisar controlar o editor aberto.
