# Testar sem janela e medir o lixo

**Prova:** executado no Godot 4.8 com .NET e no SDK 10, por `demo/godot-csharp/Testes.cs`, onde estão também os casos.

São dois testes, porque cada um enxerga uma metade:

| | `dotnet test` | `Testes.cs` na engine |
|---|---|---|
| Serve para | regra em classe comum e conta com `Vector3`, `Mathf`, `Transform3D` | nó, sinal, física, entrada, GDScript junto |
| Não serve para | tudo que chama a engine: `Node`, `GD.Print`, `StringName` derrubam o processo inteiro | nada de fora do jogo |
| Projeto | `testes/testes.csproj`, com `ProjectReference` para o jogo | um `.cs` do próprio jogo |

## Fora da engine

```csharp demo/godot-csharp/testes/TanqueTestes.cs#nunit
using Godot;
using NUnit.Framework;

public class TanqueTestes
{
    [Test]
    public void GastaAteAcabar()
    {
        var t = new Tanque(1f);
        Assert.That(t.Gastar(0.75f), Is.True);
        Assert.That(t.Gastar(0.75f), Is.True, "o último gasto ainda vale");
        Assert.That(t.Resta, Is.Zero, "não fica negativo");
        Assert.That(t.Gastar(0.1f), Is.False, "vazio não gasta");
        t.Encher();
        Assert.That(t.Resta, Is.EqualTo(1f), "não encheu");
    }

    [Test] // Vector2, Mathf e os outros structs funcionam sem a engine. Node, GD.Print e StringName, não.
    public void ContaDeVetorRodaForaDaEngine() => Assert.That(Vector2.Up * 400f * 0.5f, Is.EqualTo(new Vector2(0f, -200f)));
}
```

```xml
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <IsPackable>false</IsPackable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="18.13.0" />
    <PackageReference Include="NUnit" Version="4.6.1" />
    <PackageReference Include="NUnit3TestAdapter" Version="6.4.0" />
    <ProjectReference Include="../Jogo.csproj" />
  </ItemGroup>
</Project>
```

A pasta `testes/` leva um `.gdignore` vazio, para a engine não olhar para ela, e sai do jogo pelo `<Compile Remove="testes/**" />`.

## Na engine

Exceção dentro de um nó imprime `ERROR` e não muda o código de saída. O `Vigia` escuta o registro da engine e conta:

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

O teste é um `SceneTree` em C#, com o nome do arquivo:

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

Escreva os casos em `private async Task Casos()`: monte a cena por código, segure a ação com `Input.ActionPress("acelerar")`, espere `await Quadros(60)` e chame `Confere("o que está errado", condição)`.

- **Rode sempre com limite de tempo de fora** (`timeout 60`, ou o do CI): `await` de um sinal que nunca vem deixa o teste aberto para sempre.
- **`--fixed-fps 60`** corre mais que o relógio, e o `CreateTimer` acompanha. `Task.Delay` não: espera o tempo de verdade.
- **Os autoloads carregam** com `--script`, então a `Cultura` vale no teste. Mas nascem **antes** do `Vigia`: autoload com classe de outro nome, arquivo que falta ou exceção no construtor imprime `ERROR`, e o teste diz `OK` com código 0. Leia a saída também:

```bash
set -o pipefail
timeout 60 godot --headless --fixed-fps 60 --path . --script res://Testes.cs 2>&1 | tee testes.txt
if grep "ERROR:" testes.txt | grep -v "de propósito"; then exit 1; fi   # o teste do Vigia provoca um "de propósito"
```

- **A cena principal não abre** com `--script`. Exceção em nó dela não aparece: monte em `Casos()` o que quer provar.
- **Em português:** rode também com `LC_ALL=pt_BR.UTF-8`, para pegar `1,5` onde deveria haver `1.5`.

## O medidor

```csharp demo/godot-csharp/MedidorDeLixo.cs#medidor
using System;
using Godot;

/// <summary>Conta os bytes que o C# aloca por quadro na thread principal, e o que o coletor parou. Só para desenvolvimento.</summary>
public partial class MedidorDeLixo : Node
{
    public long Pior { get; private set; }
    public double Media => _quadros == 0 ? 0 : (double)_soma / _quadros;
    public int Coletas => GC.CollectionCount(0) - _coletas;
    public TimeSpan Pausa => GC.GetTotalPauseDuration() - _pausa;

    private long _antes = -1, _soma;
    private int _quadros, _coletas;
    private TimeSpan _pausa;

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
    public void Zerar()
    {
        (Pior, _soma, _quadros, _antes) = (0, 0, 0, -1);
        (_coletas, _pausa) = (GC.CollectionCount(0), GC.GetTotalPauseDuration());
    }
}
```

Ponha-o na cena só em desenvolvimento, espere 1 s, chame `Zerar()`, jogue um trecho cheio e leia `Media`, `Pior`, `Coletas` e `Pausa`. Os bytes são da thread principal; o que roda em `Task.Run` fica de fora. As coletas e a pausa são do processo inteiro. O `await` dentro do teste também aloca: durante a medida, use um só.

**O jogo engasga a cada poucos segundos?** Imprima `Coletas` e `Pausa` no quadro em que `delta` passa de 0,05. Se elas subiram, é o coletor: corte lixo. Se não, a causa é outra, e o caminho é `performance-triage`.

Na nave do exemplo, com o motor ligado, dá 64 bytes por quadro, todos do `EmitSignal` com um argumento. Deu mais? O `conferir_csharp.py` aponta as linhas suspeitas no `_Process`, no `_PhysicsProcess` e nos métodos do mesmo arquivo que eles chamam fora de um `if`, ou passando o `delta`. O que ele não segue: outra classe, e evento que dispara todo quadro.
