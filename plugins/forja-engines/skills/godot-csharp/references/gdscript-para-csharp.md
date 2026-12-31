# De GDScript para C#, e as duas juntas

**Prova:** a coluna de C# foi compilada e rodada à parte, em 30/12/2026, no Godot 4.8 com .NET e no SDK 10.0.116. A bancada do repositório repete os blocos de código, e não a tabela. O que muda **sem** erro de compilação está na tabela do `SKILL.md`.

## Os nomes

A regra: a API da engine passa de `snake_case` para `PascalCase`, e `get_x()` com `set_x()` viram a propriedade `X`. A exceção é o **texto** que vai para a engine: `Set`, `Get`, `Call`, `Connect` e o caminho do `TweenProperty` continuam em `snake_case` para o que é dela, e usam o nome do C# para o que é seu.

| GDScript | C# |
|---|---|
| `class_name Nave extends Node2D` | `[GlobalClass] public partial class Nave : Node2D`, em `Nave.cs` |
| `@tool` | `[Tool]` |
| `@export var vida := 3` | `[Export] public int Vida { get; set; } = 3;` |
| `@export_range(0, 10, 0.5) var raio` | `[Export(PropertyHint.Range, "0,10,0.5")] public float Raio { get; set; }` |
| `@export var cenas: Array[PackedScene]` | `[Export] public Godot.Collections.Array<PackedScene> Cenas { get; set; } = [];` |
| `@onready var arma = $Arma` | campo, e `_arma = GetNode<Arma>("Arma")` no `_Ready` |
| `%Unico` | `GetNode<Sprite2D>("%Unico")` |
| `func _init()` | o construtor, sem parâmetro obrigatório |
| `signal morreu(pontos: int)` | `[Signal] public delegate void MorreuEventHandler(int pontos);` |
| `morreu.emit(3)` | `EmitSignal(SignalName.Morreu, 3)`; `Morreu.Invoke(3)` não compila |
| `x.morreu.connect(f)` e `disconnect` | `x.Morreu += F` e `x.Morreu -= F` |
| `x.morreu.connect(f, CONNECT_ONE_SHOT)` | `x.Connect(Alvo.SignalName.Morreu, Callable.From<int>(F), (uint)GodotObject.ConnectFlags.OneShot)` |
| `f.bind(3)` | `() => F(3)` |
| `var p = await x.morreu` | `int p = (await ToSignal(x, Alvo.SignalName.Morreu))[0].AsInt32();` |
| `await get_tree().process_frame` | `await ToSignal(GetTree(), SceneTree.SignalName.ProcessFrame);` |
| `add_child.call_deferred(x)` | `CallDeferred(MethodName.AddChild, x)` |
| `forma.set_deferred("disabled", true)` | `forma.SetDeferred(CollisionShape2D.PropertyName.Disabled, true)` |
| `preload("res://a.tscn")` | `[Export] PackedScene`, ou `GD.Load<PackedScene>("res://a.tscn")` no `_Ready` |
| `cena.instantiate()` | `cena.Instantiate<Inimigo>()` |
| `tween.tween_property(x, "position:y", 9, 0.5)` | `tween.TweenProperty(x, "position:y", 9f, 0.5)`, ainda em `snake_case` |
| `is_instance_valid(x)` | `GodotObject.IsInstanceValid(x)`; dentro de um nó, `IsInstanceValid(x)` |
| `print(a)`, `push_error(a)` | `GD.Print(a)`, `GD.PushError(a)` |
| `Vector2.ZERO`, `Vector2(1, 0)` | `Vector2.Zero`, `new Vector2(1f, 0f)` |
| `Color()` | `Colors.Black`; `new Color()` é transparente |
| `lerp`, `clamp`, `deg_to_rad`, `PI` | `Mathf.Lerp`, `Mathf.Clamp`, `Mathf.DegToRad`, `Mathf.Pi` |
| `PackedVector2Array` | `Vector2[]` |
| `Array`, `Dictionary` | dentro do seu código, `List<T>` e `Dictionary<K, V>` do .NET. Para falar com a engine ou com `[Export]`, os de `Godot.Collections` |
| `Placar.pontos`, autoload | `GetNode<Placar>("/root/Placar").Pontos`, guardado em campo |
| `EditorInterface.x()` | `EditorInterface.Singleton.X()` |

`System.IO` não entende `res://` nem `user://`. Use `Godot.FileAccess`, ou passe por `ProjectSettings.GlobalizePath`.

`using System;` junto com `using Godot;` deixa `Timer`, `Environment`, `Range`, `Array` e `FileAccess` ambíguos, conforme os `using` do arquivo (CS0104). Escreva `Godot.Timer`, ou ponha `using Timer = Godot.Timer;` no topo.

A lista completa, com as funções globais e as de texto, está na [documentação da 4.8](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/scripting/c_sharp/c_sharp_differences.rst), aberta em 30/12/2026.

## A cena também muda

O `.tscn` e o `.tres` guardam os nomes em texto, e a engine ignora calada o que a classe não tem. Só o nome errado de sinal imprime `ERROR`. Troque em cada arquivo que usava o `.gd` e nas cenas que **instanciam** a convertida:

| No arquivo | Depois |
|---|---|
| `[ext_resource type="Script" uid="uid://..." path="res://heroi.gd" id="1"]` | `path="res://Heroi.cs"`, **sem** o `uid`. O antigo vale mais que o caminho: com o `.gd` ainda na pasta, a cena roda o `.gd` |
| `velocidade = 350.0` | `Velocidade = 350.0`, o nome exato no C# |
| `[connection signal="morreu" ... method="_ao_morrer"]` | `signal="Morreu"` e `method="AoMorrer"`. Sinal da engine (`timeout`) fica como está |
| animação: `NodePath(".:velocidade")` e `"method": &"_passo"` | `NodePath(".:Velocidade")` e `&"Passo"` |

Faça isso **antes de salvar a cena no editor**: regravar apaga de vez o valor e a ligação de sinal que ele não reconheceu. Depois, `conferir_csharp.py` aponta o que sobrou, menos nas animações.

## As duas linguagens no mesmo projeto

O GDScript usa a classe de C# com tipo, desde que ela tenha `[GlobalClass]` e o projeto tenha sido compilado **e depois** importado. Sem isso, `Could not find type "Nave" in the current scope`:

```gdscript demo/godot-csharp/piloto.gd#piloto
# Script em GDScript que usa a Nave, escrita em C#.
var resta := 0.0

func assumir(nave: Nave) -> void:       # o tipo existe por causa do [GlobalClass]
	nave.TanqueMudou.connect(func(r): resta = r)
	nave.Aceleracao = 100.0             # nomes como no C#, em PascalCase
	nave.Abastecer()
```

O C# enxerga o objeto de GDScript só como a classe da engine que ele estende. O resto vai por nome:

```csharp demo/godot-csharp/Testes.cs#chamar-gdscript
alvo.Connect("caiu", Callable.From<int>(p => pontos += p)); // sinal de GDScript só se liga por nome
int vida = alvo.Call("levar_dano", 3).AsInt32();            // snake_case, como está no .gd
```

- **Nome errado em `Call`** imprime erro e devolve vazio, que vira 0 em `AsInt32()`. Em `Get` e `Set`, nem o erro aparece.
- **Uma linguagem não herda da outra.** Combine por composição: um nó filho de cada.
- **Só passa o que cabe em `Variant`.** Método que recebe ou devolve `List<int>` some para o GDScript: use `int[]` ou `Godot.Collections.Array<int>`.
- **Escolha uma fronteira.** Um módulo inteiro em C#, com poucos métodos e sinais para fora, dá menos trabalho que alternar por arquivo: cada travessia perde a checagem de tipos.
- **Contas feitas:** um `.cs` no projeto já exige o Godot com .NET para todos da equipe e tira o navegador.
