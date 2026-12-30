# Exportar um projeto de Godot com C#

**Prova:** a exportação para Linux x86_64 rodou à parte, em 30/12/2026, no Godot 4.8 com .NET, e o jogo abriu em um ambiente sem SDK. Windows, macOS, Android e iOS: não executado aqui; confirme na sua versão.

## O que a 4.8 permite

| Alvo | Estado | Observação |
|---|---|---|
| Windows, Linux, macOS | completo | uma pasta de arquivos do .NET vai junto |
| Android | experimental | sem Gradle, só aceita `net10.0` exato |
| iOS | experimental | só em um Mac; o C# é compilado antes (NativeAOT) e o que não é usado é cortado |
| visionOS | não existe | o .NET não roda lá |
| Web | não existe | o editor com .NET recusa o alvo até sem nenhum `.cs`. As saídas: passar o projeto a GDScript e usar o Godot comum, ou usar o Godot 3 com Mono, como manda a documentação a quem não abre mão do C# |

Lido na [página de C#](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/scripting/c_sharp/index.rst), nas de exportação para a [web](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_web.rst) e o [visionOS](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/export/exporting_for_visionos.rst), no [código do exportador de Android](https://github.com/godotengine/godot/blob/4.8-stable/platform/android/export/export_plugin.cpp) e no pacote [Godot.NET.Sdk 4.8.0](https://www.nuget.org/packages/Godot.NET.Sdk/4.8.0), abertos em 30/12/2026.

## O que precisa existir

- Os **modelos de exportação da versão .NET** (`Godot_v4.8-stable_mono_export_templates.tpz`, 1,2 GB). Os do Godot comum não servem.
- Uma **solução**, `.sln` ou `.slnx`, que cite o `.csproj`. No .NET 10, `dotnet new sln` cria `.slnx` vazio, e a 4.8 lê os dois formatos:

```bash
dotnet new sln -n Jogo
dotnet sln add Jogo.csproj    # sem esta linha, a solução existe e o C# fica de fora
```

  Se duas citarem o mesmo projeto, a engine acusa e procura `Jogo.sln`, o nome do projeto. Se ele não existir, o C# fica de fora. Apague a que sobrou.
- Uma **cena principal** (`run/main_scene`) e o `export_presets.cfg`. O editor cria o segundo em *Project > Export*. À mão, para Linux, basta isto:

```ini
[preset.0]

name="Linux"
platform="Linux"
export_filter="all_resources"
include_filter=""
exclude_filter=""

[preset.0.options]

binary_format/architecture="x86_64"
```

## Exportar e provar

O Godot sai com **0** mesmo quando o C# não compila ou a solução falta. O executável aparece, e cai ao abrir. A prova é abrir o que saiu, e ler o que ele imprime: com erro de script, o jogo também sai com 0.

```bash
set -eo pipefail
mkdir -p build/linux && touch build/.gdignore        # sem o .gdignore, os .json de uma exportação entram na seguinte
dotnet build Jogo.csproj                             # a DLL de Debug: é dela que o --import tira as [GlobalClass]
godot --headless --import --path .                   # sem estas duas, em cópia limpa, o GDScript não acha a classe de C#
dotnet build Jogo.csproj -c ExportRelease            # aqui o erro de C# para o script
godot --headless --path . --export-release "Linux" build/linux/jogo.x86_64
ls -d build/linux/data_Jogo_*                        # o C# mora nesta pasta
build/linux/jogo.x86_64 --headless --quit-after 60 2>&1 | tee build/saida.txt  # sem a pasta, cai com código 139
if grep "ERROR:" build/saida.txt; then exit 1; fi
```

O [assets/godot-csharp.yml](../assets/godot-csharp.yml) faz isso no GitHub, com os testes antes.

- **A pasta `data_<projeto>_<sistema>_<arquitetura>` vai junto com o executável.** Tem 86 MB no Linux, com o projeto quase vazio: é o .NET inteiro, e quem recebe o jogo não o instala.
- **No Linux, o jogo usa a `libicu` do sistema.** As distribuições de desktop costumam trazer. Contêiner e servidor mínimos, não: lá ele cai ao abrir com "Couldn't find a valid ICU package" (código 134). Ou você exige a `libicu`, ou põe `<InvariantGlobalization>true</InvariantGlobalization>` no `.csproj`. Com a opção, `CultureInfo.GetCultureInfo("pt-BR")` estoura, e só no exportado. O formato próprio funciona nos dois: `new NumberFormatInfo { NumberDecimalSeparator = ",", NumberGroupSeparator = "." }` em `valor.ToString("N2", formato)`.
- **Um arquivo só:** `dotnet/embed_build_outputs=true` com `binary_format/embed_pck=true`, em `export_presets.cfg`. Deu um executável de 157 MB que abriu. No macOS, a opção é ignorada.
- **`#if TOOLS`** cerca o código de editor (`EditorPlugin`): ele não existe em `ExportRelease`, e a linha do `dotnet build` acima acusa o que ficou de fora. `#if GODOT_ANDROID`, `GODOT_IOS` e `GODOT_PC` separam por plataforma.

## Antes do iPhone

No iOS não há compilação em tempo de execução, e o que o compilador não vê em uso é cortado. Quebra o que descobre tipos sozinho: `JsonSerializer.Serialize(obj)`, `Activator.CreateInstance`, muitos pacotes do NuGet. Dá para descobrir sem Mac, com uma linha no `.csproj`:

```xml
<IsAotCompatible>true</IsAotCompatible>
```

O `dotnet build` passa a avisar **IL2026** e **IL3050** em cada chamada dessas (conferido com `JsonSerializer`). No JSON, a saída é o `JsonSerializerContext`, que gera o código na compilação.

Assinatura, chaves e versões mínimas de cada loja não mudam por causa do C#: `mobile-release` e `steam-release`.
