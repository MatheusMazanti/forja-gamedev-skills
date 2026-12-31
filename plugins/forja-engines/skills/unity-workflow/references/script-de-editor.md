# Script de editor: montar cena e prefab por código

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova).

O agente não escreve YAML. Ele escreve um método que chama a mesma API que o editor usa, e a Unity grava o arquivo certo. Quando o nível muda, você edita o texto e roda o método de novo.

| Arquivo | Assembly | Faz |
|---|---|---|
| `PlantaDoNivel.cs` | `Jogo` | lê o nível em texto; testado em [PlantaDoNivelTestes.cs](../demo/unity/PlantaDoNivelTestes.cs) |
| `Nivel.cs` | `Jogo` | asset que junta o texto e os prefabs |
| `Moeda.cs` | `Jogo` | um componente com campo privado, para o exemplo do prefab |
| `MontarNivel.cs` | `Jogo.Editor` | cria e salva a cena de cada `Nivel` |
| `CriarMoeda.cs` | `Jogo.Editor` | cria um prefab a partir de um FBX |

## O nível é um arquivo de texto

`Assets/Niveis/Nivel1.txt`, com 2 m por letra:

```text
#########
#J..o...#
#.###.#.#
#...o.#o#
#########
```

```csharp demo/unity/PlantaDoNivel.cs#planta
using System;
using System.Collections.Generic;
using UnityEngine;

public readonly struct Peca
{
    public readonly char Tipo;
    public readonly Vector3 Posicao;
    public Peca(char tipo, Vector3 posicao) { Tipo = tipo; Posicao = posicao; }
}

/// Lê um nível escrito em texto: # parede, o moeda, J jogador, . vazio. A primeira linha é o fundo (z maior) e o centro fica em (0, 0, 0).
public static class PlantaDoNivel
{
    public const char Parede = '#', Moeda = 'o', Jogador = 'J', Vazio = '.';

    public static List<Peca> Ler(string texto, float celula)
    {
        string[] linhas = texto.Replace("\r", "").Trim('\n').Split('\n'); // no Windows o arquivo vem com \r\n
        int largura = linhas[0].Length, jogadores = 0;
        var pecas = new List<Peca>();
        for (int l = 0; l < linhas.Length; l++)
        {
            if (linhas[l].Length != largura) throw new FormatException($"linha {l + 1}: tem {linhas[l].Length} colunas, e a primeira tem {largura}");
            for (int c = 0; c < largura; c++)
            {
                char tipo = linhas[l][c];
                if (tipo == Vazio) continue;
                if (tipo != Parede && tipo != Moeda && tipo != Jogador) throw new FormatException($"linha {l + 1}, coluna {c + 1}: '{tipo}' não é uma peça");
                if (tipo == Jogador) jogadores++;
                pecas.Add(new Peca(tipo, new Vector3((c - (largura - 1) * 0.5f) * celula, 0f, ((linhas.Length - 1) * 0.5f - l) * celula)));
            }
        }
        if (jogadores != 1) throw new FormatException($"o nível precisa de um jogador (J), e tem {jogadores}");
        return pecas;
    }
}
```

O erro diz a linha e a coluna, e aparece antes de qualquer cena mudar.

```csharp demo/unity/Nivel.cs#nivel
using UnityEngine;

[CreateAssetMenu(menuName = "Jogo/Nível")]
public sealed class Nivel : ScriptableObject
{
    public TextAsset planta;                    // um .txt em Assets/, que se edita como texto
    [Min(0.1f)] public float celula = 2f;       // metros por letra
    public GameObject parede, moeda, jogador;
    public GameObject[] fixos = { };            // câmera, luz, HUD: tudo o que todo nível tem. Vazio, a cena nasce com a câmera e a luz da Unity

    public GameObject Prefab(char tipo) => tipo == PlantaDoNivel.Parede ? parede : tipo == PlantaDoNivel.Moeda ? moeda : jogador;
}
```

Crie o asset em *Assets → Create → Jogo → Nível* e arraste o texto e os prefabs. É a única parte manual, uma vez por nível.

## Cena

```csharp demo/unity/MontarNivel.cs#montar
using System;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class MontarNivel
{
    const string Pasta = "Assets/NiveisGerados"; // ninguém edita estas cenas à mão

    [MenuItem("Jogo/Montar todos os níveis")]
    public static void Todos()
    {
        // NewScene joga fora o que está aberto e não foi salvo. Sem janela não há o que perder nem quem responder.
        if (!Application.isBatchMode && !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) return;
        string[] achados = AssetDatabase.FindAssets("t:Nivel");
        if (achados.Length == 0) throw new InvalidOperationException("nenhum asset do tipo Nivel no projeto");
        foreach (string guid in achados) Montar(AssetDatabase.LoadAssetAtPath<Nivel>(AssetDatabase.GUIDToAssetPath(guid)));
    }

    static void Montar(Nivel nivel)
    {
        var pecas = PlantaDoNivel.Ler(nivel.planta.text, nivel.celula); // erro no texto aparece antes de mexer em qualquer cena
        // DefaultGameObjects já traz câmera e luz. Se elas vêm em fixos, a cena começa vazia, ou ficaria com duas de cada.
        Scene cena = EditorSceneManager.NewScene(nivel.fixos.Length > 0 ? NewSceneSetup.EmptyScene : NewSceneSetup.DefaultGameObjects, NewSceneMode.Single);

        Transform raiz = new GameObject("Nivel").transform;
        foreach (Peca p in pecas)
        {
            var objeto = (GameObject)PrefabUtility.InstantiatePrefab(nivel.Prefab(p.Tipo), raiz); // Instantiate faria uma cópia sem ligação
            objeto.transform.localPosition = p.Posicao;
            PrefabUtility.RecordPrefabInstancePropertyModifications(objeto.transform); // sem isto, a posição se perde ao salvar e reabrir
        }
        foreach (GameObject fixo in nivel.fixos) PrefabUtility.InstantiatePrefab(fixo);
        int cameras = cena.GetRootGameObjects().Sum(o => o.GetComponentsInChildren<Camera>().Length);
        if (cameras != 1) Debug.LogWarning($"{nivel.name}: {cameras} câmeras. O normal é uma, em fixos ou no prefab do jogador");

        if (!AssetDatabase.IsValidFolder(Pasta)) AssetDatabase.CreateFolder("Assets", "NiveisGerados"); // SaveScene não cria pasta
        string caminho = $"{Pasta}/{nivel.name}.unity";
        if (!EditorSceneManager.SaveScene(cena, caminho)) throw new IOException($"a Unity não salvou {caminho}");

        EditorBuildSettingsScene[] lista = EditorBuildSettings.scenes;
        if (!lista.Any(c => c.path == caminho)) EditorBuildSettings.scenes = lista.Append(new EditorBuildSettingsScene(caminho, true)).ToArray();
        Debug.Log($"{caminho}: {pecas.Count} peças");
    }
}
```

Rode de um destes jeitos:

```bash
unity run . -- -executeMethod MontarNivel.Todos                          # editor fechado
unity command script eval "MontarNivel.Todos();" --project-path .        # editor aberto
Unity -batchmode -quit -projectPath . -executeMethod MontarNivel.Todos -logFile -
```

Com o editor aberto, ele pergunta se quer salvar a cena atual, e o comando espera a resposta da pessoa.

A cena é refeita do zero a cada vez:

- O que alguém pôs nela à mão some. Câmera, luz e HUD entram como prefab em `fixos`, ou em outra cena carregada por cima. Com `fixos` vazio, a cena nasce com a câmera e a luz da Unity. Com qualquer prefab ali, ela nasce sem as duas: ponha as suas. Vale também para a câmera que vem dentro do prefab do jogador: ponha a luz em `fixos`, e a câmera da Unity não entra. O Console avisa quando a conta não dá uma câmera.
- O arquivo `.unity` muda inteiro no Git, porque os identificadores internos são novos. Rode só quando o nível mudar, e revise o `.txt`, não a cena.

## Prefab

```csharp demo/unity/CriarMoeda.cs#criar-moeda
using System;
using System.IO;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

public static class CriarMoeda
{
    const string Modelo = "Assets/Modelos/Moeda.fbx", Destino = "Assets/Prefabs/Moeda.prefab";

    [MenuItem("Jogo/Criar o prefab da moeda")]
    public static void Criar()
    {
        var modelo = AssetDatabase.LoadAssetAtPath<GameObject>(Modelo);
        if (modelo == null) throw new FileNotFoundException($"não achei {Modelo}");

        var raiz = new GameObject("Moeda", typeof(SphereCollider), typeof(Moeda));
        try
        {
            PrefabUtility.InstantiatePrefab(modelo, raiz.transform); // o modelo entra como filho: exportar o FBX de novo atualiza o prefab
            var toque = raiz.GetComponent<SphereCollider>();
            toque.isTrigger = true;
            toque.radius = 0.5f;
            Gravar(raiz.GetComponent<Moeda>(), "valor", campo => campo.intValue = 10);

            if (!AssetDatabase.IsValidFolder("Assets/Prefabs")) AssetDatabase.CreateFolder("Assets", "Prefabs");
            PrefabUtility.SaveAsPrefabAsset(raiz, Destino, out bool salvou); // por cima do que existe: o GUID continua o mesmo
            if (!salvou) throw new IOException($"a Unity não salvou {Destino}");
        }
        finally { Object.DestroyImmediate(raiz); } // a montagem aconteceu na cena aberta; não deixe sobra nela
    }

    /// Escreve em campo privado com [SerializeField], como o Inspector faz.
    static void Gravar(Object alvo, string nome, Action<SerializedProperty> mudar)
    {
        var dados = new SerializedObject(alvo);
        SerializedProperty campo = dados.FindProperty(nome);
        if (campo == null) throw new ArgumentException($"{alvo.GetType().Name} não tem o campo serializado '{nome}'"); // FindProperty não avisa
        mudar(campo);
        dados.ApplyModifiedPropertiesWithoutUndo();
    }
}
```

```csharp demo/unity/Moeda.cs#moeda
using UnityEngine;

public sealed class Moeda : MonoBehaviour
{
    [SerializeField, Min(1)] int valor = 1;
    public int Valor => valor;
}
```

`SerializedObject` é o jeito de preencher campo privado com `[SerializeField]`. O nome é o do campo no C#. Para ligar outro objeto, use `campo.objectReferenceValue = outro`.

## Conferir no editor

- O Console mostra `Assets/NiveisGerados/Nivel1.unity: 33 peças` para o mapa acima, e a cena abre com o jogador perto do canto do fundo, à esquerda.
- No *Hierarchy*, os objetos do nível aparecem em azul: continuam ligados ao prefab. Mude o prefab da parede, e todas mudam.
- A cena tem uma câmera só e um *Audio Listener* só, com `fixos` vazio ou cheio.
- Rode duas vezes seguidas: o `.meta` da cena não muda. É ele que segura quem aponta para ela.
- `python3 <skill>/scripts/referencias.py .` não acusa nada novo.

## Só na Unity

- **Posição que volta para zero ao reabrir a cena.** Mudou a instância de um prefab por código? Chame `RecordPrefabInstancePropertyModifications`, ou a mudança [se perde](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityeditor/prefabutility/recordprefabinstancepropertymodifications) (página aberta em 30/12/2026).
- **`Instantiate` no lugar de `InstantiatePrefab`** solta o objeto do prefab. Funciona no dia, e a manutenção morre depois.
- **`FindProperty` devolve `null` em silêncio** quando o nome está errado ou o campo não é serializado.
- **Asset criado por código sem salvar** some: depois de `CreateAsset` ou de mudar um `ScriptableObject`, chame `AssetDatabase.SaveAssets()`.
- **Gerar por cima do mesmo caminho mantém o GUID.** Apagar e criar de novo troca, e quem apontava para ele fica vazio.
- **Exceção reprova.** Em batch mode, ela faz o editor [sair com código 1](https://docs.unity.com/en-us/engine/6000.3/manual/unity-editor/command-line-arguments/editor). `Debug.LogError` sozinho não faz.
