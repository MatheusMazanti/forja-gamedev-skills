# Save system na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) ou mais nova. Não precisa de pacote.

| Arquivo | O que faz |
|---|---|
| `ArquivoDeSave.cs` | grava, confere, troca, guarda a cópia e escolhe qual dos dois abrir |
| `DadosDoJogo.cs`, `Migracao.cs` | o que é salvo, e como um save antigo chega à versão atual |
| `SaveDoJogo.cs` | o componente: abre no começo, grava em segundo plano, ao pausar e ao sair |
| `IdEstavel.cs`, `GerarIds.cs` | identificador que não muda para baú, porta e item de cena |

`ArquivoDeSave`, `DadosDoJogo` e `Migracao` não usam nada da Unity. Os testes estão em [demo/unity/SaveTestes.cs](../demo/unity/SaveTestes.cs) e servem no Edit Mode do seu projeto. Eles cortam um save de verdade em cada byte possível, trocam um número dentro dele, abrem um save da versão seguinte e um da 99, conferem que o novo entra por troca de nome, simulam um disco que guarda só a metade e gravam 200 vezes de duas threads.

## O arquivo

Uma linha: `soma versão json`. Ficar em uma linha é de propósito: nenhum conversor de fim de linha estraga a soma dos saves que você guardar no repositório.

```csharp demo/unity/ArquivoDeSave.cs#arquivo
using System;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;

public enum EstadoDoSave { Pronto, NaoExiste, Corrompido, VersaoNova }

public readonly struct SaveLido
{
    public readonly EstadoDoSave Estado;
    public readonly int Versao;
    public readonly string Json; // null quando o estado não é Pronto
    public SaveLido(EstadoDoSave estado, int versao = 0, string json = null) { Estado = estado; Versao = versao; Json = json; }
}

/// Um save em disco: "soma versão json", em uma linha. Este formato nunca muda, porque é por ele que uma versão antiga reconhece um save do futuro.
/// Não usa nada da Unity, então pode rodar fora da thread principal.
public class ArquivoDeSave
{
    readonly string caminho, copia, temporario;
    readonly int versaoDoJogo;
    readonly object trava = new object();
    long ultimaOrdem = long.MinValue;

    public ArquivoDeSave(string caminho, int versaoDoJogo)
    {
        this.caminho = Path.GetFullPath(caminho);
        copia = this.caminho + ".bak"; temporario = this.caminho + ".tmp";
        this.versaoDoJogo = versaoDoJogo;
    }

    /// Lança exceção quando não gravou, e nesse caso o save anterior está inteiro. "ordem" cresce a cada foto do estado: a foto velha que chega atrasada é ignorada.
    public void Gravar(string json, long ordem)
    {
        lock (trava)
        {
            if (ordem < ultimaOrdem) return;
            // Quem voltou para uma versão antiga do jogo perderia o progresso em dois autosaves: o primeiro empurra o save novo para a cópia, e o segundo apaga a cópia.
            if (Ler().Estado == EstadoDoSave.VersaoNova) throw new InvalidOperationException("O save é de uma versão mais nova do jogo.");
            Directory.CreateDirectory(Path.GetDirectoryName(caminho));
            string corpo = versaoDoJogo + " " + json;
            Escrever(temporario, Encoding.UTF8.GetBytes(Soma(corpo) + " " + corpo));
            if (LerUm(temporario).Json != json) throw new IOException("O arquivo temporário não confere com o que foi gravado.");
            if (!File.Exists(caminho)) File.Move(temporario, caminho);
            else File.Replace(temporario, caminho, LerUm(caminho).Estado == EstadoDoSave.Pronto ? copia : null); // a cópia recebe o último que funcionava, e nunca um corrompido
            ultimaOrdem = ordem;
        }
    }

    /// Apaga o save e a cópia. Só com o principal apagado, Ler() abre a cópia, e a partida perdida volta. A foto que ainda estava a caminho do disco é ignorada pela "ordem".
    public void Apagar(long ordem)
    {
        lock (trava)
        {
            if (Ler().Estado == EstadoDoSave.VersaoNova) throw new InvalidOperationException("Este save é de uma versão mais nova do jogo, e não foi apagado.");
            ultimaOrdem = ordem;
            foreach (string parte in new[] { temporario, copia, caminho }) Remover(parte); // o principal por último: se o jogo morre no meio, sobra o save de agora, e não o antigo
        }
    }

    public SaveLido Ler()
    {
        lock (trava)
        {
            SaveLido principal = LerUm(caminho), reserva = LerUm(copia);
            // Vem antes da cópia boa: abrir a cópia antiga em silêncio faria o jogador achar que perdeu horas.
            if (principal.Estado == EstadoDoSave.VersaoNova) return principal;
            if (reserva.Estado == EstadoDoSave.VersaoNova) return reserva;
            if (principal.Estado == EstadoDoSave.Pronto) return principal;
            if (reserva.Estado == EstadoDoSave.Pronto) return reserva;
            bool nenhum = principal.Estado == EstadoDoSave.NaoExiste && reserva.Estado == EstadoDoSave.NaoExiste;
            return new SaveLido(nenhum ? EstadoDoSave.NaoExiste : EstadoDoSave.Corrompido);
        }
    }

    protected virtual void Escrever(string destino, byte[] bytes)
    {
        using (var f = new FileStream(destino, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            f.Write(bytes, 0, bytes.Length);
            f.Flush(true); // true leva ao disco antes da troca; sem isso, uma queda de energia deixa um arquivo vazio com o nome certo
        }
    }

    protected virtual void Remover(string arquivo) { if (File.Exists(arquivo)) File.Delete(arquivo); }

    SaveLido LerUm(string arquivo)
    {
        if (!File.Exists(arquivo)) return new SaveLido(EstadoDoSave.NaoExiste);
        var ruim = new SaveLido(EstadoDoSave.Corrompido);
        string texto = File.ReadAllText(arquivo);
        int espaco = texto.IndexOf(' ');
        if (espaco < 0) return ruim;
        string corpo = texto.Substring(espaco + 1);
        if (texto.Substring(0, espaco) != Soma(corpo)) return ruim;
        espaco = corpo.IndexOf(' ');
        if (espaco < 0 || !int.TryParse(corpo.Substring(0, espaco), NumberStyles.None, CultureInfo.InvariantCulture, out int versao)) return ruim;
        return versao > versaoDoJogo ? new SaveLido(EstadoDoSave.VersaoNova, versao) : new SaveLido(EstadoDoSave.Pronto, versao, corpo.Substring(espaco + 1));
    }

    static string Soma(string texto)
    {
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(texto))).Replace("-", "");
    }
}
```

`File.Replace` guarda o save anterior e põe o novo no lugar. Fora do Windows, a Unity faz isso com duas trocas de nome seguidas ([código do Mono dela](https://github.com/Unity-Technologies/mono/blob/unity-6000.3-mbe/mono/metadata/w32file-unix.c), aberto em 30/12/2026). Se o jogo morrer entre as duas, `save.dat` não existe e a cópia está inteira. `Ler` abre a cópia nesse caso, e o teste confere.

## Os dados e a migração

```csharp demo/unity/DadosDoJogo.cs#dados
using System;
using System.Collections.Generic;

/// O que o jogo salva, na versão atual, com os valores de quem começa. Só números, textos e identificadores: nenhum objeto da cena.
[Serializable]
public sealed class DadosDoJogo
{
    public int moedas;
    public List<string> fases = new List<string>();   // identificadores das fases vencidas; o JsonUtility não grava Dictionary
    public List<string> objetos = new List<string>(); // IdEstavel do que já foi aberto ou recolhido
}
```

```csharp demo/unity/Migracao.cs#migracao
using System;
using System.Collections.Generic;

// O formato de cada versão publicada, congelado. Nunca edite uma destas classes: os saves dos jogadores estão assim.
[Serializable] public sealed class DadosV1 { public int ouro; public bool passou_fase_1; }
[Serializable] public sealed class DadosV2 { public int moedas; public bool passou_fase_1; }

/// Leva um save antigo até a versão atual, um degrau por vez.
public sealed class Migracao
{
    readonly List<Func<string, string>> degraus = new List<Func<string, string>>();
    readonly Action<string, object> preencher;
    readonly Func<object, string> escrever;

    /// Na Unity: new Migracao(JsonUtility.FromJsonOverwrite, JsonUtility.ToJson).
    public Migracao(Action<string, object> preencher, Func<object, string> escrever)
    {
        this.preencher = preencher; this.escrever = escrever;
        // 1 para 2: "ouro" virou "moedas".
        Degrau<DadosV1, DadosV2>(d => new DadosV2 { moedas = d.ouro, passou_fase_1 = d.passou_fase_1 });
        // 2 para 3: a única fase marcada virou uma lista.
        Degrau<DadosV2, DadosDoJogo>(d =>
        {
            var novo = new DadosDoJogo { moedas = d.moedas };
            if (d.passou_fase_1) novo.fases.Add("1");
            return novo;
        });
    }

    /// A versão que este jogo grava. Sai do número de degraus: acrescentar um degrau já sobe a versão, e não dá para esquecer um dos dois.
    public int Versao => degraus.Count + 1;

    public DadosDoJogo Abrir(SaveLido save)
    {
        string json = save.Json;
        for (int v = save.Versao; v < Versao; v++) json = degraus[v - 1](json);
        return Ler<DadosDoJogo>(json);
    }

    void Degrau<TDe, TPara>(Func<TDe, TPara> subir) where TDe : class, new() => degraus.Add(json => escrever(subir(Ler<TDe>(json))));

    T Ler<T>(string json) where T : class, new()
    {
        var dados = new T(); // campo que não existe no JSON fica com o valor inicial da classe
        preencher(json, dados);
        return dados;
    }
}
```

**Para mudar o formato depois de publicar a versão 3:**

1. Copie os campos de `DadosDoJogo` para uma classe `DadosV3` em `Migracao.cs`. Ela fica congelada.
2. No degrau de 2 para 3, troque o nome `DadosDoJogo` por `DadosV3`. O que ele faz não muda.
3. Mude `DadosDoJogo` como quiser.
4. Acrescente o degrau no fim. A versão vira 4 sozinha:

```csharp
// 3 para 4: quem já jogava começa com 3 vidas.
Degrau<DadosV3, DadosDoJogo>(d => new DadosDoJogo { moedas = d.moedas, fases = d.fases, objetos = d.objetos, vidas = 3 });
```

**Só acrescentou um campo?** Não precisa de degrau: save sem ele fica com o valor inicial da classe, e o teste confere. Só que uma versão antiga do jogo também abre esse save, ignora o campo e o apaga na próxima gravação. Se isso importa, suba a versão com um degrau que não mexe em nada: `degraus.Add(json => json);`.

## O componente

```csharp demo/unity/SaveDoJogo.cs#componente
using System;
using System.IO;
using UnityEngine;
using UnityEngine.Events;

/// Vai na raiz do prefab Assets/Resources/SaveDoJogo.prefab, com a tela de aviso dentro. Abre o save antes da primeira cena e grava sozinho.
public sealed class SaveDoJogo : MonoBehaviour
{
    public static SaveDoJogo Atual { get; private set; }

    [SerializeField] string nome = "save.dat";
    [SerializeField] float intervalo = 30f;       // s, no mínimo, entre dois autosaves
    [SerializeField] UnityEvent<string> avisar;   // ligue no texto de aviso, que é filho deste objeto
    [SerializeField] UnityEvent<bool> gravando;   // ligue no ícone de salvando, também filho

    public DadosDoJogo Dados { get; private set; } = new DadosDoJogo();

    ArquivoDeSave arquivo;
    Migracao migracao;
    string aviso;
    bool alterado, emSegundoPlano, bloqueado;
    long ordem;
    float proximo;

    // Nasce sozinho, e não em uma cena: dar Play direto em uma fase também funciona.
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Nascer() => Instantiate(Resources.Load<SaveDoJogo>("SaveDoJogo"));

    void Awake()
    {
        if (Atual != null) { Destroy(gameObject); return; }
        Atual = this;
        DontDestroyOnLoad(gameObject);
        migracao = new Migracao(JsonUtility.FromJsonOverwrite, JsonUtility.ToJson);
        arquivo = new ArquivoDeSave(Path.Combine(Application.persistentDataPath, nome), migracao.Versao); // persistentDataPath só abre na thread principal
        try
        {
            SaveLido save = arquivo.Ler();
            if (save.Estado == EstadoDoSave.Pronto) Dados = migracao.Abrir(save);
            else if (save.Estado == EstadoDoSave.Corrompido) aviso = "O save e a cópia estão danificados.";
            else if (save.Estado == EstadoDoSave.VersaoNova) { aviso = "Save de uma versão mais nova. Atualize o jogo para continuar."; bloqueado = true; }
        }
        catch (Exception e) // arquivo preso por outro programa, ou erro em um degrau da migração: o save está lá, e o jogo novo não pode gravar por cima dele
        {
            Debug.LogException(e);
            aviso = "Não foi possível abrir o save. Feche o jogo e tente de novo."; bloqueado = true;
        }
    }

    void Start() { if (aviso != null) avisar.Invoke(aviso); } // no Start, porque a tela de aviso já existe

    /// Chame depois de mexer em Dados. Pedidos próximos viram uma gravação só.
    public void MarcarAlterado() => alterado = true;

    void Update() { if (alterado && !emSegundoPlano && !bloqueado && Time.unscaledTime >= proximo) GravarEmSegundoPlano(); }

    // No celular o sistema pode encerrar o jogo pausado sem avisar: esta é a última chance, e precisa terminar antes de a função voltar.
    void OnApplicationPause(bool pausado) { if (pausado) GravarAgora(); }
    void OnApplicationFocus(bool comFoco) { if (!comFoco) GravarAgora(); }
    void OnApplicationQuit() => GravarAgora();

    /// Grava já, na thread principal. Use antes de fechar ou de trocar de conta. Devolve false se o progresso não está no disco.
    public bool GravarAgora()
    {
        if (arquivo == null || bloqueado) return false;
        if (!alterado && !emSegundoPlano) return true;
        alterado = false;
        Exception erro = Tentar(Foto(), ++ordem); // se há uma gravação em segundo plano, espera por ela
        Terminar(erro);
        return erro == null;
    }

    /// A corrida acabou, ou o jogador pediu para recomeçar. Devolve false se o save continua no disco.
    public bool Apagar()
    {
        if (arquivo == null || bloqueado) return false;
        try { arquivo.Apagar(++ordem); } // a gravação em curso termina antes, e a que chegar depois é ignorada
        catch (Exception e) { Debug.LogException(e); avisar.Invoke("Não foi possível apagar o save."); return false; }
        Dados = new DadosDoJogo();
        alterado = false;
        return true;
    }

    async void GravarEmSegundoPlano()
    {
        emSegundoPlano = true;
        gravando.Invoke(true);
        string json = Foto();
        long minha = ++ordem;
        alterado = false;
#if !UNITY_WEBGL || UNITY_EDITOR
        await Awaitable.BackgroundThreadAsync(); // na web não existe outra thread, e esta linha trava a página
#endif
        Exception erro = Tentar(json, minha);
        await Awaitable.MainThreadAsync();
        if (this == null) return; // o Play Mode acabou no meio
        emSegundoPlano = false;
        gravando.Invoke(false);
        Terminar(erro);
    }

    string Foto() => JsonUtility.ToJson(Dados); // só na thread principal: é nela que o jogo mexe em Dados

    Exception Tentar(string json, long numero)
    {
        try { arquivo.Gravar(json, numero); return null; }
        catch (Exception e) { return e; }
    }

    void Terminar(Exception erro)
    {
        proximo = Time.unscaledTime + intervalo;
        if (erro == null) return;
        alterado = true; // tenta de novo no próximo intervalo
        Debug.LogException(erro);
        avisar.Invoke("Não foi possível salvar."); // nunca falhe calado: o jogador fecha achando que salvou
    }
}
```

- **No projeto:** crie o prefab `Assets/Resources/SaveDoJogo.prefab`, com `SaveDoJogo` na raiz e um *Canvas* como filho, com o texto de aviso e o ícone de salvando. Dentro do prefab, ligue *Avisar* em uma função que mostra o texto, e *Gravando* no ícone. Não ponha o objeto em cena nenhuma: ele nasce antes da primeira, qualquer que ela seja. O *Canvas* precisa ser filho: ligado na tela de uma cena, o aviso para de chegar na primeira troca de cena, sem erro nenhum.
- **No jogo:** `SaveDoJogo.Atual.Dados.moedas += 10;` e depois `SaveDoJogo.Atual.MarcarAlterado();`. No menu *Salvar e sair*, chame `GravarAgora()`; se devolver `false`, pergunte antes de fechar.
- **Fim da corrida ou *Recomeçar*:** `SaveDoJogo.Atual.Apagar();`, que devolve `false` se o save continua no disco. `File.Delete` só no `save.dat` traz a partida perdida de volta, pela cópia. O recorde que fica mora em outro arquivo: outro `ArquivoDeSave`, gravado antes.
- **Nunca ponha em `Dados` um estado passageiro.** Ele pode ir para o disco a qualquer momento. Guarde o último ponto seguro, e não a posição no meio de uma queda.
- **Save que não abriu não é sobrescrito.** Versão mais nova, arquivo preso por outro programa ou erro em um degrau: o jogo avisa e para de gravar, em vez de começar do zero por cima.
- **Por que em segundo plano:** `Flush(true)` espera o disco, e em disco lento isso pode passar de um quadro. O JSON sai na thread principal, porque é nela que o jogo mexe em `Dados`.
- **Por que as duas chamadas não se atropelam:** se o jogador sai no meio de um autosave, `GravarAgora` espera a gravação terminar e grava a foto mais nova. Uma foto velha que chegue depois é ignorada pela `ordem`.

## Identificador de objeto da cena

Nome, posição e ordem na hierarquia mudam quando você edita a fase. `GetEntityId()` muda a cada vez que o jogo abre. Ponha `IdEstavel` em cada baú, porta ou item que o save precisa lembrar.

```csharp demo/unity/IdEstavel.cs#id
using System.Collections.Generic;
using UnityEngine;

/// Identificador que não muda quando a cena é editada. Ponha em cada baú, porta ou item que o save precisa lembrar.
[DisallowMultipleComponent]
public sealed class IdEstavel : MonoBehaviour
{
    [SerializeField] string id; // vazio no prefab; quem preenche é GerarIds, ao salvar a cena

    static readonly HashSet<string> vivos = new HashSet<string>();

    public string Id => id;
    public bool Feito => SaveDoJogo.Atual.Dados.objetos.Contains(id);

    public void MarcarFeito()
    {
        if (Feito) return;
        SaveDoJogo.Atual.Dados.objetos.Add(id);
        SaveDoJogo.Atual.MarcarAlterado();
    }

    void Awake() { if (string.IsNullOrEmpty(id) || !vivos.Add(id)) Debug.LogError("Identificador vazio ou repetido. Abra a cena no editor e salve.", this); }
    void OnDestroy() => vivos.Remove(id);

    /// Posições da lista que precisam de um identificador novo: as vazias e as repetidas. O primeiro da hierarquia fica com o dele.
    public static List<int> PrecisamDeNovo(IReadOnlyList<string> ids)
    {
        var vistos = new HashSet<string>();
        var trocar = new List<int>();
        for (int i = 0; i < ids.Count; i++)
            if (string.IsNullOrEmpty(ids[i]) || !vistos.Add(ids[i])) trocar.Add(i);
        return trocar;
    }
}
```

No baú: em `Start`, `if (id.Feito) gameObject.SetActive(false);`. Ao abrir, `id.MarcarFeito();`.

O identificador nasce ao salvar a cena, com este arquivo dentro de uma pasta `Editor`:

```csharp demo/unity/GerarIds.cs#editor
using System;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

/// Vai em uma pasta chamada Editor. Ao salvar a cena ativa, dá identificador a quem não tem ou repete o de outro.
sealed class GerarIds : AssetModificationProcessor
{
    static string[] OnWillSaveAssets(string[] caminhos)
    {
        if (!caminhos.Any(c => c.EndsWith(".unity"))) return caminhos;
        IdEstavel[] objetos = DaCena();
        foreach (int i in IdEstavel.PrecisamDeNovo(objetos.Select(o => o.Id).ToArray())) Trocar(objetos[i]);
        return caminhos;
    }

    /// Só para cena copiada de outra: as duas ficam com os mesmos identificadores. Em cena já publicada, isto apaga o que os jogadores fizeram nela.
    [MenuItem("Tools/Save/Trocar todos os identificadores da cena ativa")]
    static void TrocarTodos()
    {
        foreach (IdEstavel o in DaCena()) Trocar(o);
    }

    static IdEstavel[] DaCena() => SceneManager.GetActiveScene().GetRootGameObjects().SelectMany(raiz => raiz.transform.GetComponentsInChildren<IdEstavel>(true)).ToArray();

    static void Trocar(IdEstavel objeto)
    {
        var s = new SerializedObject(objeto); // por aqui a mudança também fica guardada em instância de prefab
        s.FindProperty("id").stringValue = Guid.NewGuid().ToString("N");
        s.ApplyModifiedProperties();
        Debug.Log(objeto.name + " ganhou um identificador novo.", objeto);
    }
}
```

- **Deixe o campo vazio no prefab.** Cada instância ganha o seu ao salvar a cena.
- **Duplicou um baú (Ctrl+D)?** O primeiro da hierarquia fica com o identificador, e o outro ganha um novo. Em fase já publicada, deixe a cópia abaixo do original.
- **Duplicou o arquivo da cena?** Os identificadores vieram juntos. Abra a cópia e use o menu *Tools > Save > Trocar todos os identificadores da cena ativa*.
- **Várias cenas abertas:** só a ativa é conferida.
- **Objeto criado durante o jogo** não usa `IdEstavel`. Guarde uma lista em `Dados`, com o tipo, a posição e um `Guid.NewGuid().ToString("N")` criado uma vez.

## Qual serializador

| | `JsonUtility` | Newtonsoft |
|---|---|---|
| Instalar | já vem na Unity | pacote `com.unity.nuget.newtonsoft-json` 3.2, com a Json.NET 13.0.2 |
| `Dictionary`, lista de listas | não grava, e não avisa | grava |
| Propriedade (`get; set;`) e campo privado | só com `[SerializeField]` no campo | grava as propriedades públicas |
| Lista da classe mãe com objetos da classe filha | volta tudo como classe mãe | grava os campos da filha, mas não sabe recriá-la sozinho |
| Lista direto na raiz | grava `{}` | grava |
| Referência a `GameObject` ou `ScriptableObject` | grava um número que só vale até fechar o jogo | não use |

Comece com `JsonUtility`. Troque quando os dados pedirem dicionário, e não antes. As regras dele estão em [Serialization rules](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/code-reload-serialization/script-serialization/rules) e em [ToJson](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/jsonutility/tojson), abertas em 30/12/2026.

A troca para o Newtonsoft mexe em dois pontos de `SaveDoJogo.cs`. Não foi executada na Unity; no .NET 8, com a mesma Json.NET 13.0.2, um save da versão 1 migrou:

```csharp
// com "using Newtonsoft.Json;" no começo do arquivo
var trocar = new JsonSerializerSettings { ObjectCreationHandling = ObjectCreationHandling.Replace };
migracao = new Migracao((json, alvo) => JsonConvert.PopulateObject(json, alvo, trocar), JsonConvert.SerializeObject);
string Foto() => JsonConvert.SerializeObject(Dados);
```

O `Replace` é obrigatório. Sem ele, a Json.NET acrescenta à lista que a classe já criou, e uma lista que começa com `"tutorial"` ganha mais um `"tutorial"` a cada vez que o jogo abre.

Ele encontra os campos por reflexão, e o corte de código da build pode apagar o que parece sem uso. Proteja as classes de dados em um `link.xml`, ou com `[Preserve]` na classe e em cada campo ([como preservar código](https://docs.unity.com/en-us/engine/6000.3/manual/programming-environment/script-compilation/managed-code-stripping/preserving), aberta em 30/12/2026). Teste a build, e não só o editor.

**O que não serve:**

- **`BinaryFormatter`:** abrir um save baixado da internet pode rodar código de quem o fez. A Microsoft diz que ele é inseguro e não tem conserto, e no .NET 9 ele só lança exceção ([guia de segurança](https://github.com/dotnet/docs/blob/main/docs/standard/serialization/binaryformatter-security-guide.md), aberto em 30/12/2026).
- **`PlayerPrefs`:** no Windows vai para o Registro, que o *Auto-Cloud* da Steam não leva, e na web tem limite de 1 MB ([PlayerPrefs](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/playerprefs), aberta em 30/12/2026). Não tem cópia nem versão. Use para volume e teclas, e não para progresso.

## Onde o arquivo fica

`Application.persistentDataPath`, que tem o nome da empresa e o do produto no caminho. Mudar *Company Name* ou *Product Name* depois de publicar esconde os saves de todo mundo.

**Steam.** Dá para levar o save entre computadores sem código, com o *Auto-Cloud* ([Steam Cloud](https://partner.steamgames.com/doc/features/cloud) e [persistentDataPath](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/application/persistentdatapath), abertas em 30/12/2026). No Steamworks, em *Steam Cloud*, defina a cota e crie um *Root Path* com o padrão `save.dat` e o sistema em *Cross-Platform*. Para macOS e Linux, acrescente um *Root Override* com *Replace Path* ligado:

| Sistema | Raiz | Subpasta |
|---|---|---|
| Windows (*Root Path*) | `WinAppDataLocalLow` | `Empresa/Produto` |
| macOS (*Root Override*) | `MacAppSupport` | `unity.Empresa.Produto`; se a pasta do editor já existe, `Empresa/Produto` |
| Linux (*Root Override*) | `LinuxHome` | `.config/unity3d/Empresa/Produto` |

A Steam copia antes de abrir o jogo e depois de fechar. Se duas pessoas usam o mesmo usuário do computador, grave em uma subpasta com o Steam ID de 64 bits e ponha `{64BitSteamID}` no fim da subpasta da tabela.

**Web.** Quatro coisas mudam:

- O disco é memória do navegador. Sem `autoSyncPersistentDataPath: true` no objeto `config` do seu *Web Template*, os arquivos somem ao fechar a aba. A outra saída é um plugin `.jslib` que chame `JS_FileSystem_Sync()` depois de gravar ([configuração do template](https://docs.unity3d.com/6000.3/Documentation/Manual/web-templates-build-configuration.html), aberta em 30/12/2026).
- A pasta depende do endereço da página, sem o nome do arquivo. Publicar em outro endereço começa do zero: ofereça exportar o save em texto.
- Não existe thread de fundo em C#. `Awaitable.BackgroundThreadAsync` usa `Task.Run` por dentro ([código](https://github.com/Unity-Technologies/UnityCsReference/blob/6000.3/Runtime/Export/Scripting/Awaitable.Threading.cs)), e `Task.Run` trava a página ([limites do .NET na web](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/develop/web-dotnet-api-support)), abertos em 30/12/2026. Por isso o `#if` do componente.
- `OnApplicationQuit` não roda: ao fechar a aba, perde-se o que mudou desde o último autosave. Baixe *Intervalo* para 5 s (ponto de partida) e chame `GravarAgora()` ao terminar cada fase.

**Celular.** O sistema suspende o jogo em vez de fechar, e `OnApplicationQuit` pode nunca ser chamado ([OnApplicationQuit](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/monobehaviour/onapplicationquit), aberta em 30/12/2026). Quem salva é `OnApplicationPause(true)` e `OnApplicationFocus(false)`, na thread principal, sem `await`.

## Conferir no editor

- Rode, ganhe uma moeda e pare. Em `Application.persistentDataPath` existe `save.dat`, e nenhum `save.dat.tmp`. Na segunda vez aparece `save.dat.bak`.
- Grave duas vezes, chame `Apagar()` e pare: não sobra nenhum `save.dat*`. Ao rodar de novo, o jogo começa do zero.
- Dê Play direto em uma fase, troque de cena, crie uma pasta chamada `save.dat.tmp` ao lado do save e ganhe uma moeda: o aviso "Não foi possível salvar." aparece. Apague a pasta no fim.
- Abra `save.dat` em um editor de texto, troque um número e salve. Ao rodar, o jogo volta para a cópia. Estrague os dois: aparece o aviso de danificado.
- No *Profiler*, o quadro do autosave tem só o `ToJson` na thread principal. A escrita aparece em outra thread.
- Salve a cena com dois baús duplicados: o Console diz qual ganhou identificador novo, e o campo `id` dos dois está preenchido e diferente. Se a cena continuar marcada como alterada, salve de novo.
- No aparelho: ganhe uma moeda, aperte Home, feche o jogo pela lista de recentes e abra de novo. A moeda está lá.

## Só na Unity

- **Campo que não volta.** `Dictionary`, propriedade ou classe sem `[Serializable]`: o `JsonUtility` pula sem avisar. Leia o `save.dat` uma vez e procure cada campo.
- **Item salvo pela referência ao `ScriptableObject`.** O número gravado só vale até fechar o jogo. Salve um texto que você escolheu, como `"espada_curta"`, e procure o item por ele ao abrir.
- **Enum vai para o save como número.** Um valor novo no meio da lista troca o item do jogador, sem erro. Dê número fixo a cada um (`Espada = 0, Arco = 1`) e nunca reaproveite um número, ou salve um texto.
- **`persistentDataPath` fora da thread principal** dá erro. Leia uma vez no `Awake`, como o componente faz.
- **Erro que some em `async`.** Uma exceção depois do `await` não chega a quem chamou. `Tentar` a captura e devolve, e `Terminar` avisa o jogador.
- **Dados de teste no editor:** ele e a build do Windows usam a mesma pasta. Mude o campo *Nome* para `save-dev.dat` enquanto desenvolve.
