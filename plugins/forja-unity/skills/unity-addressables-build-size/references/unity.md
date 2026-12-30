# Tamanho do build e Addressables: o código e a montagem

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS com o `com.unity.addressables` 2.10 e para a 6.7, a LTS atual, com o 4.2: os nomes foram conferidos na documentação dos dois.

São sete arquivos. `Peso` e `Acervo` fazem a conta e não usam nada da Unity. Os testes estão em [PesoTestes.cs](../demo/unity/PesoTestes.cs) e [AcervoTestes.cs](../demo/unity/AcervoTestes.cs), e servem também no Edit Mode do seu projeto.

## Relatório de peso

`Peso.cs` fica em qualquer pasta de código. `RelatorioDePeso.cs` vai para `Assets/Editor`.

```csharp demo/unity/Peso.cs#peso
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

/// A conta do relatório: soma por arquivo, separa por categoria e compara dois builds.
public static class Peso
{
    /// Junta os pedaços com o mesmo nome (textura e Sprite do mesmo PNG, por exemplo), maior primeiro.
    public static List<(string nome, long bytes)> Somar(IEnumerable<(string nome, long bytes)> pedacos)
    {
        var soma = new Dictionary<string, long>();
        foreach (var (nome, bytes) in pedacos) { soma.TryGetValue(nome, out long antes); soma[nome] = antes + bytes; }
        return soma.Select(p => (p.Key, p.Value)).OrderByDescending(p => p.Value).ThenBy(p => p.Key, StringComparer.Ordinal).ToList();
    }

    /// tipo: o nome do tipo da Unity, como vem no relatório do build.
    public static string Categoria(string tipo) => tipo switch
    {
        "Texture2D" or "Texture2DArray" or "Texture3D" or "Cubemap" or "Sprite" or "SpriteAtlas" => "Texturas",
        "AudioClip" => "Áudio",
        "Mesh" => "Malhas",
        "AnimationClip" or "AnimatorController" or "Avatar" => "Animação",
        "Shader" or "ComputeShader" => "Shaders",
        "Font" => "Fontes",
        _ => "Outros",
    };

    /// Por que o último build não serve de medida, ou null se serve. Gravar um relatório vazio faria tudo "sumir" na próxima comparação.
    public static string Recusa(string tipo, bool deuCerto, int pecas) =>
        tipo != "Player" ? $"o último build foi de {tipo}, e não do Player: faça o do Player de novo"
        : !deuCerto ? "o último build do Player falhou ou foi cancelado"
        : pecas == 0 ? "o último build aproveitou o conteúdo do anterior e não o lista: faça um Clean build"
        : null;

    /// O que mudou de um build para o outro, maior mudança primeiro. Negativo é o que emagreceu.
    public static List<(string nome, long mudou)> Comparar(IEnumerable<(string nome, long bytes)> antes, IEnumerable<(string nome, long bytes)> depois) =>
        Somar(antes.Select(a => (a.nome, -a.bytes)).Concat(depois)).Where(p => p.bytes != 0).OrderByDescending(p => Math.Abs(p.bytes)).ToList();

    public static string Mega(long bytes) => (bytes / 1048576.0).ToString("0.00", CultureInfo.InvariantCulture) + " MB";

    public static string Gravar(IEnumerable<(string nome, long bytes)> itens) => string.Join("\n", itens.Select(i => $"{i.bytes}\t{i.nome}"));
    public static List<(string nome, long bytes)> Ler(string texto) =>
        texto.Split('\n').Select(l => l.TrimEnd('\r').Split('\t')).Where(c => c.Length == 2).Select(c => (c[1], long.Parse(c[0], CultureInfo.InvariantCulture))).ToList();
}
```

```csharp demo/unity/RelatorioDePeso.cs#relatorio
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

/// Fica em Assets/Editor. Lê o último build do Player, mostra o que pesa e compara com a vez anterior.
public static class RelatorioDePeso
{
    const string Arquivo = "peso-do-build.tsv"; // na pasta do projeto; o anterior vira peso-do-build-antes.tsv

    [MenuItem("Tools/Peso do último build")]
    public static void Mostrar()
    {
        BuildReport relatorio = BuildReport.GetLatestReport();
        if (relatorio == null) throw new InvalidOperationException("faça um build do Player antes"); // exceção, e não LogError: sem janela, só ela sai com erro

        var arquivos = new List<(string nome, long bytes)>();
        var categorias = new List<(string nome, long bytes)>();
        foreach (PackedAssets pacote in relatorio.packedAssets)
            foreach (PackedAssetInfo p in pacote.contents)
            {
                arquivos.Add((string.IsNullOrEmpty(p.sourceAssetPath) ? "(embutido)" : p.sourceAssetPath, (long)p.packedSize));
                categorias.Add((Peso.Categoria(p.type?.Name), (long)p.packedSize));
            }

        // Na 6.7, o último build pode ser o dos Addressables. Sai antes de gravar.
        string recusa = Peso.Recusa(relatorio.summary.buildType.ToString(), relatorio.summary.result == BuildResult.Succeeded, arquivos.Count);
        if (recusa != null) throw new InvalidOperationException(recusa);

        List<(string nome, long bytes)> agora = Peso.Somar(arquivos);
        Escrever("Assets por categoria, antes da compressão", Peso.Somar(categorias));
        Escrever("Os 20 maiores assets", agora.Take(20));

        // Código, motor e StreamingAssets não são assets empacotados: só aparecem entre os arquivos da saída.
        BuildFile[] saida = relatorio.GetFiles();
        Escrever("A saída, pelo papel de cada arquivo", Peso.Somar(saida.Select(f => (f.role, (long)f.size))));
        Escrever("Os 20 maiores arquivos da saída", Peso.Somar(saida.Select(f => (f.path, (long)f.size))).Take(20));
        if (File.Exists(Arquivo))
        {
            string antes = File.ReadAllText(Arquivo);
            Escrever("O que mais mudou desde o relatório anterior", Peso.Comparar(Peso.Ler(antes), agora).Take(20));
            File.WriteAllText("peso-do-build-antes.tsv", antes);
        }
        File.WriteAllText(Arquivo, Peso.Gravar(agora));
        Debug.Log($"Saída do build: {Peso.Mega((long)relatorio.summary.totalSize)} em {relatorio.summary.outputPath}. Lista inteira em {Arquivo}.");
    }

    static void Escrever(string titulo, IEnumerable<(string nome, long bytes)> linhas) =>
        Debug.Log(titulo + "\n" + string.Join("\n", linhas.Select(l => $"{Peso.Mega(l.bytes),12}  {l.nome}")));
}
```

Faça um build do Player e abra *Tools → Peso do último build*. Sem janela:

```bash
Unity -batchmode -quit -projectPath . -executeMethod RelatorioDePeso.Mostrar -logFile -
```

- Guarde o `peso-do-build.tsv` junto da versão: é o "antes" do próximo corte.
- As duas listas de assets somam bytes **antes** da compressão, e não têm código, motor nem a pasta `StreamingAssets`, onde ficam vídeo solto, banco de som e os bundles locais. O que falta para fechar a conta está nas duas listas da saída.
- Na 6.7, a lista da saída inclui também os arquivos que estão dentro de um pacote comprimido: não some o pacote e o conteúdo dele.
- O conteúdo das próprias cenas (`level0`, `level1`) só aparece na 6.7. Na 6.3, aparece o que elas usam.
- **O último build precisa ser o do Player.** Na 6.7, refazer os Addressables em *Content Directory* depois dele troca o relatório. O script reprova nesse caso, e também se o build falhou ou não listou os assets, sem mexer no `.tsv`.
- Addressables têm outro relatório, em `Library/com.unity.addressables/buildlayout.json`.
- A fonte do TextMesh Pro conta como textura: procure os `.asset` grandes.
- Sem o script, o mesmo resumo está no Editor.log, logo depois do build. Na 6.5 ou mais nova, ele fica no projeto, em `Logs/Editor.log`. Antes disso: `%LOCALAPPDATA%\Unity\Editor\Editor.log` no Windows, `~/Library/Logs/Unity/Editor.log` no macOS e `~/.config/unity3d/Editor.log` no Linux.

## Acervo.cs: quem usa, quem soltou

O Addressables já conta referências por carga. Falta a ele o que o jogo precisa: um pedido só por arquivo, a espera antes de fechar, tentar de novo depois de uma falha e dizer quem esqueceu de soltar.

```csharp demo/unity/Acervo.cs#acervo
using System;
using System.Collections.Generic;

/// Um pedido por chave, contagem de donos e uma espera antes de fechar. TPedido é o handle do Addressables, no jogo.
public sealed class Acervo<TPedido>
{
    sealed class Item { public TPedido pedido; public int donos; public double livreDesde; }

    readonly Dictionary<string, Item> itens = new Dictionary<string, Item>();
    readonly List<string> vencidos = new List<string>();
    readonly Func<string, TPedido> abrir;
    readonly Action<TPedido> fechar;
    readonly Func<TPedido, bool> falhou;
    readonly double espera;

    public Acervo(Func<string, TPedido> abrir, Action<TPedido> fechar, Func<TPedido, bool> falhou, double espera)
    { this.abrir = abrir; this.fechar = fechar; this.falhou = falhou; this.espera = espera; }

    public int Abertos => itens.Count;

    /// Mais um dono. Só abre na primeira vez, ou de novo se a tentativa anterior falhou.
    public TPedido Pegar(string chave)
    {
        if (!itens.TryGetValue(chave, out Item item)) itens[chave] = item = new Item { pedido = abrir(chave) };
        else if (falhou(item.pedido)) { fechar(item.pedido); item.pedido = abrir(chave); } // senão a falha ficaria guardada para sempre
        item.donos++;
        return item.pedido;
    }

    /// Menos um dono. O pedido continua aberto durante a espera: se alguém pegar de novo, nada recarrega.
    public void Soltar(string chave, double agora)
    {
        if (!itens.TryGetValue(chave, out Item item) || item.donos == 0) throw new InvalidOperationException($"{chave}: solto mais vezes do que foi pego");
        if (--item.donos == 0) item.livreDesde = agora;
    }

    /// Fecha quem está sem dono há mais tempo que a espera. Com double.PositiveInfinity, fecha tudo o que está sem dono.
    public int Limpar(double agora)
    {
        vencidos.Clear();
        foreach (var par in itens) if (par.Value.donos == 0 && agora - par.Value.livreDesde >= espera) vencidos.Add(par.Key);
        foreach (string chave in vencidos) { fechar(itens[chave].pedido); itens.Remove(chave); }
        return vencidos.Count;
    }

    /// Quem ainda tem dono, um por linha. No menu principal, tudo o que aparecer aqui é vazamento.
    public string EmUso()
    {
        var linhas = new List<string>();
        foreach (var par in itens) if (par.Value.donos > 0) linhas.Add($"{par.Key}: {par.Value.donos}");
        linhas.Sort(StringComparer.Ordinal);
        return string.Join("\n", linhas);
    }
}
```

## AcervoDePrefabs.cs: o acervo ligado ao Addressables

```csharp demo/unity/AcervoDePrefabs.cs#prefabs
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

/// O acervo do jogo inteiro. Cria a si mesmo antes da primeira cena.
public sealed class AcervoDePrefabs : MonoBehaviour
{
    const double Espera = 10; // s: cobre a troca de fase sem recarregar o que as duas usam

    static Acervo<AsyncOperationHandle<GameObject>> acervo;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Criar()
    {
        acervo = new Acervo<AsyncOperationHandle<GameObject>>(
            chave => Addressables.LoadAssetAsync<GameObject>(chave),
            pedido => Addressables.Release(pedido),
            pedido => pedido.IsDone && pedido.Status == AsyncOperationStatus.Failed,
            Espera);
        var objeto = new GameObject(nameof(AcervoDePrefabs));
        DontDestroyOnLoad(objeto);
        objeto.AddComponent<AcervoDePrefabs>();
    }

    public static AsyncOperationHandle<GameObject> Pegar(AssetReferenceGameObject prefab) => acervo.Pegar(prefab.RuntimeKey.ToString());
    public static void Soltar(AssetReferenceGameObject prefab) => acervo.Soltar(prefab.RuntimeKey.ToString(), Time.realtimeSinceStartup);
    public static string EmUso() => acervo.EmUso();

    /// Ligue em Application.lowMemory, no celular.
    public static void FecharOcioso() => acervo.Limpar(double.PositiveInfinity);

    void Update() => acervo.Limpar(Time.realtimeSinceStartup);
}
```

## PrefabSobDemanda.cs

Ponha em um objeto vazio, no lugar onde o prefab deve nascer, e escolha o prefab no campo. Quem liga e desliga o objeto decide a memória.

```csharp demo/unity/PrefabSobDemanda.cs#demanda
using System.Collections;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

/// Carrega e cria um prefab enquanto este objeto está ligado. Ligue e desligue o objeto por distância, sala ou menu.
public sealed class PrefabSobDemanda : MonoBehaviour
{
    [SerializeField] AssetReferenceGameObject prefab; // e não GameObject: referência direta põe o prefab inteiro na cena

    GameObject copia;

    void OnEnable() => StartCoroutine(Carregar());

    IEnumerator Carregar()
    {
        AsyncOperationHandle<GameObject> pedido = AcervoDePrefabs.Pegar(prefab);
        if (!pedido.IsDone) yield return pedido;
        if (pedido.Status == AsyncOperationStatus.Succeeded) copia = Instantiate(pedido.Result, transform);
        else Debug.LogError($"{name}: não carregou {prefab.RuntimeKey}", this);
    }

    void OnDisable() // também roda ao destruir, e ao trocar de cena
    {
        if (copia != null) Destroy(copia); // primeiro a cópia, depois o arquivo de onde ela veio
        AcervoDePrefabs.Soltar(prefab);
    }
}
```

Se o objeto é desligado no meio da carga, a corrotina morre e `OnDisable` solta. O arquivo termina de carregar e é fechado depois da espera.

## FasePorEndereco.cs

```csharp demo/unity/FasePorEndereco.cs#fase
using System;
using System.Collections;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

public static class FasePorEndereco
{
    /// Chame com StartCoroutine em um objeto que sobrevive à troca (DontDestroyOnLoad).
    public static IEnumerator Abrir(string endereco, Action<float> progresso = null)
    {
        AsyncOperationHandle<SceneInstance> pedido = Addressables.LoadSceneAsync(endereco, LoadSceneMode.Single);
        while (!pedido.IsDone) { progresso?.Invoke(pedido.PercentComplete); yield return null; }
        if (pedido.Status == AsyncOperationStatus.Succeeded) yield break; // a cena anterior sai e é solta sozinha
        Debug.LogError($"não abriu a cena {endereco}: {pedido.OperationException}");
        Addressables.Release(pedido);
    }
}
```

Deixe na *Scene List* só uma cena pequena de abertura. As fases viram Addressable e saem de lá, senão entram duas vezes no build.

**Jogo em rede é exceção.** O Netcode for GameObjects [recusa cena fora da lista](https://github.com/Unity-Technologies/com.unity.netcode.gameobjects/blob/develop-2.0.0/com.unity.netcode.gameobjects/Runtime/SceneManagement/NetworkSceneManager.cs), com `InvalidSceneName` (lido em 30/12/2026). Com ele, as fases ficam na *Scene List*, e só prefabs e arte viram Addressable. Prefab de rede vindo daqui precisa de `NetworkManager.AddNetworkPrefab` em todas as máquinas antes de ligar a rede ([documentação](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/api/Unity.Netcode.NetworkPrefabHandler.html), aberta em 30/12/2026).

## ConteudoRemoto.cs

```csharp demo/unity/ConteudoRemoto.cs#remoto
using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

public static class ConteudoRemoto
{
    /// Na tela de título, antes de carregar qualquer coisa. Sem internet, o jogo segue com o catálogo que já tem.
    public static IEnumerator AtualizarCatalogo()
    {
        AsyncOperationHandle<List<string>> busca = Addressables.CheckForCatalogUpdates(false);
        yield return busca;
        if (busca.Status == AsyncOperationStatus.Succeeded && busca.Result.Count > 0) yield return Addressables.UpdateCatalogs(busca.Result);
        Addressables.Release(busca);
    }

    /// Quantos bytes faltam baixar. Zero quer dizer que já está no aparelho. Mostre o número e peça permissão.
    public static IEnumerator Tamanho(string rotulo, Action<long> bytes)
    {
        AsyncOperationHandle<long> conta = Addressables.GetDownloadSizeAsync(rotulo);
        yield return conta;
        if (conta.Status == AsyncOperationStatus.Succeeded) bytes(conta.Result);
        Addressables.Release(conta);
    }

    /// Baixa tudo o que tem o rótulo, para o cache do aparelho. Se falhar, ofereça tentar de novo.
    public static IEnumerator Baixar(string rotulo, Action<float> progresso, Action<bool> terminou)
    {
        AsyncOperationHandle baixa = Addressables.DownloadDependenciesAsync(rotulo);
        while (!baixa.IsDone) { progresso(baixa.GetDownloadStatus().Percent); yield return null; } // PercentComplete conta operações, não bytes
        bool certo = baixa.Status == AsyncOperationStatus.Succeeded;
        Addressables.Release(baixa); // sem soltar, os bundles baixados ficam abertos na memória
        terminou(certo);
    }
}
```

Com o catálogo remoto ligado, o Addressables já procura um novo quando inicia. `AtualizarCatalogo` serve para quem ligou *Only update catalogs manually*, ou para o jogo que fica aberto por dias. Chame antes de carregar qualquer coisa: trocar o catálogo com bundles antigos abertos dá conflito.

## Addressables do zero

1. *Window → Package Management → Package Manager*, instale `com.unity.addressables`.
2. *Window → Asset Management → Addressables → Groups* e *Create Addressables Settings*. Versione a pasta `Assets/AddressableAssetsData`.
3. Crie um grupo por conjunto que entra e sai junto: `Fase1`, `Fase2`, `Comum`. Arraste os assets. O que está em `Resources` muda de pasta sozinho.
4. Se o grupo é de bundles, em *Advanced Options*: *Asset Bundle Compression* em LZ4 e *Bundle Mode* em *Pack Together*. Use *Pack Separately* no que se carrega um por vez, como um herói entre vinte. Se é *Content Directory*, deixe o padrão.
5. Nas *Preferences → Addressables*, ligue *Debug Build Layout*.
6. *Build → New Build → Default Build Script*, na janela *Groups*.
7. Em *Play Mode Script*, escolha *Use Existing Build* e jogue. Com `.asmdef`, referencie `Unity.Addressables` e `Unity.ResourceManager`.
8. Abra o *Addressables Report*, aba *Potential Issues*. O que se repete vai para o grupo `Comum`.

O build do Player já refaz os Addressables, se *Build Addressables on Player Build* estiver ligado.

## Conteúdo remoto

1. Em *Addressables → Settings*, ligue *Build Remote Catalog* e aponte *Build & Load Paths* para *Remote*. Isso precisa estar ligado **no build que vai para a loja**: sem ele, o jogo nunca procura catálogo novo.
2. No perfil (*Addressables → Profiles*), troque o endereço remoto pelo do seu servidor. O padrão só serve para testar na própria máquina.
3. Nos grupos baixados, *Build & Load Paths* em *Remote* e compressão LZMA. Ligue *Prevent Updates* nos grupos grandes que mudam pouco e em **todo grupo local**: é o que deixa trocar depois um asset que saiu dentro do jogo. Decida antes do build da loja, porque mudar essa opção mais tarde pede outro build completo.
4. Envie tudo o que saiu em `ServerData/<plataforma>`: bundles, catálogo e `.hash`.
5. Guarde o `addressables_content_state.bin` de cada versão publicada, por plataforma. Sem ele, não há atualização parcial.
6. Para atualizar, crie um ramo no Git e, na janela *Groups*, rode *Tools → Check for Content Update Restrictions*. Ele passa o que mudou nos grupos com *Prevent Updates* para um grupo remoto novo. O ramo existe porque essa arrumação não serve para o próximo build da loja.
7. No mesmo ramo, *Build → Update a Previous Build*, e envie os arquivos novos. Só assets mudam. Código novo pede versão nova na loja.

## Conferir no editor

- O Console mostra as categorias, os 20 maiores assets, os 20 maiores arquivos da saída e o tamanho dela. Da segunda vez em diante, mostra também o que mudou.
- Escreva `AcervoDePrefabs.EmUso()` no Console. Com dois `PrefabSobDemanda` do mesmo prefab ligados, a conta é 2. Ao chegar no menu, vazio é o certo.
- Só com grupo de **bundles**, ligue no Profiler o módulo *Addressable Assets*. Ligando e desligando o objeto do `PrefabSobDemanda`, *Handles* vai a 1, a cópia some na hora, e o bundle fecha 10 s depois. Com dois objetos, continua em 1: o acervo faz um pedido só.
- Com *Content Directory*, esse módulo fica vazio. Tire uma foto no Memory Profiler com o objeto ligado e outra 15 s depois de desligar: a textura e a malha do prefab sumiram da segunda.
- Derrube a rede e carregue um prefab remoto: aparece o erro. Ligue de novo e tente: carrega.

## Só na Unity

- **Material rosa ou malha sumindo** depois de soltar: ainda há cópia viva de um asset fechado. Destrua as cópias antes de soltar.
- **`AssetReference` guarda uma carga só.** Chamar o `LoadAssetAsync` dela pela segunda vez, sem soltar a primeira, falha. O acervo usa `Addressables.LoadAssetAsync` com a chave e evita isso.
- **`DontDestroyOnLoad` em objeto de cena Addressable** não salva os assets dele quando a cena sai. Crie o objeto a partir de um prefab do acervo.
- **Editar com `Use Asset Database`** nunca abre um bundle. Nenhum erro de grupo aparece ali.
- **Menus que mudaram no Addressables 4.2:** o relatório virou *Window → Asset Management → Addressables → Report*, e as configurações abrem pela janela *Groups*, em *Tools → Show Settings in Inspector*. O código desta página serve para bundles e para *Content Directory*. Para converter um projeto, selecione os grupos e use *Convert schema(s) to Content Directory* no menu do botão direito.
- **Voltar de Addressables 3 ou mais novo para o 2** deixa restos que quebram o build: a página [Known issues](https://docs.unity3d.com/Packages/com.unity.addressables@5.0/manual/known-issues.html) (aberta em 30/12/2026) diz o que apagar.
