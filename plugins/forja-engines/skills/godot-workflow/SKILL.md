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

O Godot pode sair com código 0 mesmo com erro em script. Falhe também se a saída tiver `SCRIPT ERROR` ou `Parse Error`.

## Como fazer

1. **Confira a versão** com `godot --version` e em `config/features` no projeto.
2. **Confirme a API antes de usar.** Vale mais que a memória:

```gdscript
print(ClassDB.class_exists("Trail3D"), ClassDB.class_get_method_list("Node3D", true).map(func(m): return m.name))
```

3. **Crie cenas por código** e salve com `PackedScene`. Todo nó precisa de `owner = raiz`, senão some ao salvar, sem aviso. O teste desta skill demonstra isso.
4. **Use tipos** em variáveis e funções. O erro aparece na compilação e não no meio do jogo.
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

Mensagens do próprio Godot 4.8:

| Recurso | Só funciona em |
|---|---|
| SSR, SSIL, SDFGI, névoa volumétrica, subsurface, TAA | Forward+ |
| SSAO | Forward+ e Compatibility |
| Trilhas e subemissores de partícula, FXAA/SMAA, desfoque de campo | Forward+ e Mobile |
| VoxelGI | Forward+ e Mobile |

A exportação para web usa o Compatibility. Escolha o renderizador antes de escolher os efeitos.

## Novidades do 4.8 que mudam o trabalho

Lançado em 10/12/2026. `Trail3D` faz rastros sem addon. C# agora exige .NET 10. Há streaming de textura no Forward+ e no Mobile. Renomear símbolos em GDScript é experimental; confira o resultado.

## Verifique

- `node bancada/godot.mjs godot-workflow` passa.
- O projeto abre sem erro depois de apagar a pasta `.godot` e importar de novo.
- A exportação foi rodada no aparelho alvo ainda no primeiro mês.

## Armadilhas

- **Versionar `.godot/`.** Não versione. Versione os arquivos `.import` e `.uid`.
- **`get_node` em `_init`:** os filhos ainda não existem. Use `@onready`.
- **Física padrão:** em projeto criado à mão, `DEFAULT` não é Jolt. Veja `jolt-physics`.
- **`queue_free()` e usar no mesmo quadro:** cheque `is_instance_valid(no)`.

## Skills vizinhas

`automated-playtest` monta os testes. `ci-builds` exporta sozinho. `engine-mcp` se precisar controlar o editor aberto.
