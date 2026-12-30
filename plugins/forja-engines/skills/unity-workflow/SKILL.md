---
name: unity-workflow
description: Orienta o agente em projetos Unity 6, com o que editar por texto, o que fazer pelo editor, testes em batchmode, cuidados com GUID e arquivos .meta. Use em qualquer projeto Unity ou C# de jogo, com "Missing script", referência perdida, NullReferenceException, compilação lenta ou teste que não roda no CI.
metadata:
  forja-origem: complementar
  forja-verificacao: conhecimento, fonte
---

# Unity workflow

Na Unity, o agente escreve C# muito bem e estraga cenas com facilidade. Cenas e prefabs são YAML ligados por GUID, e uma linha errada vira "Missing Script". A regra é dividir: código por texto, cena pelo editor ou por script de editor.

Os comandos e o código desta página não foram executados aqui: confirme na sua versão. Os comandos de teste seguem o manual oficial. Na tabela de APIs, as linhas de busca de objeto e de identificador foram lidas no código de referência da Unity, e `linearVelocity` e `simulationMode`, na documentação. O resto é prática da área.

## Quando usar

- Projeto com pastas `Assets/` e `ProjectSettings/`.

**Não é esta skill:** ligar o agente ao editor aberto (`engine-mcp`); escolher engine (`engine-choice`).

## O que fica com o plugin da Unity

A Unity mantém um [plugin oficial para agentes](https://docs.unity.com/en-us/ai/unity-plugin/claude-code) (página aberta em 30/12/2026). Instale junto:

```text
/plugin marketplace add Unity-Technologies/unity-agent-plugin
/plugin install unity@unity-agent-plugin
```

Ele cobre o que é da casa: pacotes, UI Toolkit e uGUI, URP, Shader Graph, compras, anúncios e serviços. A Forja cobre a técnica, os números e como provar. A licença dele é a Unity Companion License, que vale só para projetos que dependem da Unity.

## Peça assim

> Projeto Unity **[6.3, URP]**. Implemente **[inventário]** em C#, com a lógica em classes comuns, sem `MonoBehaviour`, e testes em Edit Mode. Não edite `.unity`, `.prefab` nem `.meta` à mão: se precisar mudar a cena, escreva um script de editor com um item de menu que faça isso. Rode os testes em batchmode e mostre o resultado do XML.

## Comandos

```bash
Unity -batchmode -projectPath . -runTests -testPlatform EditMode -testResults res.xml -logFile -
Unity -batchmode -projectPath . -runTests -testPlatform PlayMode -testResults res.xml -logFile -
Unity -batchmode -quit -projectPath . -executeMethod Build.Web -logFile -
```

Não use `-quit` com `-runTests`: a documentação diz que não é suportado durante testes, e o editor pode fechar antes de rodá-los. Se o XML não apareceu, os testes não rodaram. O manual avisa que não há padrão para o código de saída: leia o XML e o log. Feche o editor antes: o projeto só abre em um processo.

## Como fazer

1. **Veja a versão** em `ProjectSettings/ProjectVersion.txt` e o pipeline (URP ou HDRP) em `Packages/manifest.json`. Shader e pós-processamento mudam entre eles.
2. **Ponha a lógica fora do `MonoBehaviour`.** Classe comum é testável em milissegundos.
3. **Use Assembly Definitions** para compilar só o que mudou e para os testes existirem.
4. **Exponha com `[SerializeField] private`** e valide em `OnValidate`.
5. **Dados em `ScriptableObject`**, sem estado de partida dentro dele: no editor, a mudança persiste entre execuções.
6. **Entrada pelo Input System.** `Input.GetAxis` é o antigo.
7. **Versione os `.meta` junto do arquivo.** Mover arquivo sem o `.meta` quebra todas as referências.

## APIs que o agente costuma errar

| Memória velha | Unity 6 |
|---|---|
| `rb.velocity`, `rb.drag` | `rb.linearVelocity`, `rb.linearDamping` |
| `FindObjectOfType<T>()` | `FindAnyObjectByType<T>()`. O `FindFirstObjectByType` dá aviso de obsoleto desde a 6.4 |
| `FindObjectsOfType<T>()` | `FindObjectsByType<T>()` a partir da 6.4; na 6.3, `FindObjectsByType<T>(FindObjectsSortMode.None)` |
| `GetInstanceID()` | `GetEntityId()`, que já existe na 6.3 e devolve `EntityId`, não `int`. O antigo dá aviso na 6.4 e **erro de compilação a partir da 6.5** |
| `CinemachineVirtualCamera` | `CinemachineCamera` (Cinemachine 3) |
| `Physics.autoSimulation` | `Physics.simulationMode` |

`FindAnyObjectByType` não promete qual objeto devolve. Se há mais de um na cena, guarde a referência com `[SerializeField]` em vez de procurar.

## Verifique

- O log não tem `error CS` e o XML de teste existe.
- Nenhum "Missing" na cena depois de mover ou renomear.
- Zero alocação por quadro nos sistemas centrais (coluna *GC Alloc* do Profiler).
- O build de desenvolvimento roda no aparelho alvo.

## Armadilhas

- **`if (obj != null)` com `?.`:** objetos Unity destruídos enganam o operador `?.`. Compare com `== null`.
- **Corrotina morre** quando o objeto é desativado.
- **Mover com física em `Update`** treme. Use `FixedUpdate` e interpolação.
- **Texto YAML** precisa de *Asset Serialization = Force Text*. Ative também o UnityYAMLMerge no Git.
- **Git LFS** para arte, desde o primeiro commit.

## Skills vizinhas

`game-architecture` separa lógica e cena. `ci-builds` automatiza. `engine-mcp` dá olhos ao agente dentro do editor.

Fontes: [testes por linha de comando](https://docs.unity3d.com/6000.3/Documentation/Manual/test-framework/run-tests-from-command-line.html), [opções dos testes](https://docs.unity3d.com/6000.3/Documentation/Manual/test-framework/reference-command-line.html), [`linearVelocity`](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Rigidbody-linearVelocity.html) e [`simulationMode`](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Physics-simulationMode.html), abertas em 30/12/2026; `UnityEngineObject.bindings.cs` nas versões [6.3](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.3/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), [6.4](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.4/Runtime/Export/Scripting/UnityEngineObject.bindings.cs) e [6.5](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.5/Runtime/Export/Scripting/UnityEngineObject.bindings.cs), lido em 29/12/2026.
