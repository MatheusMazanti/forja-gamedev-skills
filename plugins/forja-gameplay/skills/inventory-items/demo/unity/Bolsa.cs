// trecho: bolsa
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
    // fim: bolsa

    // trecho: operacoes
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
    // fim: operacoes

    // trecho: salvar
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
// fim: salvar
