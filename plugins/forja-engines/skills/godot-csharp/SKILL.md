---
name: godot-csharp
description: Guia o Godot 4.8 em C#, do SDK do .NET 10 ao jogo exportado, com as falhas que a engine não acusa. Use em project.godot com .csproj, com "class could not be found", GD0001, CS1612, [Signal], ObjectDisposedException, coleta de lixo travando, exportado sem o C#, ou ao passar GDScript para C#.
metadata:
  forja-origem: complementar
  forja-verificacao: script, fonte
---

# Godot com C#

C# no Godot é completo no PC, experimental no celular e não existe no navegador. Os erros de sintaxe o compilador pega. Os caros são os outros: a engine abre com código velho, sem o script, ou é exportada sem o C#, e sai com código 0.

O código daqui rodou à parte, em 30/12/2026, no Godot 4.8 com .NET para Linux, sem janela, com o SDK 10.0.116. Ele não foi executado pela bancada do repositório, que ainda não tem esse Godot. O projeto inteiro, com os testes, está em `demo/godot-csharp/`: copie para começar.

## Quando usar

- Projeto com `project.godot` e `.csproj`, ou decisão entre C# e GDScript.
- O nó existe na cena e o script dele não roda, ou a mudança no `.cs` não aparece.
- Tradução de GDScript para C#.

**Não é esta skill:** cenas, comandos gerais e testes em GDScript (`godot-workflow`); C# da Unity (`unity-workflow`); escolher a engine (`engine-choice`).

## Peça assim

> Projeto de Godot **[4.8, .NET]** em C#. Implemente **[um tanque de combustível que acaba]**. A regra fica em classe comum, testada com `dotnet test`; o nó só lê a entrada e aplica. Compile com `dotnet build` antes de cada execução, porque a engine roda a DLL velha sem avisar. Depois rode o `conferir_csharp.py` e o `Testes.cs` sem janela. No `_Process`, zero texto solto em `Input` e `GetNode`, e no máximo **[64]** bytes por quadro no medidor. Mostre as três saídas e, se houver exportação, o jogo exportado abrindo.

## C# ou GDScript

| Escolha C# | Fique no GDScript |
|---|---|
| a equipe já escreve C# e usa um IDE | o jogo precisa abrir no navegador |
| muita regra e conta que quase não chama a engine | o jogo é uma sequência de chamadas à engine |
| você quer pacotes do NuGet e testes com NUnit | o projeto vive de addons e extensões |

O que se perde com C#, conferido na [documentação da 4.8](https://github.com/godotengine/godot-docs/tree/4.8/tutorials/scripting/c_sharp), aberta em 30/12/2026, e no executável:

- **Navegador:** não exporta. O editor com .NET recusa o alvo Web até em projeto só de GDScript: para ele, use o Godot comum.
- **Celular:** Android e iOS são experimentais. visionOS não existe.
- **Extensões (GDExtension):** a classe não vira tipo. `new ClasseDaExtensao()` dá CS0246, e sobra `ClassDB.Instantiate("Classe").As<Node>()` com `Call("metodo")`.
- **Exemplos:** dos 140 projetos em [godot-demo-projects](https://github.com/godotengine/godot-demo-projects), 6 são de C#. A documentação, sim, tem os dois lados: 871 trechos em C# e 930 em GDScript.
- **Editor embutido** sem autocompletar, e nada de `preload` nem `@onready`.

Velocidade não decide: a documentação põe as duas na mesma ordem de grandeza. C# ganha na conta pura e perde quando chama a engine o tempo todo. Dá para misturar no mesmo projeto, mas um `.cs` já fecha a porta do navegador.

## Como fazer

1. **Instale os dois.** O pacote da engine é o que traz `mono` no nome, e `godot --version` responde `4.8.stable.mono...`. O SDK é o do .NET 10, de 64 bits: a 4.8 não aceita o 8.
2. **Crie os três arquivos à mão.** Pela linha de comando, a engine não cria: `--build-solutions` sem `.csproj` termina com código 0 e nada feito.

   `Jogo.csproj`, ao lado do `project.godot`:

```xml
<Project Sdk="Godot.NET.Sdk/4.8.0">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <EnableDynamicLoading>true</EnableDynamicLoading>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <!-- Sem isto, o jogo tenta compilar os testes e não acha o NUnit. -->
    <Compile Remove="testes/**" />
  </ItemGroup>
</Project>
```

   No `project.godot`, o nome que a engine procura, e um `Jogo.slnx` que cite o projeto:

```text
[dotnet]
project/assembly_name="Jogo"

<Solution><Project Path="Jogo.csproj" /></Solution>
```

3. **Siga a ordem.** Compilar vem antes de importar, ou as classes `[GlobalClass]` não existem para o GDScript nem para o autoload:

```bash
dotnet build Jogo.csproj                      # sempre com o nome: sem ele, uma solução vazia "compila" com 0 erros
python3 <skill>/scripts/conferir_csharp.py .  # DLL velha, classe com outro nome, solução, lixo por quadro
godot --headless --import --path .            # cópia nova, arquivo novo ou [GlobalClass] nova
timeout 60 godot --headless --fixed-fps 60 --path . --script res://Testes.cs
dotnet test testes/testes.csproj              # só as classes comuns
```

4. **Regra em classe comum, nó fino.** `Vector2`, `Mathf` e os outros structs funcionam no `dotnet test`. `Node`, `GD.Print` e `StringName`, não: o processo de teste cai inteiro, sem dizer qual linha.
5. **Meça o lixo** com o medidor, depois de aquecer.
6. **Exporte e abra o exportado** ([references/exportar.md](references/exportar.md)). O código de saída da exportação não prova nada.

No editor, o Play compila sozinho. Fora dele, ninguém compila por você.

## A engine não avisa

Todos reproduzidos na 4.8:

| O que aconteceu | O que se vê | Código de saída |
|---|---|---|
| editou o `.cs` e rodou sem compilar | o comportamento antigo | 0 |
| a compilação falhou e rodou assim mesmo | a última DLL que deu certo | 0 |
| exceção dentro de `_Process` | um `ERROR` por quadro, e o jogo segue | 0 |
| exceção em `_ = MetodoAsync()` | **nada**: a `Task` engole. Em `async void`, a engine imprime | 0 |
| exportou sem solução que cite o `.csproj` | o jogo sai sem o C# e cai ao abrir | 0 |
| exportou com erro de C# | o mesmo, com "completed with warnings" | 0 |

`Cannot instantiate C# script because the associated class could not be found` tem quatro causas, e a mensagem só fala de uma: não compilou; a classe não tem o nome exato do arquivo; o `.csproj` não tem o nome de `project/assembly_name`; ou o arquivo está fora do projeto por um `Compile Remove`. O `conferir_csharp.py` separa as quatro.

## Código

O nó, com o que muda do GDScript:

```csharp demo/godot-csharp/Nave.cs#nave
using Godot;

[GlobalClass] // vira tipo no editor e no GDScript
public partial class Nave : CharacterBody2D // a classe tem o nome do arquivo: Nave.cs
{
    [Signal] public delegate void TanqueMudouEventHandler(float resta);

    [Export] public float Aceleracao { get; set; } = 400f;

    private static readonly StringName Acelerar = "acelerar"; // "acelerar" solto cria um objeto por chamada
    private readonly Tanque _tanque = new(capacidade: 2f);
    private CollisionShape2D _forma = null!; // preenchido no _Ready

    public override void _Ready() => _forma = GetNode<CollisionShape2D>("Forma"); // uma vez, e não a cada quadro

    public override void _PhysicsProcess(double delta) // double aqui, float nos vetores
    {
        float dt = (float)delta;
        if (Input.IsActionPressed(Acelerar) && _tanque.Gastar(dt))
        {
            Velocity += Vector2.Up * Aceleracao * dt;
            EmitSignal(SignalName.TanqueMudou, _tanque.Resta);
        }
        Velocity = Velocity with { X = 0f }; // Velocity.X = 0 não compila: a propriedade devolve uma cópia
        MoveAndSlide();
    }

    public void Abastecer()
    {
        _tanque.Encher();
        EmitSignal(SignalName.TanqueMudou, _tanque.Resta);
    }
}
```

Quem ouve um sinal feito em C# desliga na saída:

```csharp demo/godot-csharp/Placar.cs#placar
using Godot;

public partial class Placar : Node
{
    [Export] public Nave Nave { get; set; } = null!;
    public float Mostrado { get; private set; }

    public override void _EnterTree() => Nave.TanqueMudou += AoMudar;
    public override void _ExitTree() => Nave.TanqueMudou -= AoMudar; // sem isto, o placar liberado continua recebendo

    private void AoMudar(float resta) => Mostrado = resta;
}
```

Quando quem ouve morre, só dois casos se desligam sozinhos: `+=` com método em sinal **da engine** (`Timeout`, `BodyEntered`) e `Connect` com método. Ficam presos o `+=` em sinal feito com `[Signal]` e, em qualquer sinal, a lambda que captura variável. E `-= () => X()` não desliga nada, porque cria outra lambda: guarde a primeira em um campo.

O teste sem janela. Exceção em nó não muda o código de saída, então o `Vigia` conta os erros:

```csharp demo/godot-csharp/Vigia.cs#vigia
using System.Threading;
using Godot;

/// <summary>Conta os erros que a engine imprime, inclusive a exceção dentro de um nó, que não derruba o jogo.</summary>
public partial class Vigia : Logger
{
    private int _erros;
    public int Erros => _erros;

    public override void _LogError(string function, string file, int line, string code, string rationale,
        bool editorNotify, int errorType, Godot.Collections.Array<ScriptBacktrace> scriptBacktraces)
    {
        if (errorType != (int)ErrorType.Warning) Interlocked.Increment(ref _erros); // pode vir de outra thread
    }
}
```

```csharp demo/godot-csharp/Testes.cs#testes
using System;
using System.Threading.Tasks;
using Godot;

public partial class Testes : SceneTree
{
    private readonly Vigia _vigia = new();
    private int _falhas;

    public override void _Initialize()
    {
        OS.AddLogger(_vigia);
        _ = Rodar();
    }

    private async Task Rodar()
    {
        try { await Casos(); }
        catch (Exception e) { Confere(e.ToString(), false); } // sem o catch, a Task engole o erro e o teste nunca acaba
        Confere($"a engine imprimiu {_vigia.Erros} erro(s)", _vigia.Erros == 0);
        GD.Print(_falhas == 0 ? "OK" : $"{_falhas} falha(s)");
        Quit(_falhas == 0 ? 0 : 1);
    }

    private void Confere(string oQue, bool ok)
    {
        if (ok) return;
        _falhas++;
        GD.Print("FALHOU: ", oQue);
    }

    private async Task Quadros(int quantos)
    {
        for (int i = 0; i < quantos; i++) await ToSignal(this, SignalName.PhysicsFrame);
    }
```

Os casos ficam em `Casos()`: monte a cena, use `Input.ActionPress`, espere `Quadros(60)` e confira. O `timeout` de fora é obrigatório: um `await` de sinal que nunca vem deixa o teste aberto para sempre.

## O que muda sem erro de compilação

| GDScript | O mesmo em C# | Conserto |
|---|---|---|
| `str(1.5)` dá `1.5` | em Windows ou Linux em português, `$"{1.5f}"` dá `1,5`, e `float.Parse("1.5")` dá **15** | o autoload abaixo, o primeiro da lista |
| `round(2.5)` dá 3 | `Mathf.Round(2.5f)` e `RoundToInt` dão 2: metade vai para o par | `Mathf.Floor(x + 0.5f)` |
| `for i in 3:` com lambda guarda 0, 1, 2 | `for (int i...)` com lambda guarda 3, 3, 3 | copie para uma variável dentro do laço |
| `int` tem 64 bits | `int` tem 32, e passa do limite para o negativo | `long` para dinheiro e pontos |
| `randf_range(0, 1)` | `GD.RandRange(0, 1)` sorteia inteiro: só 0 ou 1 | `GD.RandRange(0.0, 1.0)` |
| `Transform3D()` é a identidade | `new Transform3D()`, `new Basis()` e `new Quaternion()` são zeros | `Transform3D.Identity` |
| `x.set("position", v)` | `Set("Position", v)` não faz nada, e `Get` devolve vazio | `PropertyName.Position` |
| nó liberado é igual a `null` | `no == null` é falso, e `no?.Name` estoura `ObjectDisposedException` | `IsInstanceValid(no)` |

```csharp demo/godot-csharp/Cultura.cs#cultura
using System.Globalization;
using Godot;

/// <summary>Primeiro autoload do projeto: número em texto usa ponto em qualquer idioma do sistema.</summary>
public partial class Cultura : Node
{
    public Cultura()
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture; // as outras threads
    }
}
```

O `<InvariantGlobalization>` do `.csproj` só vale no jogo exportado: rodando pelo Godot, a engine usa a configuração dela. Para mostrar número ao jogador, peça a cultura na hora: `valor.ToString("N2", CultureInfo.GetCultureInfo("pt-BR"))`.

### Esperar

```csharp demo/godot-csharp/Bomba.cs#espera
public async Task PelaEngine()
{
    // Segue Engine.TimeScale e, com processAlways: false, também a pausa. Se este nó for liberado antes, o resto não roda.
    await ToSignal(GetTree().CreateTimer(0.1, processAlways: false), SceneTreeTimer.SignalName.Timeout);
    Explodir();
}

public async Task PeloDotNet()
{
    await Task.Delay(100); // relógio de parede: ignora a pausa, e volta mesmo com o nó liberado
    if (!IsInstanceValid(this)) return;
    Explodir();
}
```

O `ToSignal` do nó morre com ele: nem o `finally` roda. Não ponha ali o que precisa ser devolvido, como a vez de atacar. O `CreateTimer` sem `processAlways: false` continua contando na pausa.

## Lixo por quadro

O coletor para o jogo quando quer. Cada texto passado à engine vira um objeto de 96 bytes, que ainda precisa ser finalizado. Bytes por chamada, medidos na 4.8 depois de aquecer:

| Chamada | Bytes | Troque por | Bytes |
|---|---|---|---|
| `Input.IsActionPressed("pular")` | 96 | `static readonly StringName` | 0 |
| `Input.GetVector` com quatro textos | 384 | quatro `StringName` guardados | 0 |
| `GetNode<T>("Arma")` | 96 | campo preenchido no `_Ready` | 0 |
| `foreach` em `GetChildren()`, um filho | 168 | `for` com `GetChild(i)` | 0 |
| `foreach` em `GetNodesInGroup("inimigos")`, dois nós | 264 | lista própria, em que cada um entra e sai | 0 |
| `no.Name == "Chefe"` | 192 | grupo, tipo ou referência | 0 |
| `EmitSignal("Acertou", 3)` | 160 | `SignalName.Acertou` | 64 |
| `PhysicsRayQueryParameters3D.Create` | 520 | um objeto só, mudando `From` e `To` | 0 |

Cem nós com texto no `Input` e no `GetNode`, `Name ==` e LINQ em `GetChildren()` alocaram 116 KB por quadro. Em 3.600 quadros, foram 3 coletas, com 0,6 a 1,7 s de pausa somada em três rodadas (4 núcleos, com outros processos). A versão com campos guardados não teve nenhuma coleta.

```csharp demo/godot-csharp/MedidorDeLixo.cs#medidor
using System;
using Godot;

/// <summary>Conta os bytes que o C# aloca por quadro na thread principal. Só para desenvolvimento.</summary>
public partial class MedidorDeLixo : Node
{
    public long Pior { get; private set; }
    public double Media => _quadros == 0 ? 0 : (double)_soma / _quadros;

    private long _antes = -1, _soma;
    private int _quadros;

    public override void _Process(double delta)
    {
        long agora = GC.GetAllocatedBytesForCurrentThread();
        if (_antes >= 0)
        {
            Pior = Math.Max(Pior, agora - _antes);
            _soma += agora - _antes;
            _quadros++;
        }
        _antes = agora;
    }

    /// <summary>Chame depois de aquecer: os primeiros quadros compilam o código e alocam mais.</summary>
    public void Zerar() => (Pior, _soma, _quadros, _antes) = (0, 0, 0, -1);
}
```

Objeto da engine que não é nó (consulta, `Image`, dicionário do raycast) só sai da memória quando o coletor passa. Criou por quadro? `using var consulta = ...`. Nó é o contrário: o coletor nunca o libera, e `Dispose()` só solta o lado do C#. Use `QueueFree()`.

## Verifique

- `python3 <skill>/scripts/conferir_csharp.py .` sai com 0 erro. O script [conferir_csharp.py](scripts/conferir_csharp.py) lê só texto e não precisa do Godot. Nos 6 projetos oficiais em C#, sem compilar, ele acusou só a falta da DLL, e avisos de lixo que estão mesmo lá.
- Escreva `throw new System.Exception("prova")` em um `_Process`: o teste sem janela sai com 1. Se sair com 0, o `Vigia` não está ligado.
- Mude um texto impresso, rode sem compilar e veja o antigo. Depois compile e veja o novo.
- Rode com o sistema em português, ou `LC_ALL=pt_BR.UTF-8` no Linux: salvar e carregar dá os mesmos números.
- O medidor, depois de 1 s de aquecimento, fica em 0, ou em 64 bytes por sinal emitido com um argumento.
- O jogo **exportado** abre em máquina sem .NET.

## Armadilhas

- **`Position.X = 1`** não compila (CS1612), e `var p = Position; p.X = 1;` compila e não move nada. Use `Position = Position with { X = 1f }`.
- **Opcional do C# é obrigatório no GDScript:** `Usar(int vezes = 1)` chamado como `arma.Usar()` dá "Too few arguments".
- **`GetNode<T>`** com tipo errado estoura `InvalidCastException`. Com nome errado, devolve `null` e quebra depois.
- **Construtor com parâmetro** não serve à cena: deixe um sem nenhum.
- **`ConfigureAwait(false)`** volta em outra thread, e nó só se toca na principal.
- **Abrir com o Godot comum:** "No loader found for resource: res://X.cs". O projeto está bom; o executável é o errado.
- **Exemplo de Godot 3** (`KinematicBody`, `_Process(float delta)`, `Instance()`): veja a lista de erros.

## Skills vizinhas

`godot-workflow` tem os comandos, a importação e o que cada renderizador faz. `character-controller` e as outras skills de sistema trazem o GDScript: traduza com [references/gdscript-para-csharp.md](references/gdscript-para-csharp.md), que também mostra como misturar as duas linguagens. Erro de compilação ou de abertura que você não reconhece está em [references/erros.md](references/erros.md). `ci-builds` leva a compilação ao GitHub.
