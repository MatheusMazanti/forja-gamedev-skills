# Erros de Godot com C#, e o que querem dizer

**Prova:** cada mensagem foi provocada à parte, em 30/12/2026, no Godot 4.8 com .NET e no SDK 10.0.116. O texto é o que aparece, em inglês, com `DOTNET_CLI_UI_LANGUAGE=en`.

Leia o **primeiro** erro. Um tipo que não compila arrasta dezenas de outros, e os analisadores da engine (GD) só falam quando o C# básico passa.

## Ao compilar

| Código | Mensagem, em resumo | Causa e conserto |
|---|---|---|
| NETSDK1045 | SDK does not support targeting .NET 10.0 | o SDK é o 8 ou o 9: instale o 10 |
| NU1202 | GodotSharp 4.8.0 is not compatible with net8.0 | `.csproj` antigo: `<TargetFramework>net10.0</TargetFramework>` |
| 0 Error(s), e nada mudou | "Unable to find a project to restore" no meio | a solução está vazia: `dotnet build Jogo.csproj` |
| GD0001, GD0002 | Missing partial modifier | falta `partial` na classe, ou na classe que a contém |
| GD0101, GD0103 | exported member is static / read-only | `[Export]` pede `{ get; set; }`, sem `static` nem `readonly` |
| GD0102 | type of the exported member is not supported | `List`, `Dictionary` do .NET, `decimal` e `Action` não vão ao Inspector: use `Godot.Collections` |
| GD0107 | Types not derived from Node should not export Node | `Resource` não guarda nó: exporte `NodePath` ou `PackedScene` |
| GD0201 | name of the delegate must end with 'EventHandler' | `[Signal] public delegate void MorreuEventHandler();` |
| GD0202 | parameter of the signal is not supported | o parâmetro não cabe em `Variant` |
| GD0301 | must be a Variant compatible type | `Godot.Collections.Array<T>` com `T` do .NET |
| GD0401, GD0402 | must derive from GodotObject / must not be generic | `[GlobalClass]` em classe comum ou genérica |
| CS0115 | `_Process(float)`: no suitable method to override | exemplo de Godot 3: o `delta` é `double` |
| CS1612 | Cannot modify the return value of 'Position' | `Position = Position with { X = 1f };` |
| CS0266, CS0664, CS0019 | double to float; '*' on 'Vector3' and 'double' | `(float)delta` e `9.8f` |
| CS0266 | cannot convert 'Node' to 'Label', ou 'Variant' to 'int' | `GetNode<Label>("L")`; `.AsInt32()` |
| CS0079 | event can only appear on the left hand side of += | sinal não usa `Invoke`: `EmitSignal(SignalName.X)` |
| CS0104 | 'Timer' is an ambiguous reference | `Godot.Timer` |
| CS0246 | 'KinematicBody' could not be found | nome de Godot 3, classe de GDExtension, ou falta `using Godot;` |
| CS0246 em `NUnit` | could not be found | o jogo está compilando os testes: `<Compile Remove="testes/**" />` |
| CS4033 | 'await' only within an async method | `public override async void _Ready()` |
| CS8618 (aviso) | Non-nullable property must contain a non-null value | campo que o Inspector preenche: `= null!;` |
| CS4014 (aviso) | call is not awaited | leve a sério: exceção em `Task` solta some |

## Ao abrir o jogo

| Mensagem | Causa |
|---|---|
| Cannot instantiate C# script because the associated class could not be found | não compilou; ou classe, arquivo, `assembly_name` e `.csproj` com nomes diferentes. Rode o `conferir_csharp.py` |
| Failed to create an autoload, script ... is not compiling | o `--import` rodou antes do `dotnet build` |
| Could not find type "Nave" in the current scope (no `.gd`) | falta `[GlobalClass]`, ou importar depois de compilar |
| No loader found for resource: res://X.cs | é o Godot comum. Use o `mono` |
| You must install or update .NET ... version '10.0.0', e a engine cai | a engine não achou o .NET 10: veja `dotnet --list-sdks`, ou aponte `DOTNET_ROOT` |
| .NET: Assemblies not found, e o jogo exportado cai | falta a pasta `data_...` ao lado do executável |
| ObjectDisposedException em um sinal | quem ouvia foi liberado sem `-=` |
| ObjectDisposedException depois de um `await` | `Task.Delay` voltou com o nó morto: `if (!IsInstanceValid(this)) return;` |
| InvalidCastException em `GetNode<T>` | o nó existe e é de outro tipo, ou o script dele não compilou |
| Signal ... is already connected | `+=` duas vezes no mesmo sinal da engine. No sinal feito em C#, não há erro: ele dispara duas vezes |

A página de cada GD está na [documentação da 4.8](https://github.com/godotengine/godot-docs/tree/4.8/tutorials/scripting/c_sharp/diagnostics), aberta em 30/12/2026.

Continua estranho? Apague `.godot/mono` e compile de novo. Essa pasta não vai para o Git; `.csproj`, `.sln` ou `.slnx` e os `.cs.uid` vão.
