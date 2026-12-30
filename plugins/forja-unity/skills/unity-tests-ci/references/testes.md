# Testes na Unity, com os assemblies prontos

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3, com o Test Framework 1.6, que já vem com o editor.

## Pastas

```text
Assets/
├── Codigo/              Jogo.asmdef                  Vida.cs
└── Testes/
    ├── EditMode/        Jogo.Testes.EditMode.asmdef  VidaTestes.cs
    └── PlayMode/        Jogo.Testes.PlayMode.asmdef  CenasPlayMode.cs
```

O `Jogo.asmdef` está em `unity-workflow`. O mínimo dele é `{ "name": "Jogo" }`, mais os pacotes que o código usa em `references`, como `Unity.InputSystem`.

## Os dois `.asmdef` de teste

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

O que decide o tipo do teste é o assembly, e não o nome da pasta: plataforma só `Editor` é Edit Mode. `precompiledReferences` só vale com `overrideReferences` ligado. `UNITY_INCLUDE_TESTS` mantém os testes fora do jogo publicado.

Escreva os dois arquivos como texto e abra o projeto uma vez, para a Unity criar os `.meta`.

## A regra, sem nada da Unity

Este é o molde: quem usa passa o tempo do quadro, e por isso o teste não espera.

```csharp demo/unity/Vida.cs#vida
using System;

/// Vida com um tempo de invulnerabilidade depois do golpe. Não conhece Time nem GameObject: quem usa passa o tempo do quadro.
public sealed class Vida
{
    readonly float invulneravel; // s
    float resta;

    public int Maxima { get; }
    public int Atual { get; private set; }
    public event Action Morreu;

    public Vida(int maxima, float invulneravel) { Maxima = Atual = maxima; this.invulneravel = invulneravel; }

    public void Passo(float dt) => resta -= dt;

    /// Devolve false quando o golpe não contou.
    public bool Ferir(int dano)
    {
        if (Atual == 0 || resta > 0f) return false;
        Atual = Math.Max(0, Atual - dano);
        resta = invulneravel;
        if (Atual == 0) Morreu?.Invoke();
        return true;
    }

    public void Curar(int pontos)
    {
        if (Atual > 0) Atual = Math.Min(Maxima, Atual + pontos);
    }
}
```

## Edit Mode

Os testes rodaram fora da Unity, com o mesmo código:

```csharp demo/unity/VidaTestes.cs#vida-testes
using NUnit.Framework;

public class VidaTestes
{
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void InvulneravelDuraOMesmoEmQualquerTaxa(int fps)
    {
        var vida = new Vida(maxima: 100, invulneravel: 0.5f);
        int golpes = 0;
        for (int quadro = 0; quadro < fps * 2; quadro++) // 2 s encostado no inimigo
        {
            if (vida.Ferir(10)) golpes++;
            vida.Passo(1f / fps);
        }
        Assert.That(golpes, Is.EqualTo(4), "golpes em 2 s, com 0,5 s de invulnerabilidade");
    }

    [Test]
    public void MorreUmaVezSo()
    {
        var vida = new Vida(maxima: 10, invulneravel: 0f);
        int avisos = 0;
        vida.Morreu += () => avisos++;
        vida.Ferir(999);
        vida.Ferir(999);
        Assert.That(vida.Atual, Is.EqualTo(0), "vida não pode ficar negativa");
        Assert.That(avisos, Is.EqualTo(1), "avisos de morte");
    }

    [Test]
    public void CuraTemLimiteENaoRessuscita()
    {
        var vida = new Vida(maxima: 10, invulneravel: 0f);
        vida.Ferir(3);
        vida.Curar(50);
        Assert.That(vida.Atual, Is.EqualTo(10), "cura acima do máximo");
        vida.Ferir(10);
        vida.Curar(5);
        Assert.That(vida.Atual, Is.EqualTo(0), "cura depois da morte");
    }
}
```

O primeiro teste vale por três: a 30, 60 e 144 quadros por segundo, o mesmo inimigo encostado por 2 s acerta 4 golpes. Conta que depende da taxa de quadros aparece aí.

## Play Mode

Um teste só cobre o jogo inteiro contra o erro mais comum, a referência que ficou vazia. Ele abre todas as cenas da lista do build:

```csharp demo/unity/CenasPlayMode.cs#cenas
using System.Collections;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.TestTools;

public class CenasPlayMode
{
    [UnityTest]
    public IEnumerator CadaCenaDoBuildRodaSemErro()
    {
        int abertas = 0;
        for (int i = 0; i < SceneManager.sceneCountInBuildSettings; i++)
        {
            string cena = SceneUtility.GetScenePathByBuildIndex(i);
            if (cena.Contains("InitTestScene")) continue; // a cena provisória do próprio Test Framework, se ela aparecer na lista
            Debug.Log($"abrindo {cena}"); // se reprovar, a última linha destas diz em qual cena foi
            yield return SceneManager.LoadSceneAsync(i);
            for (int quadro = 0; quadro < 60; quadro++) yield return null; // Awake, Start e os primeiros Updates
            Assert.That(SceneManager.GetActiveScene().GetRootGameObjects(), Is.Not.Empty, $"{cena} abriu vazia");
            abertas++;
        }
        Assert.That(abertas, Is.GreaterThan(0), "a lista de cenas do build está vazia");
        // Erro ou exceção no Console que o teste não esperava também reprova, sem precisar de Assert.
    }
}
```

O [Test Framework](https://docs.unity3d.com/Packages/com.unity.test-framework@1.6/api/UnityEngine.TestTools.LogAssert.html) reprova o teste quando aparece no Console uma mensagem que não seja comum ou aviso (página aberta em 30/12/2026). Erro previsto pede `LogAssert.Expect` antes.

Fase que virou Addressable sai da lista do build, e este teste não a abre. Faça outro igual, um endereço por vez: `Addressables.LoadSceneAsync(endereco)` no lugar da carga, e espere o `IsDone`. O assembly de teste passa a referenciar `Unity.Addressables` e `Unity.ResourceManager`.

Para testar física ou tempo, use o mesmo formato: monte os objetos, espere e compare com o `Assert` do NUnit.

- Espere passos de física com `yield return new WaitForFixedUpdate()`, contados em um `for`. Contar quadros muda com a máquina.
- Destrua o que criou em um método com `[UnityTearDown]`. O que sobra entra no teste seguinte.
- Fuja de `WaitForSeconds` longo. Dez testes de 3 s são meio minuto parado em todo envio.

## Conferir no editor

- *Window → General → Test Runner*: as abas *EditMode* e *PlayMode* mostram 5 e 1 testes, contando cada `TestCase`.
- Troque `resta = invulneravel` por `resta = 0f` em `Vida.cs`: três testes ficam vermelhos.
- Esvazie no Inspector um campo que o `Awake` de uma cena usa: `CadaCenaDoBuildRodaSemErro` reprova com a exceção, e o log diz a cena.
- Tirar uma cena da lista não reprova: o teste só abre as que estão nela. Confira no log se todas aparecem.

## Só na Unity

- **`Assembly-CSharp` não pode ser referenciado.** Código do jogo fora de um `.asmdef` fica invisível para os testes.
- **Classe `internal`** aparece para o teste com `[assembly: InternalsVisibleTo("Jogo.Testes.EditMode")]` no assembly do jogo.
- **Corrotina não roda em Edit Mode.** `StartCoroutine` pede Play Mode.
- **Teste de script de editor** é Edit Mode e precisa referenciar o assembly do editor (`Jogo.Editor`).

Fontes, abertas em 30/12/2026: [Edit Mode e Play Mode](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/test-framework-introduction/getting-started/edit-mode-vs-play-mode-tests), [criar o assembly de teste](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/test-framework-introduction/getting-started/workflow-create-test-assembly) e [formato do `.asmdef`](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/script-compilation/assembly-definition-files/file-format).
