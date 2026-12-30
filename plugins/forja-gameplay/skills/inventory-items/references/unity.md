# Inventory and items na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS ou mais nova.

A lógica não usa nada da Unity: `PilhaDeItem.cs`, `Bolsa.cs` e `Saque.cs`. Os testes, com 9 mil operações sorteadas, estão em [demo/unity/BolsaTestes.cs](../demo/unity/BolsaTestes.cs) e [demo/unity/SaqueTestes.cs](../demo/unity/SaqueTestes.cs), e servem também no Edit Mode do seu projeto. `Item.cs`, `CatalogoDeItens.cs` e `Mochila.cs` ligam tudo ao editor.

As operações devolvem `null` quando deram certo, ou o motivo.

## PilhaDeItem.cs

```csharp demo/unity/PilhaDeItem.cs#pilha
using System;
using System.Collections.Generic;

/// O que a lógica precisa saber de um item. O ScriptableObject implementa isto, e o teste usa uma classe comum.
public interface IItem
{
    string Id { get; }
    int PilhaMaxima { get; }
    int Peso { get; }            // inteiro, em gramas
    int Preco { get; }
    string Encaixe { get; }      // vazio quando não é de vestir
    bool Unico { get; }          // cada exemplar tem uid e atributos próprios
    int Durabilidade { get; }
    IReadOnlyList<Valor> Atributos { get; }  // "dano%" é porcentagem
    IReadOnlyList<Faixa> Sorteio { get; }
    IReadOnlyList<Valor> Uso { get; }        // nome do efeito e número: cura 40
    string Sobra { get; }        // o que fica depois de usar: garrafa vazia
}

[Serializable] public struct Valor { public string nome; public int x; }
[Serializable] public struct Faixa { public string nome; public int min, max; }

/// O conteúdo de uma vaga. É struct: copiar o vetor de vagas já copia tudo, e a vaga vazia é o valor padrão.
[Serializable]
public struct PilhaDeItem
{
    public string id;
    public int n;                // 0 é vaga vazia
    public int uid;              // 0 é item comum; acima disso é exemplar único
    public int durabilidade;
    public Valor[] sorteio;      // troque o vetor inteiro, nunca um elemento: as cópias dividem este vetor

    public PilhaDeItem(string id, int n) { this = default; this.id = id; this.n = n; }
    public bool Vazia => n == 0;
    public PilhaDeItem Com(int quantos) { var p = this; p.n = quantos; return p; }
}

[Serializable] public sealed class BolsaSalva { public long moedas; public PilhaDeItem[] vagas; }
```

## Bolsa.cs

Uma classe só, em três blocos.

```csharp demo/unity/Bolsa.cs#bolsa
using System;
using System.Collections.Generic;
using System.Linq;

/// Mochila, baú, chão, loja e corpo. As operações devolvem null quando deram certo, ou o motivo da recusa.
public sealed class Bolsa
{
    readonly IReadOnlyDictionary<string, IItem> catalogo;
    readonly string[] encaixes;  // só no corpo
    readonly int pesoMaximo;     // 0 é sem limite
    string recusa;

    public PilhaDeItem[] Vagas { get; private set; }
    public long Moedas { get; set; }

    public Bolsa(IReadOnlyDictionary<string, IItem> catalogo, int vagas, int pesoMaximo = 0) { this.catalogo = catalogo; this.pesoMaximo = pesoMaximo; Vagas = new PilhaDeItem[vagas]; }
    public Bolsa(IReadOnlyDictionary<string, IItem> catalogo, params string[] encaixes) : this(catalogo, encaixes.Length) => this.encaixes = encaixes;
    Bolsa(Bolsa b) { catalogo = b.catalogo; encaixes = b.encaixes; pesoMaximo = b.pesoMaximo; Moedas = b.Moedas; Vagas = (PilhaDeItem[])b.Vagas.Clone(); }

    public int Peso => Vagas.Sum(p => p.Vazia ? 0 : p.n * catalogo[p.id].Peso);
    public int Quantos(string id) => Vagas.Sum(p => !p.Vazia && p.id == id ? p.n : 0);
    public bool Existe(int v) => v >= 0 && v < Vagas.Length;
    public PilhaDeItem Ver(int v) => Existe(v) ? Vagas[v] : default; // a vaga pode vir da rede
    /// Guarda o primeiro motivo. A transação olha isto no fim, então ninguém precisa conferir a resposta de cada passo.
    public void Negar(string motivo) => recusa ??= motivo;

    public PilhaDeItem TirarDa(int v, int n)
    {
        PilhaDeItem p = Ver(v);
        if (n < 1 || n > p.n) { Negar("quantidade"); return default; } // -5 "tirado" vira 5 itens de graça
        Vagas[v] = n == p.n ? default : p.Com(p.n - n);
        return p.Com(n);
    }

    /// Tira por id, da última vaga para a primeira. Exemplar único só sai se a pessoa escolheu: o uid dele vem em uids.
    public PilhaDeItem Tirar(string id, int n, params int[] uids)
    {
        int falta = n;
        string motivo = "falta";
        for (int v = Vagas.Length - 1; v >= 0 && falta > 0; v--)
        {
            PilhaDeItem p = Vagas[v];
            if (p.Vazia || p.id != id) continue;
            if (p.uid != 0 && !uids.Contains(p.uid)) motivo = "escolha"; // tem, e a tela precisa perguntar qual
            else falta -= TirarDa(v, Math.Min(falta, p.n)).n;
        }
        if (n > 0 && falta == 0) return new PilhaDeItem(id, n);
        Negar(motivo);
        return default;
    }

    /// Quanto da pilha cabe na vaga v: 0 quando o encaixe é outro ou o item é diferente.
    public int Espaco(int v, PilhaDeItem p)
    {
        if (!Existe(v) || p.Vazia || !catalogo.TryGetValue(p.id, out IItem item) || (encaixes != null && item.Encaixe != encaixes[v])) return 0;
        PilhaDeItem aqui = Vagas[v];
        if (!aqui.Vazia && (aqui.id != p.id || aqui.uid != 0 || p.uid != 0)) return 0;
        return item.PilhaMaxima - aqui.n;
    }

    /// Põe a pilha inteira, ou recusa. Sem vaga marcada, completa as pilhas que já existem antes de abrir outra.
    public void Por(PilhaDeItem p, int? vaga = null)
    {
        if (p.Vazia) return; // veio de um tirar recusado
        if (!catalogo.ContainsKey(p.id)) { Negar("item"); return; } // receita, sobra ou prêmio com o id errado: recusa tudo, em vez de levar os ingredientes e não dar nada
        int falta = p.n;
        foreach (bool vazia in new[] { false, true })
            for (int v = vaga ?? 0; v < (vaga + 1 ?? Vagas.Length); v++)
            {
                int n = Math.Min(falta, Espaco(v, p));
                if (n < 1 || Vagas[v].Vazia != vazia) continue;
                Vagas[v] = p.Com(Vagas[v].n + n);
                falta -= n;
            }
        if (falta != 0) Negar("cheia");
    }

    /// Muda uma ou duas bolsas de uma vez. fazer mexe em rascunhos; uma recusa ou uma exceção no meio joga os dois fora.
    public static string Transacao(Bolsa a, Bolsa b, Action<Bolsa, Bolsa> fazer)
    {
        var ra = new Bolsa(a);
        var rb = ReferenceEquals(a, b) ? ra : new Bolsa(b); // um rascunho só, senão trocar consigo mesmo duplica
        fazer(ra, rb);
        string motivo = ra.Problema(a) ?? rb.Problema(b);
        if (motivo != null) return motivo;
        (a.Vagas, a.Moedas) = (ra.Vagas, ra.Moedas);
        (b.Vagas, b.Moedas) = (rb.Vagas, rb.Moedas);
        return null;
    }

    string Problema(Bolsa antes) =>
        recusa ?? (Moedas < 0 ? "moedas" : pesoMaximo > 0 && Peso > pesoMaximo && Peso > antes.Peso ? "pesada" : null); // quem já está acima do limite ainda pode tirar coisas
```

```csharp demo/unity/Bolsa.cs#operacoes
/// Arrastar e soltar: vaga vazia recebe, pilha igual completa, item diferente troca. n menor que a pilha divide; 0 leva tudo.
public static string Mover(Bolsa de, int v, Bolsa para, int w, int n = 0) => Transacao(de, para, (a, b) =>
{
    PilhaDeItem p = a.TirarDa(v, n == 0 ? a.Ver(v).n : n), outro = b.Ver(w);
    if (p.Vazia || !b.Existe(w)) { b.Negar("quantidade"); return; }
    if (!outro.Vazia && outro.id == p.id && outro.uid == 0 && p.uid == 0) // completa a pilha, e o que não cabe fica onde estava
    {
        int cabe = Math.Min(p.n, b.Espaco(w, p));
        if (cabe < 1) { b.Negar("cheia"); return; }
        b.Por(p.Com(cabe), w);
        a.Por(p.Com(p.n - cabe), v);
        return;
    }
    if (!outro.Vazia && !a.Vagas[v].Vazia) { a.Negar("ocupada"); return; } // só a pilha inteira troca de lugar
    b.Vagas[w] = default;
    a.Por(outro, v);
    b.Por(p, w);
});

/// Leva o que couber e deixa o resto: baú, chão, corpo do inimigo. Devolve quantos foram.
public static int Pegar(Bolsa de, int v, Bolsa para)
{
    PilhaDeItem p = de.Ver(v);
    if (p.Vazia) return 0;
    long cabe = Enumerable.Range(0, para.Vagas.Length).Sum(w => (long)para.Espaco(w, p));
    int cada = para.catalogo[p.id].Peso;
    if (cada > 0 && para.pesoMaximo > 0) cabe = Math.Min(cabe, (para.pesoMaximo - para.Peso) / cada);
    int n = (int)Math.Min(cabe, p.n);
    return n > 0 && Transacao(de, para, (a, b) => b.Por(a.TirarDa(v, n))) == null ? n : 0;
}

public string Arrumar() => Transacao(this, this, (b, _) =>
{
    var tudo = b.Vagas.Where(p => !p.Vazia).OrderBy(p => p.id, StringComparer.Ordinal).ThenByDescending(p => p.n).ToArray();
    b.Vagas = new PilhaDeItem[b.Vagas.Length];
    foreach (PilhaDeItem p in tudo) b.Por(p);
});

/// O corpo é uma Bolsa com encaixes. Procura um vazio; se não há, troca com o primeiro.
public static string Equipar(Bolsa mochila, int v, Bolsa corpo)
{
    PilhaDeItem p = mochila.Ver(v);
    string encaixe = p.Vazia ? null : mochila.catalogo[p.id].Encaixe;
    var servem = Enumerable.Range(0, corpo.Vagas.Length).Where(w => !string.IsNullOrEmpty(encaixe) && corpo.encaixes[w] == encaixe).ToList();
    return servem.Count == 0 ? "encaixe" : Mover(mochila, v, corpo, servem.OrderBy(w => corpo.Vagas[w].Vazia ? 0 : 1).First());
}

/// Sempre do zero: (base + somas) × (1 + porcentos). Somar ao vestir e subtrair ao tirar acumula erro.
public int Atributo(string nome, int valorBase)
{
    int soma = valorBase, porcento = 0;
    foreach (PilhaDeItem p in Vagas)
        if (!p.Vazia && (p.uid == 0 || p.durabilidade > 0)) // quebrado não vale nada; item comum não tem durabilidade, e vale
            foreach (Valor a in catalogo[p.id].Atributos.Concat(p.sorteio ?? Array.Empty<Valor>()))
                if (a.nome == nome) soma += a.x;
                else if (a.nome == nome + "%") porcento += a.x;
    return (int)Math.Round(soma * (100 + porcento) / 100.0, MidpointRounding.AwayFromZero);
}

/// serve e fazer recebem o nome do efeito e o número. O item não tem código: só diz "cura 40".
public string Usar(int v, Func<string, int, bool> serve, Action<string, int> fazer)
{
    PilhaDeItem p = Ver(v);
    if (p.Vazia || !catalogo[p.id].Uso.Any(u => serve(u.nome, u.x))) return "sem-efeito"; // vida cheia não gasta poção
    IItem item = catalogo[p.id];
    string motivo = Transacao(this, this, (b, _) =>
    {
        b.TirarDa(v, 1);
        if (!string.IsNullOrEmpty(item.Sobra)) b.Por(new PilhaDeItem(item.Sobra, 1)); // a garrafa vazia
    });
    if (motivo == null) foreach (Valor u in item.Uso) fazer(u.nome, u.x);
    return motivo;
}

/// novo cria o resultado: veja Fabrica.Criar. uids: os exemplares únicos que a pessoa escolheu gastar.
public string Fabricar(IReadOnlyList<PilhaDeItem> gasta, IReadOnlyList<PilhaDeItem> da, int vezes, Func<string, int, IEnumerable<PilhaDeItem>> novo, params int[] uids) => Transacao(this, this, (b, _) =>
{
    if (vezes < 1 || vezes > 999) { b.Negar("quantidade"); return; } // sem teto, 5 × 858993460 dá a volta no int e cobra 4 madeiras
    foreach (PilhaDeItem g in gasta) b.Tirar(g.id, g.n * vezes, uids);      // tira antes de pôr: a vaga que abre conta
    foreach (PilhaDeItem d in da) foreach (PilhaDeItem p in novo(d.id, d.n * vezes)) b.Por(p);
});

/// O Pagar da dialogue-quests: tira o que a missão leva e põe o prêmio de uma vez, ou não mexe em nada.
public string Premiar(IReadOnlyDictionary<string, int> leva, IReadOnlyDictionary<string, int> da, long moedas, Func<string, int, IEnumerable<PilhaDeItem>> novo, params int[] uids) => Transacao(this, this, (b, _) =>
{
    foreach (var par in leva) b.Tirar(par.Key, par.Value, uids);
    foreach (var par in da) foreach (PilhaDeItem p in novo(par.Key, par.Value)) b.Por(p);
    b.Moedas += moedas;
});

public static string Comprar(Bolsa cliente, Bolsa loja, int v, int n = 1) => Negociar(cliente, loja, loja, cliente, v, n, i => i.Preco);
public static string Vender(Bolsa cliente, Bolsa loja, int v, int n = 1) => Negociar(cliente, loja, cliente, loja, v, n, i => -(i.Preco / 2)); // metade, arredondada para baixo por unidade
static string Negociar(Bolsa cliente, Bolsa loja, Bolsa de, Bolsa para, int v, int n, Func<IItem, int> preco) => Transacao(de, para, (a, b) =>
{
    PilhaDeItem p = a.TirarDa(v, n);
    if (p.Vazia) return;
    long total = (long)preco(a.catalogo[p.id]) * n;
    if (total == 0) a.Negar("sem-preco"); // item de missão tem preço 0
    (ReferenceEquals(de, cliente) ? a : b).Moedas -= total;
    (ReferenceEquals(de, loja) ? a : b).Moedas += total;
    b.Por(p);
});
```

```csharp demo/unity/Bolsa.cs#salvar
    public BolsaSalva Salvar() => new BolsaSalva { moedas = Moedas, vagas = (PilhaDeItem[])Vagas.Clone() };

    /// Enche a bolsa vazia. apelidos: id antigo → id novo. uids: o mesmo Dictionary para todas as bolsas do save.
    /// O que não entra volta na lista, e nunca some: item que saiu do jogo, pilha que ficou menor, mochila que encolheu.
    public List<PilhaDeItem> Carregar(BolsaSalva salvo, Fabrica fabrica, IReadOnlyDictionary<string, string> apelidos = null, Dictionary<int, string> uids = null, Action<string> avisar = null)
    {
        var fora = new List<PilhaDeItem>();
        var resto = new List<PilhaDeItem>();
        uids ??= new Dictionary<int, string>();
        Moedas = salvo.moedas;
        for (int v = 0; v < salvo.vagas.Length; v++)
        {
            PilhaDeItem p = salvo.vagas[v];
            if (p.Vazia) continue;
            if (apelidos != null && apelidos.TryGetValue(p.id, out string novo)) p.id = novo;
            if (p.uid != 0)
            {
                bool repetido = uids.TryGetValue(p.uid, out string dono);
                if (dono == p.id) { avisar?.Invoke($"o save tinha duas vezes o mesmo exemplar ({p.id}, uid {p.uid}): ficou um só"); continue; } // cópia de quem achou uma falha
                fabrica.Viu(p.uid);
                if (repetido) p.uid = fabrica.NovoUid(); // dois itens diferentes com o mesmo número: os dois ficam
                uids[p.uid] = repetido ? "" : p.id;
            }
            if (!catalogo.TryGetValue(p.id, out IItem item)) { fora.Add(p); continue; } // guarde no save: se o item voltar ao jogo, volta para o jogador
            int n = Math.Min(p.n, item.PilhaMaxima);
            if (!Caber(p.Com(n), v)) resto.Add(p);
            else if (n < p.n) resto.Add(p.Com(p.n - n));
        }
        foreach (PilhaDeItem p in resto) // só depois de cada um ter ocupado a própria vaga
        {
            int falta = p.n, cada = catalogo[p.id].PilhaMaxima;
            while (falta > 0 && Caber(p.Com(Math.Min(falta, cada)), null)) falta -= Math.Min(falta, cada);
            if (falta != 0) fora.Add(p.Com(falta));
        }
        return fora;
    }

    /// A cada carga, tente de novo o que estava fora: o espaço abriu, o item voltou ao jogo ou ganhou apelido. Devolve o que continua fora.
    public List<PilhaDeItem> Devolver(List<PilhaDeItem> fora, Fabrica fabrica, IReadOnlyDictionary<string, string> apelidos = null, Action<string> avisar = null) =>
        Carregar(new BolsaSalva { moedas = Moedas, vagas = fora.ToArray() }, fabrica, apelidos, null, avisar);

    /// Sem conferir o peso: baixar o limite em uma atualização não tira nada de ninguém.
    bool Caber(PilhaDeItem p, int? v)
    {
        var r = new Bolsa(this);
        r.Por(p, v);
        if (r.recusa == null) Vagas = r.Vagas;
        return r.recusa == null;
    }
}
```

## Saque.cs: loot com garantia e item novo

A mesma semente dá o mesmo baú na versão web e aqui: o teste confere os seis primeiros. Para encher um baú, use a mesma sorte nos dois passos: `var sorte = Sorte.De(semente, "bau:12")`, sorteie com ela e passe cada linha por `fabrica.Criar(p.id, p.n, sorte)`. Faça isso uma vez, em uma bolsa com vagas de sobra, e guarde a bolsa do baú no save.

```csharp demo/unity/Saque.cs#saque
using System;
using System.Collections.Generic;
using System.Linq;

/// Sorteio que cabe no save: o estado é um número só. Mesma conta da versão web, então a mesma semente dá o mesmo baú.
public sealed class Sorte
{
    public uint Estado { get; private set; }
    public Sorte(uint semente) => Estado = semente;

    /// Uma sorte por baú: recarregar o save não muda o que tem dentro. Não use GetHashCode(): o valor muda entre plataformas e versões do .NET.
    public static Sorte De(long semente, string chave)
    {
        uint h = 2166136261;
        foreach (char c in $"{semente}|{chave}") h = unchecked((h ^ c) * 16777619);
        return new Sorte(h);
    }

    public double Proximo() // mulberry32, de 0 a menos de 1
    {
        unchecked
        {
            uint t = Estado += 0x6D2B79F5;
            t = (t ^ (t >> 15)) * (1 | t);
            t = (t + (t ^ (t >> 7)) * (61 | t)) ^ t;
            return (t ^ (t >> 14)) / 4294967296.0;
        }
    }
    public int Entre(int min, int max) => min + (int)(Proximo() * (max - min + 1));
}

[Serializable] public struct Linha { public string id; public int peso, min, max; } // id vazio é "nada"

[Serializable]
public sealed class TabelaDeSaque
{
    public string id;
    public int vezes = 1;
    public Linha[] itens;
    public string garantia;      // id que sai de qualquer jeito na tentativa número garantiaEm
    public int garantiaEm;       // 0 é sem garantia

    /// secas: quantas vezes seguidas a garantia não saiu, por tabela. Fica no save do jogador.
    public List<PilhaDeItem> Sortear(Sorte sorte, IDictionary<string, int> secas)
    {
        int total = itens.Sum(i => i.peso);
        var saida = new List<PilhaDeItem>();
        for (int k = 0; k < vezes; k++)
        {
            double r = sorte.Proximo() * total;
            Linha x = itens.First(i => (r -= i.peso) < 0);
            if (garantiaEm > 0)
            {
                secas.TryGetValue(id, out int seca);
                if (++seca >= garantiaEm) x = itens.First(i => i.id == garantia);
                secas[id] = x.id == garantia ? 0 : seca; // saiu, por sorte ou por garantia: recomeça a conta
            }
            if (!string.IsNullOrEmpty(x.id)) saida.Add(new PilhaDeItem(x.id, Math.Max(1, sorte.Entre(x.min, x.max)))); // linha nova no Inspector vem com min e max 0
        }
        return saida;
    }
}

/// Item novo no mundo. Só aqui nasce uid: UltimoUid fica no save e nunca volta. Uma por jogo.
public sealed class Fabrica
{
    readonly IReadOnlyDictionary<string, IItem> catalogo;
    readonly Sorte sorte;
    public int UltimoUid { get; private set; }
    public Fabrica(IReadOnlyDictionary<string, IItem> catalogo, Sorte sorte, int ultimoUid) { this.catalogo = catalogo; this.sorte = sorte; UltimoUid = ultimoUid; }

    /// Para a carga: o contador sobe até o maior uid que aparecer. Sem isto, um save sem o contador repetiria um número.
    public void Viu(int uid) => UltimoUid = Math.Max(UltimoUid, uid);
    public int NovoUid() => ++UltimoUid;

    public IEnumerable<PilhaDeItem> Criar(string id, int n) => Criar(id, n, sorte);
    /// No baú, passe a sorte dele: senão recarregar troca os atributos da espada.
    public IEnumerable<PilhaDeItem> Criar(string id, int n, Sorte sorte)
    {
        if (!catalogo.TryGetValue(id, out IItem item) || !item.Unico) return new[] { new PilhaDeItem(id, n) }; // id que não existe segue adiante, e o Por() recusa a transação
        return Enumerable.Range(0, n).Select(_ => new PilhaDeItem(id, 1)
        {
            uid = NovoUid(), durabilidade = item.Durabilidade,
            sorteio = item.Sorteio.Select(f => new Valor { nome = f.nome, x = sorte.Entre(f.min, f.max) }).ToArray(),
        }).ToArray(); // ToArray: sem ele, percorrer de novo criaria outros exemplares
    }
}
```

## Item.cs e CatalogoDeItens.cs

*Create → Jogo → Item* cria cada item. Arraste todos para um *Catálogo de itens* só.

```csharp demo/unity/Item.cs#item
using System.Collections.Generic;
using UnityEngine;

/// A definição: um asset só para todas as espadas do jogo. Só leitura durante a partida.
[CreateAssetMenu(menuName = "Jogo/Item", fileName = "Item")]
public sealed class Item : ScriptableObject, IItem
{
    [Tooltip("Vai para o save. Não mude depois de publicar o jogo.")]
    [SerializeField] string id;
    [SerializeField] string chaveDoNome;
    [SerializeField] Sprite icone;
    [SerializeField, Range(1, 999)] int pilhaMaxima = 1;
    [SerializeField, Min(0)] int peso, preco;
    [SerializeField] string encaixe;
    [SerializeField] bool unico;
    [SerializeField, Min(1)] int durabilidade = 1;
    [SerializeField] List<Valor> atributos = new List<Valor>(), uso = new List<Valor>();
    [SerializeField] List<Faixa> sorteio = new List<Faixa>();
    [SerializeField] Item sobra;

    public string Id => id;
    public string ChaveDoNome => chaveDoNome;
    public Sprite Icone => icone;
    public int PilhaMaxima => pilhaMaxima;
    public int Peso => peso;
    public int Preco => preco;
    public string Encaixe => encaixe;
    public bool Unico => unico;
    public int Durabilidade => durabilidade;
    public IReadOnlyList<Valor> Atributos => atributos;
    public IReadOnlyList<Faixa> Sorteio => sorteio;
    public IReadOnlyList<Valor> Uso => uso;
    public string Sobra => sobra ? sobra.id : null;

    void OnValidate() { if (unico || !string.IsNullOrEmpty(encaixe)) pilhaMaxima = 1; }
}
```

```csharp demo/unity/CatalogoDeItens.cs#catalogo
using System.Collections.Generic;
using UnityEngine;

/// Um asset com todos os itens. Quem está nesta lista entra no build; asset solto em uma pasta, não.
[CreateAssetMenu(menuName = "Jogo/Catálogo de itens", fileName = "Catalogo")]
public sealed class CatalogoDeItens : ScriptableObject
{
    [SerializeField] List<Item> itens = new List<Item>();
    Dictionary<string, IItem> porId;

    public IReadOnlyDictionary<string, IItem> PorId => porId ??= Montar();
    void OnValidate() { porId = null; Montar(); } // acusa o id repetido no editor, na hora em que alguém o cria

    Dictionary<string, IItem> Montar()
    {
        var mapa = new Dictionary<string, IItem>();
        foreach (Item item in itens)
            if (!item || string.IsNullOrEmpty(item.Id) || !mapa.TryAdd(item.Id, item)) Debug.LogError($"Catálogo: item vazio, sem id ou com id repetido ({(item ? item.name : "vazio")})", this);
        return mapa;
    }
}
```

## Mochila.cs

No personagem do jogador, com o catálogo ligado no Inspector. O contador de exemplares e a sorte já vão no JSON dela; baús e tentativas secas do loot, ponha no mesmo save. Baú, loja e missão criam item com `mochila.Fabrica.Criar`.

O que a tela chama direto na `Bolsa` passa por `Avisar`, que dispara `Mudou` quando deu certo: `mochila.Avisar(mochila.Itens.Fabricar(...))`. `Bolsa.Pegar` devolve quantos foram: se for mais que 0, chame `mochila.Avisar(null)`.

```csharp demo/unity/Mochila.cs#mochila
using System;
using System.Collections.Generic;
using UnityEngine;

/// A mochila do jogador, uma por jogo. A tela lê Itens e Corpo, e desenha de novo quando Mudou dispara.
public sealed class Mochila : MonoBehaviour
{
    [SerializeField] CatalogoDeItens catalogo;
    [SerializeField] int vagas = 20;
    [SerializeField] int pesoMaximo; // 0 é sem limite
    [SerializeField] string[] encaixes = { "arma", "corpo", "anel", "anel" };

    public Bolsa Itens { get; private set; }
    public Bolsa Corpo { get; private set; }
    public Fabrica Fabrica { get; private set; } // o baú, a loja e a missão criam item por esta: um contador de exemplares só
    public event Action Mudou;
    Sorte sorte;
    List<PilhaDeItem> fora = new List<PilhaDeItem>(); // não coube, ou o item saiu do jogo: fica no save

    void Awake() => Montar(0, (uint)Environment.TickCount);
    void Montar(int ultimoUid, uint semente)
    {
        Itens = new Bolsa(catalogo.PorId, vagas, pesoMaximo);
        Corpo = new Bolsa(catalogo.PorId, encaixes);
        Fabrica = new Fabrica(catalogo.PorId, sorte = new Sorte(semente), ultimoUid);
    }

    /// Devolve null, ou o motivo para a tela explicar por que o ícone voltou.
    public string Mover(Bolsa de, int v, Bolsa para, int w, int n = 0) => Avisar(Bolsa.Mover(de, v, para, w, n));
    public string Equipar(int v) => Avisar(Bolsa.Equipar(Itens, v, Corpo));
    /// Toda operação chamada direto na Bolsa passa por aqui, senão a poção usada continua na tela: mochila.Avisar(mochila.Itens.Usar(v, serve, fazer)).
    public string Avisar(string motivo) { if (motivo == null) Mudou?.Invoke(); return motivo; }

    [Serializable] sealed class Dados { public BolsaSalva itens, corpo; public List<PilhaDeItem> fora = new List<PilhaDeItem>(); public int ultimoUid; public uint sorte; }
    public string ParaJson() => JsonUtility.ToJson(new Dados { itens = Itens.Salvar(), corpo = Corpo.Salvar(), fora = fora, ultimoUid = Fabrica.UltimoUid, sorte = sorte.Estado });

    public void DeJson(string json, IReadOnlyDictionary<string, string> apelidos = null)
    {
        var d = JsonUtility.FromJson<Dados>(json);
        var uids = new Dictionary<int, string>();
        Montar(d.ultimoUid, d.sorte);
        fora = Itens.Carregar(d.itens, Fabrica, apelidos, uids, Debug.LogWarning);
        fora.AddRange(Corpo.Carregar(d.corpo, Fabrica, apelidos, uids, Debug.LogWarning));
        fora.AddRange(d.fora);
        fora = Itens.Devolver(fora, Fabrica, apelidos, Debug.LogWarning);
        Mudou?.Invoke();
    }
}
```

## Em rede

Com Netcode for GameObjects, a `Bolsa` vive só no servidor. O pedido é um `[Rpc(SendTo.Server)]` com vaga de origem, vaga de destino, quantidade e o `uid` ou `id` que a tela mostrava; quem pediu vem de `rpcParams.Receive.SenderClientId`. O servidor confere o alcance e se o item ainda é aquele, chama `Bolsa.Mover` e manda as vagas novas para todos que estão vendo aquelas bolsas. A loja nunca entra nesse pedido, porque `Mover` não cobra: a compra é outro RPC, que chama `Bolsa.Comprar`. O RPC do NGO é [confiável por padrão](https://docs.unity3d.com/Packages/com.unity.netcode.gameobjects@2.14/manual/advanced-topics/message-system/reliability.html) (aberta em 30/12/2026), então o número do pedido só faz falta em transporte próprio. O resto está em `unity-netcode`.

## Conferir no editor

- Dois itens com o mesmo id no catálogo: o Console mostra o erro na hora.
- Entre em Play, gaste a durabilidade de uma espada e saia. O asset da espada não mudou: nada em `git status`.
- `ParaJson()` e `DeJson()` seguidos: a mochila fica igual, e vaga vazia continua vazia. Fabrique uma espada depois e grave de novo: no JSON, o `uid` dela é maior que todos os outros.
- Use uma poção com a tela aberta: o número muda na hora. Se não mudar, a chamada não passou por `Avisar`.
- No *Profiler*, mexer na mochila aloca um pouco de memória por clique. Por quadro, nada.

## Só na Unity

- **Escrever no `ScriptableObject` durante o Play altera o asset** no editor, e não no jogo compilado. O teste passa na sua máquina e o save não existe na do jogador.
- **Salvar a referência do item, e não o id.** O `JsonUtility` grava o `InstanceID`, que só vale na mesma sessão ([ToJson](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/jsonutility/tojson), aberta em 30/12/2026).
- **`JsonUtility` não grava `Dictionary`** ([regras](https://docs.unity3d.com/6000.3/Documentation/Manual/json-serialization.html), aberta em 30/12/2026). As vagas são um vetor por isso. A conta de tentativas secas da garantia é um dicionário: grave como lista de pares.
- **`string.GetHashCode()` como semente** dá outro número em outra plataforma ou versão do .NET, e o baú muda. Use `Sorte.De`.
- **Item fora do catálogo não entra no build** se nada mais o referencia, e o save acusa um id desconhecido.
