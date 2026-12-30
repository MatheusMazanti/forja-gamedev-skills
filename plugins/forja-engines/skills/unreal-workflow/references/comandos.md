# Comandos: compilar, testar, cozinhar e empacotar

Não executado aqui; confirme na sua versão. O fim da página separa o que está na documentação da 5.9 do que é prática da área. Feche o editor antes: com ele aberto, a compilação recusa e o cozimento disputa os arquivos.

## As duas variáveis

Todos os comandos abaixo usam a pasta da engine e o caminho **completo** do `.uproject`. Caminho relativo procura o projeto dentro da engine.

| Sistema | Pasta de uma engine instalada pelo Launcher |
|---|---|
| Windows | `C:\Program Files\Epic Games\UE_5.9` |
| macOS | `/Users/Shared/Epic Games/UE_5.9` |
| Linux | onde você abriu o `.zip` |

O `EngineAssociation` do `.uproject` diz qual delas. `"5.9"` é a instalada. Um GUID entre chaves é uma engine compilada nesta máquina: no Windows, o caminho está no Registro, em `HKCU\Software\Epic Games\Unreal Engine\Builds`. Vazio quer dizer que o projeto mora dentro da pasta da engine.

```powershell
# PowerShell
$UE = "C:\Program Files\Epic Games\UE_5.9"
$P  = "C:\jogos\MeuJogo\MeuJogo.uproject"
# Chama o editor sem janela e devolve o código de saída. Com "&", o PowerShell mexe nas aspas de depois do "=", e a engine lê só a primeira palavra.
function Editor($opcoes) { (Start-Process "$UE\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "`"$P`" $opcoes" -Wait -PassThru -NoNewWindow).ExitCode }
```

```bat
:: cmd
set "UE=C:\Program Files\Epic Games\UE_5.9"
set "P=C:\jogos\MeuJogo\MeuJogo.uproject"
```

```bash
# Linux e macOS
UE="/Users/Shared/Epic Games/UE_5.9"; P="$HOME/jogos/MeuJogo/MeuJogo.uproject"
```

## Compilar

O alvo do editor é o nome do projeto com `Editor` no fim. O nome certo é o dos arquivos `Source/*.Target.cs`.

```powershell
& "$UE\Engine\Build\BatchFiles\Build.bat" MeuJogoEditor Win64 Development "-Project=$P" -WaitMutex
```

```bat
"%UE%\Engine\Build\BatchFiles\Build.bat" MeuJogoEditor Win64 Development -Project="%P%" -WaitMutex
```

```bash
"$UE/Engine/Build/BatchFiles/Linux/Build.sh" MeuJogoEditor Linux Development -Project="$P"   # Linux
"$UE/Engine/Build/BatchFiles/Mac/Build.sh"   MeuJogoEditor Mac   Development -Project="$P"   # macOS
```

- **O jogo, e não o editor:** troque `MeuJogoEditor` por `MeuJogo`. Compile os dois antes de empacotar: módulo de editor usado no jogo só falha no segundo.
- **Só o C++ do projeto, sem otimizar:** `DebugGame` no lugar de `Development`.
- **Sem Python na máquina?** A engine traz um: `Engine/Binaries/ThirdParty/Python3/Win64/python.exe`, e `Linux/bin/python3` ou `Mac/bin/python3`. Serve para os scripts desta skill.
- **Código de saída diferente de 0** é erro. O log do Unreal Build Tool fica em `%LOCALAPPDATA%\UnrealBuildTool\Log.txt`, na engine instalada.

## Gerar os arquivos do projeto

Só servem para a IDE completar código. O Unreal Build Tool não os lê, e compilar não precisa deles. Gere de novo quando criar, mover ou apagar arquivo.

```powershell
& "$UE\Engine\Build\BatchFiles\RunUBT.bat" -ProjectFiles "-Project=$P" -Game            # Visual Studio
& "$UE\Engine\Build\BatchFiles\RunUBT.bat" -ProjectFiles "-Project=$P" -Game -VSCode    # VS Code
```

```bash
"$UE/Engine/Build/BatchFiles/Linux/GenerateProjectFiles.sh" -vscode -project="$P"
```

Sem terminal: botão direito no `.uproject`, *Generate Visual Studio project files*. Não envie `.sln`, `.vcxproj` nem `.code-workspace` ao repositório.

## Rodar os testes

```powershell
Editor '-ExecCmds="Automation RunTest MeuJogo;Quit" -ReportExportPath="C:\jogos\MeuJogo\Relatorio" -Unattended -NoSplash -NullRHI -NoSound -Log'
& "$UE\Engine\Binaries\ThirdParty\Python3\Win64\python.exe" <skill>\scripts\conferir_unreal.py testes C:\jogos\MeuJogo\Relatorio --minimo 5   # o Python que vem na engine
```

```bat
"%UE%\Engine\Binaries\Win64\UnrealEditor-Cmd.exe" "%P%" -ExecCmds="Automation RunTest MeuJogo;Quit" -ReportExportPath="%CD%\Relatorio" -Unattended -NoSplash -NullRHI -NoSound -Log
"%UE%\Engine\Binaries\ThirdParty\Python3\Win64\python.exe" <skill>\scripts\conferir_unreal.py testes Relatorio --minimo 5
```

```bash
"$UE/Engine/Binaries/Linux/UnrealEditor-Cmd" "$P" -ExecCmds="Automation RunTest MeuJogo;Quit" -ReportExportPath="$PWD/Relatorio" -Unattended -NoSplash -NullRHI -NoSound -Log   # no macOS, Binaries/Mac
python3 <skill>/scripts/conferir_unreal.py testes Relatorio --minimo 5
```

A última linha de cada bloco é a prova: sai com 0 só se pelo menos 5 testes rodaram e todos passaram. `RunTest MeuJogo` roda tudo que começa com `MeuJogo.`; `Teste1+Teste2` roda os dois; `Group:Nome` roda um grupo do `DefaultEngine.ini`. Para continuar uma rodada que caiu, repita com `-ResumeRunTest`. `-NullRHI` desliga a placa de vídeo: tire quando o teste compara imagem.

## Rodar um script de Python do editor

```powershell
Editor '-run=pythonscript -script="C:/jogos/MeuJogo/montar_fase.py C:/jogos/MeuJogo/praia.txt" -Unattended'
```

```bash
"$UE/Engine/Binaries/Linux/UnrealEditor-Cmd" "$P" -run=pythonscript -script="$PWD/montar_fase.py $PWD/praia.txt" -Unattended
```

O resto está em [python-do-editor.md](python-do-editor.md).

## Cozinhar

Cozinhar converte os assets para a plataforma. É o passo que acha asset quebrado, e dá para rodar sozinho, sem empacotar:

```powershell
Editor '-run=cook -targetplatform=Windows -Unattended -NullRHI'
```

```bash
"$UE/Engine/Binaries/Linux/UnrealEditor-Cmd" "$P" -run=cook -targetplatform=Linux -Unattended -NullRHI   # no macOS, Mac nos dois lugares
```

`-map=Fase1+Fase2` cozinha só essas fases. `-RunAssetValidation -RunMapValidation -ValidationErrorsAreFatal` faz os avisos do *Map Check* e do validador de assets reprovarem.

## Empacotar

```powershell
& "$UE\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun "-project=$P" -noP4 -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -package -archive "-archivedirectory=$PWD\Saida"
```

```bash
"$UE/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$P" -noP4 -platform=Linux -clientconfig=Shipping -build -cook -stage -pak -package -archive -archivedirectory="$PWD/Saida"   # no macOS, -platform=Mac
```

- **Servidor dedicado:** acrescente `-server -noclient -serverconfig=Shipping -serverplatform=Linux`. Precisa do `MeuJogoServer.Target.cs` e de uma engine compilada do código-fonte.
- **Não sabe a opção certa?** Monte no *Project Launcher* (*Platforms > Project Launcher*), rode uma vez e copie do *Output Log* o que vem depois de `BuildCookRun`. A Epic recomenda esse caminho.
- **`Shipping` não tem console nem log.** Teste primeiro em `Development`, que mostra o erro.
- **Console** exige engine compilada do código-fonte e o acesso que o fabricante dá.

## O que a 5.9 pede instalado

| Sistema | Precisa |
|---|---|
| Windows | Visual Studio 2022 17.14 ou 2026 18.0, com MSVC 14.44 a 14.50 (a 14.51 não serve), Windows SDK 10.0.22621 e .NET 10 com o VS 2026 |
| macOS | macOS 14 ou mais novo, Xcode 26.0 ou 26.1.1. O **26.4 não funciona** |
| Linux | clang 20.1.8, pelo `SetupToolchain.sh` de `Engine/Build/BatchFiles/Linux`. A engine só roda com glibc 2.28 ou mais nova |

## Origem

Da documentação da Epic, aberta em 30/12/2026: a forma `Build.bat Alvo Plataforma Configuração` ([build instalada](https://dev.epicgames.com/documentation/en-us/unreal-engine/create-an-installed-build-of-unreal-engine)), `RunUBT.bat` com a mesma ordem ([análise estática](https://dev.epicgames.com/documentation/en-us/unreal-engine/static-code-analysis-in-unreal-engine)), `-ProjectFiles`, `-Game` e `-VSCode` ([arquivos de projeto](https://dev.epicgames.com/documentation/en-us/unreal-engine/how-to-generate-unreal-engine-project-files-for-your-ide), [Linux](https://dev.epicgames.com/documentation/en-us/unreal-engine/linux-development-quickstart-for-unreal-engine)), os [testes](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine), o [cozimento](https://dev.epicgames.com/documentation/en-us/unreal-engine/cooking-content-in-unreal-engine), o [`BuildCookRun`](https://dev.epicgames.com/documentation/en-us/unreal-engine/build-operations-cooking-packaging-deploying-and-running-projects-in-unreal-engine) com `-project`, `-clientconfig`, `-build`, `-cook`, `-stage` e `-package`, e as versões do [Visual Studio](https://dev.epicgames.com/documentation/en-us/unreal-engine/setting-up-visual-studio-development-environment-for-cplusplus-projects-in-unreal-engine), do [macOS](https://dev.epicgames.com/documentation/en-us/unreal-engine/macos-development-requirements-for-unreal-engine) e das [outras plataformas](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes).

São prática da área, sem página que abrisse: `-WaitMutex`, `-Unattended`, `-NoSplash`, `-NullRHI`, `-NoSound`, `-noP4`, `-platform`, `-pak`, `-archive`, as opções de servidor, as pastas `Linux/` e `Mac/` do `Build.sh`, o Registro do Windows, o lugar do log e o do Python. A [página de argumentos](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-command-line-arguments-reference) existe e só abre no navegador.
