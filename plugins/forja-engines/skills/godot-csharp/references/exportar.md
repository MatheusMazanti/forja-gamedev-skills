# Exportar um projeto de Godot com C#

**Prova:** a exportação para Linux x86_64 rodou à parte, em 30/12/2026, no Godot 4.8 com .NET, e o jogo abriu em um ambiente sem SDK. Windows, macOS, Android e iOS: não executado aqui; confirme na sua versão.

## O que a 4.8 permite

| Alvo | Estado | Observação |
|---|---|---|
| Windows, Linux, macOS | completo | uma pasta de arquivos do .NET vai junto |
| Android | experimental | sem Gradle, só aceita `net10.0` exato |
| iOS | experimental | só em um Mac; o C# é compilado antes (NativeAOT) e o que não é usado é cortado |
| visionOS | não existe | o .NET não roda lá |
| Web | não existe | o editor com .NET recusa o alvo até sem nenhum `.cs` |

Lido na [página de C#](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/scripting/c_sharp/index.rst), nas de exportação para a [web](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_web.rst) e o [visionOS](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_visionos.rst), no [código do exportador de Android](https://github.com/godotengine/godot/blob/4.8-stable/platform/android/export/export_plugin.cpp) e no pacote [Godot.NET.Sdk 4.8.0](https://www.nuget.org/packages/Godot.NET.Sdk/4.8.0), abertos em 30/12/2026.

## O que precisa existir

- Os **modelos de exportação da versão .NET** (`Godot_v4.8-stable_mono_export_templates.tpz`, 1,2 GB). Os do Godot comum não servem.
- Uma **solução**, `.sln` ou `.slnx`, que cite o `.csproj`. No .NET 10, `dotnet new sln` cria `.slnx` vazio, e a 4.8 lê os dois formatos:

```bash
dotnet new sln -n Jogo
dotnet sln add Jogo.csproj    # sem esta linha, a solução existe e o C# fica de fora
```

  Se ficarem um `.sln` antigo e um `.slnx` novo citando o mesmo projeto, a engine acusa e escolhe pelo nome. Apague um.

## Exportar e provar

O Godot sai com **0** mesmo quando o C# não compila ou a solução falta. O executável aparece, e cai ao abrir. A prova é abrir o que saiu:

```bash
set -e
mkdir -p build/linux && touch build/.gdignore        # sem o .gdignore, os .json de uma exportação entram na seguinte
dotnet build Jogo.csproj -c ExportRelease            # aqui o erro de C# para o script
godot --headless --path . --export-release "Linux" build/linux/jogo.x86_64
ls -d build/linux/data_Jogo_*                        # o C# mora nesta pasta
build/linux/jogo.x86_64 --headless --quit-after 60   # sem ela, cai com código 139
```

- **A pasta `data_<projeto>_<sistema>_<arquitetura>` vai junto com o executável.** Tem 86 MB no Linux, com o projeto quase vazio: é o .NET inteiro. Quem recebe o jogo não instala nada.
- **Um arquivo só:** `dotnet/embed_build_outputs=true` com `binary_format/embed_pck=true`, em `export_presets.cfg`. Deu um executável de 157 MB que abriu. No macOS, a opção é ignorada.
- **`#if TOOLS`** cerca o código de editor (`EditorPlugin`): ele não existe em `ExportRelease`, e a linha do `dotnet build` acima acusa o que ficou de fora. `#if GODOT_ANDROID`, `GODOT_IOS` e `GODOT_PC` separam por plataforma.

## Antes do iPhone

No iOS não há compilação em tempo de execução, e o que o compilador não vê em uso é cortado. Quebra o que descobre tipos sozinho: `JsonSerializer.Serialize(obj)`, `Activator.CreateInstance`, muitos pacotes do NuGet. Dá para descobrir sem Mac, com uma linha no `.csproj`:

```xml
<IsAotCompatible>true</IsAotCompatible>
```

O `dotnet build` passa a avisar **IL2026** e **IL3050** em cada chamada dessas (conferido com `JsonSerializer`). No JSON, a saída é o `JsonSerializerContext`, que gera o código na compilação.

Assinatura, chaves e versões mínimas de cada loja não mudam por causa do C#: `mobile-release` e `steam-release`.
