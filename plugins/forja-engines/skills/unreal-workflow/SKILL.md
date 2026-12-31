---
name: unreal-workflow
description: Orienta o agente em projetos Unreal Engine 5, com comandos de compilar, testar e empacotar, divisão entre C++ e Blueprint e o MCP oficial da Epic. Use em projeto com .uproject, erro de UHT ou de link (LNK2019), Blueprint que o agente não consegue ler, crash por ponteiro, "0 testes" ou build lento.
metadata:
  forja-origem: complementar
  forja-verificacao: unreal, script, fonte
---

# Unreal workflow

Na Unreal, Blueprint, mapa e material são binários: o agente não os lê nem escreve por texto. O caminho produtivo é C++ para os sistemas, com pontos de ajuste expostos, Blueprint para montar e afinar, e Python ou MCP para o que só existe dentro do editor.

Nada desta página rodou em um editor da Unreal: não executado aqui; confirme na sua versão. O C++ compila, e a lógica dele foi testada. Os dois scripts têm autoteste. O que tem link foi lido na documentação da 5.9, e o resto é prática da área.

## Quando usar

- Projeto com arquivo `.uproject`.
- A compilação falhou, e a mensagem não diz qual linha mudar.
- Testes, cozimento ou empacotamento pela linha de comando.

**Não é esta skill:** escolher a engine (`engine-choice`); comparar servidores MCP e o risco deles (`engine-mcp`); máquina de build e portões (`ci-builds`).

## Peça assim

> Projeto Unreal **[5.9]**. Crie **[um componente de vida]** em C++ (`UActorComponent`), com a conta em uma `struct` sem engine, `UPROPERTY` ajustável no editor e evento para Blueprint ao morrer. Rode `conferir_unreal.py projeto`, compile pela linha de comando com o editor fechado, rode os testes de automação e mostre a saída de `conferir_unreal.py testes`. Não toque em `.uasset` nem `.umap`: se a fase precisar mudar, escreva um script de Python do editor. No fim, liste passo a passo o que eu preciso ligar no editor.

## Primeiro, a versão

`EngineAssociation`, no `.uproject`, diz a engine: `"5.9"` é a instalada pelo Launcher; um GUID entre chaves, uma compilada nesta máquina; vazio, a da pasta de cima.

| Recurso desta skill | Desde |
|---|---|
| `TObjectPtr`, `UE::Tasks` | 5.0 |
| MCP ligado de fábrica e painel com o Claude Code | 5.9. Na 5.8, liga-se à mão |
| Recusar troca de fase com mudança por salvar, em Python | 5.9 |
| Comandos e o resto | qualquer 5.x |

Projeto não volta de versão: [converter](https://dev.epicgames.com/documentation/en-us/unreal-engine/updating-projects-to-newer-versions-of-unreal-engine) é sem retorno. Faça em uma cópia, ou em um ramo com tudo enviado.

## Por onde mexer

| O que muda | Caminho |
|---|---|
| `.h`, `.cpp`, `Build.cs`, `Target.cs`, `.uproject`, `.ini` | texto, com o editor fechado |
| Muitos assets, ou uma fase inteira | Python do editor: [references/python-do-editor.md](references/python-do-editor.md) e o script [montar_fase.py](scripts/montar_fase.py), que monta uma fase a partir de um desenho em texto |
| Nó de Blueprint, material, widget; ver a cena | o MCP da Epic: [references/mcp.md](references/mcp.md) |
| Ajuste de um valor só | peça à pessoa, com o caminho do menu |

## Comandos

Os três de todo dia. Windows (PowerShell e cmd), macOS, Python, servidor e as versões que a 5.9 pede estão em [references/comandos.md](references/comandos.md): abra antes de rodar o primeiro.

```bash
UE="/opt/UE_5.9"; P="$HOME/jogos/MeuJogo/MeuJogo.uproject"      # sempre o caminho completo
python3 <skill>/scripts/conferir_unreal.py projeto .             # 1 s: acha antes o que custaria uma compilação
"$UE/Engine/Build/BatchFiles/Linux/Build.sh" MeuJogoEditor Linux Development -Project="$P"
"$UE/Engine/Binaries/Linux/UnrealEditor-Cmd" "$P" -ExecCmds="Automation RunTest MeuJogo;Quit" -ReportExportPath="$PWD/Relatorio" -Unattended -NoSplash -NullRHI -NoSound -Log
python3 <skill>/scripts/conferir_unreal.py testes Relatorio --minimo 5
"$UE/Engine/Build/BatchFiles/RunUAT.sh" BuildCookRun -project="$P" -platform=Linux -clientconfig=Shipping -build -cook -stage -pak -package -archive -archivedirectory="$PWD/Saida"
```

## Como fazer

1. **Confira a versão e feche o editor.** Com ele aberto, a compilação recusa, e o que você escreve em `.ini` pode ser sobrescrito ao fechar.
2. **Guarde o ponto de volta:** `git status` limpo antes de script de editor ou sessão de MCP.
3. **Divida.** A conta em `struct` comum, o componente fino em C++, valores e efeito no Blueprint. O exemplo completo, com o teste, está em [references/cpp-e-testes.md](references/cpp-e-testes.md).
4. **Exponha de propósito.** `EditDefaultsOnly` para ajuste, `BlueprintAssignable` para evento, `BlueprintCallable` para ação.
5. **Declare tudo à coleta de lixo.** Ponteiro para `UObject` guardado em classe leva `UPROPERTY()` e `TObjectPtr<T>`. Sem isso, o objeto some e o jogo cai minutos depois, longe da causa. Ponteiro que pode morrer é `TWeakObjectPtr`.
6. **Use o que já existe:** Enhanced Input, `CharacterMovementComponent`, State Tree ou Behavior Tree, Gameplay Ability System (para jogo com muitas habilidades), Niagara, Lumen e Nanite.
7. **Compile, teste, e só então fale do editor.** Falhou? [references/erros.md](references/erros.md) traz cada mensagem e o que mudar.
8. **`stat unit` antes de otimizar.** *Game*, *Draw* ou *GPU*: o maior manda.

## Módulos e Build.cs

Cada pasta de `Source/` com um `X.Build.cs` é um módulo. Usar uma classe de outro módulo pede duas coisas: o `#include` no arquivo e o nome do módulo no `Build.cs`.

```csharp
PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "EnhancedInput" });
PrivateDependencyModuleNames.AddRange(new string[] { "UMG" });              // só os .cpp usam
if (Target.bBuildEditor) { PrivateDependencyModuleNames.Add("UnrealEd"); }  // fora do if, o jogo não empacota
```

- **Público ou privado:** público quando o tipo aparece em um `.h` que outro módulo inclui. Na dúvida, privado, que [compila mais rápido](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules).
- **Qual módulo?** A página de cada classe na referência da API diz o módulo e o `#include`.
- **Módulo de plugin** (Niagara, Gameplay Abilities, Common UI) também pede o plugin ligado no `.uproject`.
- **Um módulo basta** para jogo pequeno. O segundo que compensa é o de editor, do tipo `Editor`, para ferramenta que não vai no jogo.

## Live Coding, ou fechar o editor

*Ctrl+Alt+F11* recompila com o editor aberto. Pelo [manual](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-live-coding-to-recompile-unreal-engine-applications-at-runtime):

| Mudou | O que fazer |
|---|---|
| corpo de função | Live Coding |
| valor inicial de campo, no `.h` | Live Coding: aparece na hora |
| valor inicial no construtor, no `.cpp` | feche o editor: os objetos que já existem ficam com o antigo |
| `UPROPERTY`, `UFUNCTION`, `UCLASS`, herança, `Build.cs` | feche o editor e compile. O Live Coding tenta trocar os objetos vivos, e ponteiro guardado em outro lugar derruba o editor |

## Texto, binário e Git

| Vai no Git comum | Vai no Git LFS, com bloqueio | Não vai |
|---|---|---|
| `Source/`, `Config/`, `.uproject`, `.uplugin`, `.txt` e `.csv` de dados | `Content/**/*.uasset`, `*.umap`, arte de origem | `Binaries/`, `Intermediate/`, `Saved/`, `DerivedDataCache/`, `.sln`, `.vs/` |

```text
# .gitattributes
*.uasset filter=lfs diff=lfs merge=lfs -text lockable
*.umap   filter=lfs diff=lfs merge=lfs -text lockable
```

- **Binário não tem merge.** Duas pessoas no mesmo Blueprint: uma perde o trabalho. Com `lockable`, o arquivo fica só para leitura até `git lfs lock Content/Fases/Praia.umap`, e `git lfs locks` diz quem está com ele.
- **O bloqueio também para o script.** Antes de rodar Python ou MCP que salva assets, bloqueie os arquivos, senão a gravação falha.
- **Ligue *One File Per Actor*** (já vem no World Partition): cada ator vira um arquivo, e duas pessoas mexem na mesma fase. Os arquivos ficam em `Content/__ExternalActors__/`, com nome cifrado: esqueceu a pasta no commit, os atores somem para os outros.
- **Time com muita arte** costuma ir para o Perforce, que o editor já conhece de fábrica. A 5.9 também traz o plugin do Lore, o controle de versão aberto da Epic.

## O agente dentro do editor

A 5.9 já traz o servidor MCP ligado. Ligue o plugin **All Toolsets**, reinicie e rode `ModelContextProtocol.GenerateClientConfig ClaudeCode` no console: o `.mcp.json` nasce na raiz do projeto, ou na da engine se ela foi compilada do código-fonte. Abra o agente nessa pasta. [references/mcp.md](references/mcp.md) tem o painel do editor, vários editores, uso sem janela e segurança.

As skills da Epic ensinam o Claude Code a usar as ferramentas:

```text
/plugin install unreal-engine-skills-for-claude-code@claude-plugins-official
```

Prefira o servidor da Epic aos da comunidade. É experimental: faça commit antes de cada sessão.

## Verifique

- `python3 <skill>/scripts/conferir_unreal.py projeto .` sai com 0. O script [conferir_unreal.py](scripts/conferir_unreal.py) lê só o que é texto: ordem dos includes, macro que falta, ponteiro sem `UPROPERTY`, nome repetido, módulo com letra trocada, módulo de editor no jogo, binário fora do LFS. Em três projetos públicos, em 30/12/2026: nada no ActionRoguelike, da 5.8, e um ponteiro sem `UPROPERTY` de verdade no GASDocumentation e no SimpleFPSTemplate.
- A compilação de `MeuJogoEditor` **e** a de `MeuJogo` saem com 0.
- `conferir_unreal.py testes` sai com 0 e mostra os nomes esperados. Relatório ausente, ou zero testes, não é sucesso.
- O jogo **empacotado** abre e joga cinco minutos. Asset que ninguém referencia fica de fora do cozimento, e só aí aparece.
- *Output Log* sem linha vermelha ao abrir o projeto e ao dar Play.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/cpp.mjs unreal-workflow` e `node bancada/scripts.mjs unreal-workflow`.

## Armadilhas

- **Lógica no construtor** roda também no editor, ao abrir o projeto. Lá só entram componentes e valores iniciais. O resto é `BeginPlay`.
- **`Super::` esquecido** em `BeginPlay`, `EndPlay` ou `Tick`: componentes não começam, e nada avisa.
- **`ConstructorHelpers` com caminho de asset** quebra quando alguém move o arquivo. Exponha um `UPROPERTY(EditDefaultsOnly)` e preencha no Blueprint.
- **Referência direta entre Blueprints** carrega meio jogo na memória. Use interface, ou `TSoftObjectPtr`.
- **Asset carregado só por texto** funciona no editor e some no empacotado. Referencie, ou ponha a pasta em *Additional Asset Directories to Cook*.
- **Renomear classe ou campo C++** solta os Blueprints que os usavam. Escreva o Core Redirect no mesmo commit (exemplos na `unreal-savegame`).
- **`Tick` ligado em tudo.** Desligue no construtor (`PrimaryActorTick.bCanEverTick = false`) e use evento ou *timer*.
- **Dois editores, um MCP.** O agente fala com o que tem a porta 8000. Confira o nome do projeto antes de mudar algo.

## Skills vizinhas

`engine-mcp` trata do risco de dar o editor ao agente. `unreal-savegame` guarda o estado das fases. `game-architecture` divide os sistemas. `ci-builds` leva os comandos para uma máquina. `level-of-detail` e `light-baking` explicam quando Nanite e Lumen substituem técnicas antigas.

Fontes, abertas em 30/12/2026: [módulos](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-modules), [Unreal Header Tool](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-header-tool-for-unreal-engine), [testes de automação](https://dev.epicgames.com/documentation/en-us/unreal-engine/run-automation-tests-in-unreal-engine), [Unreal MCP](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor), [One File Per Actor](https://dev.epicgames.com/documentation/en-us/unreal-engine/one-file-per-actor-in-unreal-engine), [controle de versão](https://dev.epicgames.com/documentation/en-us/unreal-engine/collaboration-and-version-control-in-unreal-engine), [notas da 5.9](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes), [`FProjectDescriptor`](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Projects/FProjectDescriptor) (`EngineAssociation`), [`git lfs track --lockable`](https://github.com/git-lfs/git-lfs/blob/main/docs/man/git-lfs-track.adoc) e [unreal-engine-skills-for-claude-code-plugin](https://github.com/EpicGames/unreal-engine-skills-for-claude-code-plugin).
