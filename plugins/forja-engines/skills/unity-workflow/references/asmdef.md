# Assemblies: os quatro `.asmdef` de um jogo

Não executado aqui; confirme na sua versão. As chaves foram conferidas no [formato do arquivo](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/script-compilation/assembly-definition-files/file-format), aberto em 30/12/2026.

Sem `.asmdef`, todo script cai no `Assembly-CSharp`: mudar uma linha recompila tudo, e os testes não conseguem referenciar o jogo. Quatro arquivos resolvem.

```text
Assets/
├── Codigo/              Jogo.asmdef                  o jogo
├── Editor/              Jogo.Editor.asmdef           menus e scripts de editor; não vai para o build
└── Testes/
    ├── EditMode/        Jogo.Testes.EditMode.asmdef
    └── PlayMode/        Jogo.Testes.PlayMode.asmdef
```

Cada `.asmdef` vale para a pasta dele e as de dentro, até a próxima que tiver o seu.

`Jogo.asmdef`, com os pacotes que o código usa em `references` (tire o Input System se o projeto não tem):

```json
{
    "name": "Jogo",
    "references": ["Unity.InputSystem"],
    "includePlatforms": [],
    "excludePlatforms": [],
    "autoReferenced": true
}
```

`Jogo.Editor.asmdef`:

```json
{
    "name": "Jogo.Editor",
    "references": ["Jogo"],
    "includePlatforms": ["Editor"],
    "excludePlatforms": [],
    "autoReferenced": false
}
```

`Jogo.Testes.EditMode.asmdef`:

```json
{
    "name": "Jogo.Testes.EditMode",
    "references": ["Jogo", "UnityEngine.TestRunner", "UnityEditor.TestRunner"],
    "includePlatforms": ["Editor"],
    "excludePlatforms": [],
    "overrideReferences": true,
    "precompiledReferences": ["nunit.framework.dll"],
    "autoReferenced": false,
    "defineConstraints": ["UNITY_INCLUDE_TESTS"]
}
```

`Jogo.Testes.PlayMode.asmdef`:

```json
{
    "name": "Jogo.Testes.PlayMode",
    "references": ["Jogo", "UnityEngine.TestRunner"],
    "includePlatforms": [],
    "excludePlatforms": [],
    "overrideReferences": true,
    "precompiledReferences": ["nunit.framework.dll"],
    "autoReferenced": false,
    "defineConstraints": ["UNITY_INCLUDE_TESTS"]
}
```

## Regras que derrubam a compilação

- **O nome que vale é o do campo `name`,** e não o do arquivo. Mantenha os dois iguais.
- **Pacote entra em `references` pelo nome do assembly,** e não pelo do pacote: `Unity.InputSystem`, `Unity.Cinemachine`, `Unity.TextMeshPro`. Sem ele, o erro é "The type or namespace name ... could not be found".
- **Uma lista usa só nomes ou só GUIDs.** O Inspector grava `GUID:...` com *Use GUIDs* ligado. Por texto, use nomes, e desligue a opção.
- **Referência em círculo é proibida.** `Jogo` nunca aponta para `Jogo.Editor`. Se precisa, o código está do lado errado.
- **O `Assembly-CSharp` enxerga todo mundo, e ninguém enxerga ele.** Ao criar o primeiro `.asmdef`, o código solto que ele usa vai junto.
- **`includePlatforms` e `excludePlatforms`** não podem ter valor ao mesmo tempo.
- **Com `.asmdef`, a pasta `Editor` deixa de ser especial.** Script de editor dentro de `Codigo/Editor/` entra no `Jogo` e quebra o build, com "The type or namespace name 'UnityEditor'...". Dê a ele um `.asmdef` só do editor.

## Quando dividir mais

Comece com quatro. Divida o `Jogo` quando a compilação incomodar, e separe o que muda pouco. `"noEngineReferences": true` cria um assembly sem Unity nenhuma: a regra do jogo que mora nele pode ser testada com `dotnet test`, fora do editor.

Crie os arquivos como texto e abra o projeto uma vez, para a Unity fazer os `.meta`.
