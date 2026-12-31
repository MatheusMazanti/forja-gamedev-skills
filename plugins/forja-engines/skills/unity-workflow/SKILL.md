---
name: unity-workflow
description: Orienta o agente em projetos Unity 6, com o que editar por texto e o que fazer pelo editor, Unity CLI, .asmdef, APIs de cada versão e cuidados com GUID e .meta. Use em qualquer projeto Unity ou C# de jogo, com "Missing script", referência perdida, API obsoleta, NullReferenceException ou compilação lenta.
metadata:
  forja-origem: complementar
  forja-verificacao: unity, script, fonte
---

# Unity workflow

Na Unity, o agente escreve C# muito bem e estraga cenas com facilidade. Cenas e prefabs são YAML ligados por GUID, e uma linha errada vira "Missing Script". A regra é dividir: código por texto, cena pelo editor ou por script de editor.

Nada desta página rodou em um editor da Unity: não executado aqui; confirme na sua versão. O C# compila, e a lógica dele foi testada. O script que procura GUID perdido tem autoteste. Os comandos e as APIs vêm das páginas citadas. O que não tem link é prática da área.

## Quando usar

- Projeto com pastas `Assets/` e `ProjectSettings/`.
- Depois de mexer no projeto, apareceu "Missing (Mono Script)", campo vazio no Inspector ou aviso de API obsoleta.

**Não é esta skill:** testes, relatório e build no GitHub (`unity-tests-ci`); MCP da comunidade e capturas de tela do editor (`engine-mcp`); escolher engine (`engine-choice`).

## O que fica com o plugin da Unity

A Unity mantém um [plugin oficial para agentes](https://docs.unity.com/en-us/ai/unity-plugin/claude-code) (página aberta em 30/12/2026). Instale junto:

```text
/plugin marketplace add Unity-Technologies/unity-agent-plugin
/plugin install unity@unity-agent-plugin
```

Ele cobre o que é da casa: pacotes, UI Toolkit e uGUI, URP, Shader Graph, compras, anúncios e serviços. A Forja cobre a técnica, os números e como provar. A licença dele é a Unity Companion License, que vale só para projetos que dependem da Unity.

## Peça assim

> Projeto Unity **[6.3, URP]**. Implemente **[inventário]** em C#, com a lógica em classes comuns, sem `MonoBehaviour`, e testes em Edit Mode. Não edite `.unity`, `.prefab` nem `.meta` à mão: se precisar mudar a cena, escreva um script de editor com um item de menu que faça isso, e rode. No fim, mostre o resultado dos testes e a saída do `referencias.py`.

## Primeiro, a versão

| Arquivo | O que diz |
|---|---|
| `ProjectSettings/ProjectVersion.txt` | `m_EditorVersion: 6000.3.7f1` é a Unity 6.3, correção 7. `6000.X` é a 6.X |
| `Packages/manifest.json` | URP (`com.unity.render-pipelines.universal`), HDRP (`com.unity.render-pipelines.high-definition`) ou nenhum dos dois, que é o Built-in. Mostra também o Input System e o Cinemachine |
| `Packages/packages-lock.json` | a versão exata de cada pacote |

Em 30/12/2026, a [documentação](https://docs.unity.com/en-us/engine) marca a **6.7 como a LTS atual**. A 6.3 e a 6.0 também são LTS com suporte; a 6.1, a 6.2 e da 6.4 à 6.6, não; e a 7.0 está em beta. Projeto novo nasce na 6.7. Projeto que existe fica na LTS dele: abrir em outra versão converte os arquivos, e não há volta sem o Git.

## Por onde mexer no editor

| Situação | Use |
|---|---|
| O editor está aberto, na Unity 6 ou mais nova | `unity command`, da Unity CLI, com o pacote Unity Pipeline |
| O editor está fechado, ou é uma máquina de CI | `unity test`, `unity build` e `unity run` |
| O agente não tem terminal | `unity mcp` |
| Máquina onde a CLI não pode ser instalada, ou script antigo que já funciona | o executável, com `-batchmode` |

```bash
curl -fsSLo instalar-unity.sh https://unity.com/install.sh    # macOS e Linux; no Windows, veja a referência
UNITY_CLI_SKIP_SETUP=1 bash instalar-unity.sh                 # leia o arquivo antes: ele roda com o poder da sua conta
unity install lts                  # instala a LTS mais nova; "unity projects require ." instala a do projeto
unity open .                       # abre na versão que o projeto pede
unity pipeline install             # uma vez por projeto; libera o "unity command"
unity status                       # qual editor está aberto, e em que estado
unity command                      # lista o que dá para fazer nele
unity command script recompile --wait                         # compila e mostra os erros
unity command script eval "return Application.unityVersion;"  # C# solto, com o poder da sua conta
unity test . --mode EditMode --output Logs/edit.xml           # editor fechado
unity run . -- -executeMethod MontarNivel.Todos               # um método seu, sem janela
```

A instalação padrão da CLI também configura os agentes da máquina. O `UNITY_CLI_SKIP_SETUP=1` deixa essa escolha para a pessoa. O resto está em [references/unity-cli.md](references/unity-cli.md): Windows, MCP, códigos de saída, limites e segurança. Abra antes de dirigir o editor.

### Pelo executável

```bash
Unity -batchmode -projectPath . -runTests -testPlatform EditMode -testResults "$PWD/res.xml" -logFile -
Unity -batchmode -quit -projectPath . -executeMethod MontarNivel.Todos -logFile -
Unity -batchmode -quit -projectPath . -activeBuildProfile "Assets/Settings/Build Profiles/Web.asset" -build Builds/web -logFile -
```

Não use `-quit` com `-runTests`: o editor fecha antes de rodar os testes. Escolha a plataforma sempre na linha de comando: em batch mode, trocar por código [não funciona](https://docs.unity.com/en-us/engine/6000.3/manual/building-and-publishing/build-command-line). Depois de subir de versão, some `-accept-apiupdate`, ou o atualizador de API não roda. Feche o editor antes: o projeto só abre em um processo.

## Como fazer

1. **Veja a versão e o pipeline.** Shader, pós-processamento e metade das APIs mudam com eles.
2. **Guarde o ponto de volta:** `git status` limpo antes de qualquer script de editor.
3. **Ponha a lógica fora do `MonoBehaviour`.** Classe comum testa em milissegundos.
4. **Divida em assemblies** com `.asmdef`: jogo, editor e testes. Sem isso os testes não enxergam o código. Os JSON completos estão em [references/asmdef.md](references/asmdef.md).
5. **Exponha com `[SerializeField] private`** e valide em `OnValidate`.
6. **Dados em `ScriptableObject`**, sem estado de partida dentro dele: no editor, a mudança persiste entre execuções.
7. **Entrada pelo Input System.** `Input.GetAxis` é o antigo.
8. **Cena e prefab nascem de script.** [references/script-de-editor.md](references/script-de-editor.md) monta um nível inteiro a partir de um arquivo de texto, cria um prefab e liga os campos.
9. **Compile, teste e confira os GUIDs** antes de dizer que acabou.

## O que o agente pode editar

| Por texto | Nunca à mão |
|---|---|
| `.cs`, `.asmdef`, `.shader`, `.hlsl` | `.unity`, `.prefab`, `.asset`, `.mat`, `.controller` |
| `.uxml`, `.uss`, `.json`, `.txt`, `.csv` | `.meta` de arquivo que já existe |
| `Packages/manifest.json` | GUID e `fileID`, em qualquer arquivo |

- **Moveu ou renomeou?** O `.meta` vai junto: `git mv A.cs Pasta/A.cs && git mv A.cs.meta Pasta/A.cs.meta`. Sem ele, a Unity [cria outro GUID](https://docs.unity.com/en-us/engine/6000.3/manual/assets-and-media/import-assets/asset-metadata), e todo objeto que usava o script fica sem ele.
- **Criou arquivo?** Deixe a Unity fazer o `.meta`, com `unity command script recompile --wait` ou abrindo o projeto. Envie os dois no mesmo commit. Sem o `.meta` no repositório, cada máquina inventa um GUID diferente.
- **Conflito de merge em cena?** Use o [UnityYAMLMerge](https://docs.unity.com/en-us/engine/6000.3/manual/get-started/project-configuration/version-control/smart-merge), e não o editor de texto.

## APIs que o agente costuma errar

| Memória velha | Unity 6 |
|---|---|
| `rb.velocity`, `rb.drag` | `rb.linearVelocity`, `rb.linearDamping` |
| `FindObjectOfType<T>()` | `FindAnyObjectByType<T>()` |
| `FindObjectsOfType<T>()` | `FindObjectsByType<T>(...)`: veja a próxima tabela |
| `GetInstanceID()` | `GetEntityId()`, que devolve `EntityId`, não `int`. O antigo é **erro de compilação a partir da 6.5** |
| `CinemachineVirtualCamera` | `CinemachineCamera` (Cinemachine 3) |
| `Physics.autoSimulation` | `Physics.simulationMode` |
| `#if DEVELOPMENT_BUILD` | desde a 6.6, `if (Debug.isDebugBuild)` no que só existe no build de desenvolvimento, como o menu de teste. `#if UNITY_ENABLE_CHECKS` e `#if UNITY_INCLUDE_INSTRUMENTATION` seguem outro ajuste, *Player → Managed Code Variant*: em *Release*, o padrão, os dois ficam de fora até do Development Build, e em *Checked* entram até no jogo publicado. O símbolo velho sai na 6.8 |

O que compila em cada versão:

| | 6.0 LTS | 6.3 LTS | 6.4 | 6.5 a 6.7 LTS |
|---|---|---|---|---|
| `rb.velocity`, `Physics.autoSimulation`, `FindObjectOfType` | aviso | aviso | aviso | aviso |
| `FindFirstObjectByType<T>()` | sim | sim | aviso | aviso |
| `FindObjectsByType<T>(FindObjectsSortMode.None)` | sim | sim | aviso | aviso |
| `FindObjectsByType<T>()` | não existe | não existe | sim | sim |
| `GetEntityId()` | não existe | sim, 4 bytes | sim, 4 bytes | sim, 8 bytes |
| `GetInstanceID()` | sim | sim | aviso | **erro** |

Para servir a duas versões, separe com `#if UNITY_6000_4_OR_NEWER`. `FindAnyObjectByType` não promete qual objeto devolve: se há mais de um na cena, guarde a referência com `[SerializeField]`.

O que mudou de comportamento, sem erro de compilação:

- **6.6:** em projeto novo, entrar em Play [não zera mais as variáveis `static`](https://docs.unity.com/en-us/engine/6000.7/manual/whats-new/unity66). Zere em um método com `[RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]`.
- **6.5:** o log do editor passa a ficar no projeto, em `Logs/Editor.log`. O Built-in Render Pipeline está [descontinuado](https://docs.unity.com/en-us/engine/6000.7/manual/upgrade-guides/upgrade-guide-unity65), com suporte até o fim da 6.7 LTS.
- **6.4:** `Object.Destroy` chama `OnDisable` em toda a hierarquia, e não só nos filhos diretos. Tire a gambiarra que repassava a chamada.

## Verifique

- `python3 <skill>/scripts/referencias.py . > antes.txt`, e de novo depois da mudança: a segunda saída não pode ter linha nova. O script [referencias.py](scripts/referencias.py) lista cada "Missing Script" com arquivo e linha, sem abrir a Unity. No projeto aberto do Input System, com 50 MB, levou 1 s, e trocar o GUID de um script fez aparecer só a cena que o usava (medido em 30/12/2026).
- `unity projects verify` sai com 0: nenhum `.meta` faltando, GUID repetido ou conflito esquecido.
- O log não tem `error CS`, e o relatório dos testes existe. Relatório ausente quer dizer que nada rodou.
- Zero alocação por quadro nos sistemas centrais (coluna *GC Alloc* do Profiler).
- O build de desenvolvimento roda no aparelho alvo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/csharp.mjs unity-workflow` e `node bancada/scripts.mjs unity-workflow`.

## Armadilhas

- **O editor aberto não responde à CLI.** Com erro de compilação, ele entra em *Safe Mode* e o pacote Pipeline não carrega. `unity status` mostra os erros: conserte o C#, e ele volta.
- **`if (obj != null)` com `?.`:** objetos Unity destruídos enganam o operador `?.`. Compare com `== null`.
- **Corrotina morre** quando o objeto é desativado.
- **Mover com física em `Update`** treme. Use `FixedUpdate` e interpolação.
- **Vários `MonoBehaviour` em um `.cs`** funcionam no editor e podem [derrubar o build](https://github.com/Unity-Technologies/skills/blob/main/skills/unity-cli/references/build-run-test.md), com "level0 is corrupted". Um por arquivo, com o nome da classe.
- **Git LFS** para arte, desde o primeiro commit. A pasta `Library/` nunca entra.

## Skills vizinhas

`unity-tests-ci` escreve os testes e leva ao GitHub. `game-architecture` separa lógica e cena. `engine-mcp` compara os servidores MCP. `ci-builds` tem os portões de qualquer engine.

Fontes, abertas em 30/12/2026: [Unity CLI](https://docs.unity.com/en-us/unity-cli/use-unity-cli), [comandos](https://docs.unity.com/en-us/unity-cli/reference/editor-project-commands), [argumentos do editor](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor), guias de atualização para a [6.4](https://docs.unity.com/en-us/engine/6000.7/manual/upgrade-guides/upgrade-guide-unity64), a [6.5](https://docs.unity.com/en-us/engine/6000.7/manual/upgrade-guides/upgrade-guide-unity65) e a [6.6](https://docs.unity.com/en-us/engine/6000.7/manual/upgrade-guides/upgrade-guide-unity66), [`linearVelocity`](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Rigidbody-linearVelocity.html) e [`simulationMode`](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Physics-simulationMode.html). A tabela por versão foi lida no código de referência da Unity: `UnityEngineObject.bindings.cs` na [6.0](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.0/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), [6.3](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.3/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), [6.4](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.4/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), [6.5](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.5/Runtime/Export/Scripting/UnityEngineObject.bindings.cs) e [6.7](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.7/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), e [`Rigidbody.deprecated.cs`](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.7/Modules/Physics/ScriptBindings/Rigidbody.deprecated.cs).
