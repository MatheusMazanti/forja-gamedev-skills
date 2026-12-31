using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

public class BolsaTestes
{
    sealed class Falso : IItem
    {
        public string Id { get; set; } public int PilhaMaxima { get; set; } = 1; public int Peso { get; set; } public int Preco { get; set; } public string Encaixe { get; set; } = "";
        public bool Unico { get; set; } public int Durabilidade { get; set; } = 1; public string Sobra { get; set; } = "";
        public IReadOnlyList<Valor> Atributos { get; set; } = new Valor[0]; public IReadOnlyList<Faixa> Sorteio { get; set; } = new Faixa[0]; public IReadOnlyList<Valor> Uso { get; set; } = new Valor[0];
        public Falso Com(int pilha) { var f = (Falso)MemberwiseClone(); f.PilhaMaxima = pilha; return f; }
    }
    static Valor V(string nome, int x) => new Valor { nome = nome, x = x };
    static Dictionary<string, IItem> Itens() => new IItem[]
    {
        new Falso { Id = "madeira", PilhaMaxima = 99, Peso = 2, Preco = 2 }, new Falso { Id = "corda", PilhaMaxima = 20, Peso = 1, Preco = 5 }, new Falso { Id = "garrafa", PilhaMaxima = 20, Peso = 1, Preco = 2 },
        new Falso { Id = "pocao", PilhaMaxima = 10, Peso = 2, Preco = 30, Uso = new[] { V("cura", 40) }, Sobra = "garrafa" }, new Falso { Id = "carta" },
        new Falso { Id = "espada", Peso = 12, Preco = 120, Encaixe = "arma", Unico = true, Durabilidade = 100, Atributos = new[] { V("dano", 10) }, Sorteio = new[] { new Faixa { nome = "dano", min = 0, max = 5 } } },
        new Falso { Id = "anel", Peso = 1, Preco = 200, Encaixe = "anel", Unico = true, Atributos = new[] { V("dano%", 10) } }, new Falso { Id = "arco", Peso = 8, Preco = 25, Encaixe = "arma", Unico = true, Durabilidade = 60, Atributos = new[] { V("dano", 7) } },
    }.ToDictionary(i => i.Id);
    static readonly PilhaDeItem[] Gasta = { P("madeira", 5), P("corda", 2) }, Da = { P("arco") };
    static PilhaDeItem P(string id, int n = 1, int uid = 0, int dur = 1, params Valor[] sorteio) => new PilhaDeItem(id, n) { uid = uid, durabilidade = uid == 0 ? 0 : dur, sorteio = sorteio }; // item comum sai da Fabrica sem durabilidade
    static Bolsa Nova(int vagas = 4, int peso = 0, params PilhaDeItem[] pilhas) => Encher(new Bolsa(Itens(), vagas, peso), pilhas);
    static Bolsa Encher(Bolsa b, params PilhaDeItem[] pilhas) { pilhas.CopyTo(b.Vagas, 0); return b; }
    static string Ns(Bolsa b) => string.Join(" ", b.Vagas.Select(p => p.n));
    static string Foto(params Bolsa[] bs) => string.Join("|", bs.Select(b => b.Moedas + ":" + string.Join(",", b.Vagas.Select(p => $"{(p.Vazia ? "" : p.id)}/{p.n}/{p.uid}"))));

    [Test] public void ArrastarESoltar()
    {
        Bolsa a = Nova(4, 0, P("madeira", 60), P("madeira", 70), P("corda", 5));
        Assert.That(Bolsa.Mover(a, 0, a, 3, 20), Is.Null, "dividir a pilha");
        Assert.That(Ns(a), Is.EqualTo("40 70 5 20"), "dividir a pilha não deu 40 e 20");
        Bolsa.Mover(a, 0, a, 1);
        Assert.That(Ns(a), Is.EqualTo("11 99 5 20"), "completar a pilha deveria deixar o resto onde estava");
        Bolsa.Mover(a, 2, a, 3);
        Assert.That(a.Vagas[2].id + a.Vagas[3].id, Is.EqualTo("madeiracorda"), "itens diferentes não trocaram de lugar");
        Assert.That(Bolsa.Mover(a, 0, a, 1), Is.EqualTo("cheia"), "pilha cheia recebeu mais");
        Assert.That(Bolsa.Mover(a, 1, a, 3, 10), Is.EqualTo("ocupada"), "meia pilha trocou de lugar com outro item");
        foreach (var (v, w, n) in new[] { (0, 1, -5), (0, 1, 500), (0, 9, 1), (0, -1, 1), (9, 1, 1), (-1, 1, 1) })
        {
            string antes = Foto(a);
            Assert.That(Bolsa.Mover(a, v, a, w, n), Is.Not.Null, $"aceitou o pedido torto {v}, {w}, {n}");
            Assert.That(Foto(a), Is.EqualTo(antes), $"o pedido torto {v}, {w}, {n} mudou a mochila");
        }
        a = Nova(2, 0, P("madeira", 30));
        Assert.That(Bolsa.Transacao(a, a, (x, _) => x.TirarDa(0, -5)), Is.EqualTo("quantidade"), "jogar fora -5 criou madeira");
        a = Nova(4, 0, P("madeira", 50), P("corda", 3), P("madeira", 60));
        a.Arrumar();
        Assert.That(Foto(a), Is.EqualTo("0:corda/3/0,madeira/99/0,madeira/11/0,/0/0"), "arrumar não juntou as pilhas");
    }

    [Test] public void NoMesmoLugar()
    {
        Bolsa a = Nova(2, 0, P("madeira", 30));
        Bolsa.Mover(a, 0, a, 0); Bolsa.Mover(a, 0, a, 0, 10);
        Assert.That(a.Quantos("madeira"), Is.EqualTo(30), "soltar no mesmo lugar mudou a quantidade");
    }

    [Test] public void TudoOuNada()
    {
        Bolsa a = Nova(2, 0, P("madeira", 9)), b = Nova(1, 0, P("corda", 20));
        string motivo = Bolsa.Transacao(a, b, (x, y) => y.Por(x.Tirar("madeira", 5)));
        Assert.That(a.Quantos("madeira"), Is.EqualTo(9), "a mochila cheia do outro lado fez o item sumir");
        Assert.That(motivo, Is.EqualTo("cheia"));
        Assert.Throws<InvalidOperationException>(() => Bolsa.Transacao(a, a, (x, _) => { x.Tirar("madeira", 5); throw new InvalidOperationException(); }));
        Assert.That(a.Quantos("madeira"), Is.EqualTo(9), "uma exceção no meio deixou a bolsa pela metade");
        a = Nova(4, 20, P("madeira", 15)); b = Nova(4, 0, P("corda", 5));
        Assert.That(Bolsa.Mover(a, 0, b, 1, 1), Is.Null, "acima do peso, não deixou nem tirar");
        Assert.That(Bolsa.Mover(b, 0, a, 1, 1), Is.EqualTo("pesada"), "a mochila passou do peso");
        a = Nova(4, 10); b = Nova(1, 0, P("madeira", 30));
        Assert.That(new[] { Bolsa.Pegar(b, 0, a), Bolsa.Pegar(b, 0, a), b.Vagas[0].n }, Is.EqualTo(new[] { 5, 0, 25 }), "pegar do chão não levou só o que cabia no peso");
    }

    [Test] public void CorpoEAtributos()
    {
        var corpo = new Bolsa(Itens(), "arma", "anel", "anel");
        Bolsa a = Nova(6, 0, P("espada", 1, 1, 100, V("dano", 4)), P("anel", 1, 2), P("anel", 1, 3), P("arco", 1, 4), P("madeira", 9), P("anel", 1, 5));
        for (int v = 0; v < 3; v++) Bolsa.Equipar(a, v, corpo);
        Assert.That(string.Join(" ", corpo.Vagas.Select(p => p.uid)), Is.EqualTo("1 2 3"), "os dois anéis não foram para encaixes diferentes");
        Assert.That(corpo.Atributo("dano", 1), Is.EqualTo(18), "(1 + 10 + 4) x 1,2");
        Assert.That(corpo.Atributo("vida", 50), Is.EqualTo(50), "atributo que ninguém muda");
        Bolsa.Equipar(a, 3, corpo);
        Assert.That(a.Vagas[3].uid, Is.EqualTo(1), "vestir o arco não devolveu a espada");
        Assert.That(corpo.Atributo("dano", 1), Is.EqualTo(10), "sobrou atributo da espada que saiu");
        Assert.That(Bolsa.Equipar(a, 4, corpo), Is.EqualTo("encaixe"), "vestiu madeira");
        Assert.That(Bolsa.Mover(a, 5, corpo, 0), Is.Not.Null, "vestiu item no encaixe errado");
        corpo.Vagas[0].durabilidade = 0;
        Assert.That(corpo.Atributo("dano", 1), Is.EqualTo(1), "arma quebrada continuou somando dano");
        a = Nova(2, 0, P("espada", 1, 1), P("espada", 1, 2));
        Bolsa.Mover(a, 0, a, 1);
        Assert.That(string.Join(" ", a.Vagas.Select(p => p.uid)), Is.EqualTo("2 1"), "duas espadas não trocaram de lugar, ou viraram uma pilha");
        Assert.That(Bolsa.Transacao(a, a, (x, _) => x.Tirar("espada", 1)), Is.EqualTo("escolha"), "tirar por id levou o exemplar único");
        var comuns = Itens();
        ((Falso)comuns["anel"]).Unico = false;
        a = new Bolsa(comuns, 1); corpo = new Bolsa(comuns, "anel");
        a.Por(new Fabrica(comuns, new Sorte(1), 0).Criar("anel", 1).First());
        Bolsa.Equipar(a, 0, corpo);
        Assert.That(corpo.Atributo("dano", 10), Is.EqualTo(11), "item de vestir comum, sem exemplar, não deu atributo nenhum");
    }

    [Test] public void UsarFabricarENegociar()
    {
        int vida = 80;
        Func<string, int, bool> serve = (_, x) => vida < 100;
        Action<string, int> cura = (_, x) => vida = Math.Min(100, vida + x);
        Bolsa a = Nova(2, 0, P("pocao", 2), P("carta"));
        Assert.That(a.Usar(0, serve, cura), Is.EqualTo("cheia"));
        Assert.That(new[] { vida, a.Vagas[0].n }, Is.EqualTo(new[] { 80, 2 }), "sem vaga para a garrafa, a poção sumiu ou curou de graça");
        a.Vagas[1] = default;
        Assert.That(a.Usar(0, serve, cura), Is.Null);
        Assert.That($"{vida} {Foto(a)}", Is.EqualTo("100 0:pocao/1/0,garrafa/1/0"), "usar a poção não curou, não gastou uma ou não devolveu a garrafa");
        Assert.That(a.Usar(0, serve, cura) + a.Quantos("pocao"), Is.EqualTo("sem-efeito1"), "gastou a poção com a vida cheia");

        var fabrica = new Fabrica(Itens(), new Sorte(1), 99);
        a = Nova(2, 0, P("madeira", 10), P("corda", 3));
        Assert.That(a.Fabricar(Gasta, Da, 2, fabrica.Criar) + Ns(a), Is.EqualTo("falta10 3"), "craft sem ingrediente gastou a madeira");
        Assert.That(a.Fabricar(Gasta, Da, 1, fabrica.Criar), Is.EqualTo("cheia"), "craft sem vaga");
        Assert.That(a.Fabricar(new[] { P("madeira", 5) }, new[] { P("corda") }, 858993460, fabrica.Criar), Is.EqualTo("quantidade"), "a conta deu a volta no int e o craft saiu quase de graça");
        a.Vagas[1].n = 2;
        Assert.That(a.Fabricar(Gasta, Da, 1, fabrica.Criar), Is.Null, "a vaga aberta pelo ingrediente não serviu para o resultado");
        Assert.That(a.Vagas[1].id == "arco" && a.Vagas[1].uid > 99 && a.Vagas[1].durabilidade == 60, Is.True, "o arco novo veio sem uid ou sem durabilidade");

        // Exemplar único como ingrediente, ou pedido por uma missão: só sai o que a pessoa escolheu.
        PilhaDeItem[] melhora = { P("espada"), P("madeira", 3) }; var espada = new Dictionary<string, int> { ["espada"] = 1 }; var nada = new Dictionary<string, int>();
        a = Nova(3, 0, P("espada", 1, 1), P("espada", 1, 2), P("madeira", 9));
        Assert.That(a.Fabricar(melhora, new[] { P("anel") }, 1, fabrica.Criar) + a.Quantos("espada"), Is.EqualTo("escolha2"), "o craft gastou uma espada que ninguém escolheu");
        Assert.That(a.Fabricar(melhora, new[] { P("anel") }, 1, fabrica.Criar, 1) + a.Quantos("espada") + a.Vagas[1].uid, Is.EqualTo("12"), "o craft não gastou a espada escolhida");
        Assert.That(a.Premiar(espada, nada, 0, fabrica.Criar), Is.EqualTo("escolha"));
        Assert.That(a.Premiar(espada, nada, 0, fabrica.Criar, 2) + a.Quantos("espada"), Is.EqualTo("0"), "a missão não levou a espada escolhida");

        a = Nova(1, 0, P("madeira", 9));
        Assert.That(a.Fabricar(new[] { P("madeira", 5) }, new[] { P("arcoo") }, 1, fabrica.Criar) + a.Quantos("madeira"), Is.EqualTo("item9"), "receita com o id errado levou a madeira e não deu nada");

        a = Nova(1, 0, P("corda", 5));
        Dictionary<string, int> leva = new Dictionary<string, int> { ["corda"] = 3 }, da = new Dictionary<string, int> { ["espada"] = 1 };
        a.Premiar(leva, da, 50, fabrica.Criar);
        Assert.That(Foto(a), Is.EqualTo("0:corda/5/0"), "a mochila cheia pagou meia missão");
        a.Vagas[0].n = 3;
        Assert.That(a.Premiar(leva, da, 50, fabrica.Criar) == null && a.Vagas[0].id == "espada" && a.Moedas == 50, Is.True, "o prêmio não entrou na vaga que a missão abriu");
        a = Nova(2); Bolsa loja = Nova(3, 0, P("pocao", 5), P("corda", 5));
        a.Moedas = 70; loja.Moedas = 10;
        Assert.That(Bolsa.Comprar(a, loja, 0, 2), Is.Null);
        Assert.That(new[] { a.Moedas, loja.Moedas }, Is.EqualTo(new long[] { 10, 70 }), "a compra não trocou as moedas");
        Assert.That(Bolsa.Comprar(a, loja, 0), Is.EqualTo("moedas"), "comprou sem ter moedas");
        Bolsa.Vender(a, loja, 0, 2);
        Assert.That(new[] { a.Moedas, loja.Moedas }, Is.EqualTo(new long[] { 40, 40 }), "a venda não pagou metade");
        a.Vagas[0] = P("carta");
        Assert.That(Bolsa.Vender(a, loja, 0), Is.EqualTo("sem-preco"), "vendeu item de missão");
    }

    [Test] public void SaveDeUmJogoQueMudou()
    {
        Bolsa a = Nova(6, 0, P("madeira", 90), P("pocao", 7), P("corda", 20), P("espada", 1, 1, 33), P("espada", 1, 1, 33), P("carta"));
        a.Moedas = 12;
        var novos = Itens();
        novos["cordel"] = novos["corda"]; novos.Remove("corda"); novos.Remove("pocao");
        novos["madeira"] = ((Falso)novos["madeira"]).Com(40);
        var b = new Bolsa(novos, 5);
        var fabrica = new Fabrica(novos, new Sorte(1), 0); var ditos = new List<string>();
        List<PilhaDeItem> fora = b.Carregar(a.Salvar(), fabrica, new Dictionary<string, string> { ["corda"] = "cordel" }, null, ditos.Add);
        Assert.That(ditos.Count == 1 && ditos[0].Contains("espada, uid 1"), Is.True, "a cópia descartada saiu calada");
        Assert.That(b.Quantos("madeira") + fora.Where(p => p.id == "madeira").Sum(p => p.n), Is.EqualTo(90), "mudar o tamanho da pilha perdeu madeira");
        Assert.That(b.Vagas.Where(p => p.id == "madeira").Max(p => p.n), Is.LessThanOrEqualTo(40), "pilha acima do limite novo");
        Assert.That(fora.Any(p => p.id == "pocao" && p.n == 7), Is.True, "item que não existe mais sumiu do save");
        Assert.That(new[] { b.Quantos("cordel"), b.Quantos("espada"), b.Vagas[3].durabilidade, (int)b.Moedas }, Is.EqualTo(new[] { 20, 1, 33, 12 }), "item renomeado, durabilidade ou moedas se perderam, ou o exemplar copiado entrou duas vezes");
        Assert.That(b.Quantos("carta") + fora.Count(p => p.id == "carta"), Is.EqualTo(1), "a mochila menor engoliu a carta");
        var c = new Bolsa(Itens(), 3);
        c.Moedas = 9;
        fora.Add(P("cura", 2));
        List<PilhaDeItem> ficou = c.Devolver(fora, fabrica, new Dictionary<string, string> { ["cura"] = "pocao" });
        Assert.That(c.Quantos("pocao") + ":" + c.Moedas, Is.EqualTo("9:9"), "o item voltou ao jogo, ou ganhou apelido, e não voltou para o jogador");
        Assert.That(ficou.Any(p => p.id == "pocao" || p.id == "cura"), Is.False, "o item devolvido continuou na lista, e dobraria na próxima carga");
    }

    [Test] public void ExemplarRepetidoNoSave()
    {
        var fabrica = new Fabrica(Itens(), new Sorte(1), 0); var uids = new Dictionary<int, string>();
        BolsaSalva copia = Nova(1, 0, P("anel", 1, 8)).Salvar(); Bolsa a = Nova(1), b = Nova(1);
        a.Carregar(copia, fabrica, null, uids); b.Carregar(copia, fabrica, null, uids);
        Assert.That(a.Quantos("anel") * 10 + b.Quantos("anel"), Is.EqualTo(10), "o anel copiado da mochila para o baú entrou duas vezes");
        // O contador não foi para o save: dois itens diferentes com o mesmo número. Os dois ficam, e cada um com o seu.
        fabrica = new Fabrica(Itens(), new Sorte(1), 0); a = Nova(4);
        a.Carregar(Nova(4, 0, P("espada", 1, 1), P("arco", 1, 1), P("anel", 1, 2), P("arco", 1, 2)).Salvar(), fabrica);
        Assert.That($"{a.Quantos("espada")}{a.Quantos("arco")}{a.Quantos("anel")}", Is.EqualTo("121"), "dois itens diferentes com o mesmo uid: um sumiu na carga");
        Assert.That(a.Vagas.Select(p => p.uid).Distinct().Count(), Is.EqualTo(4), "dois itens diferentes continuaram com o mesmo uid");
        Assert.That(fabrica.UltimoUid, Is.EqualTo(a.Vagas.Max(p => p.uid)), "o contador de exemplares não subiu para o que já existe no save");
    }

    [Test] public void NoveMilOperacoesSorteadas()
    {
        for (uint semente = 1; semente <= 3; semente++)
        {
            var s = new Sorte(semente);
            var itens = Itens(); string[] nomes = itens.Keys.ToArray();
            var fabrica = new Fabrica(itens, s, 0);
            Bolsa m = Nova(10, 260), bau = Nova(6), corpo = new Bolsa(itens, "arma", "anel", "anel"), loja = Nova(8);
            Bolsa[] t = { m, bau, corpo, loja };
            m.Moedas = loja.Moedas = 300;
            var feitas = new int[8];
            int Vaga(Bolsa b)
            {
                var cheias = Enumerable.Range(0, b.Vagas.Length).Where(v => !b.Vagas[v].Vazia).ToList();
                return cheias.Count > 0 && s.Proximo() < 0.85 ? cheias[s.Entre(0, cheias.Count - 1)] : s.Entre(-1, b.Vagas.Length);
            }
            Dictionary<string, int> Censo() => nomes.ToDictionary(id => id, id => t.Sum(b => b.Quantos(id)));
            for (int k = 0; k < 3000; k++)
            {
                var antes = Censo(); string foto = Foto(t), r = "nada"; var muda = new Dictionary<string, int>();
                int qual = s.Entre(0, 7); Bolsa x = t[s.Entre(0, 2)], y = t[s.Entre(0, 2)]; int v = Vaga(x);
                switch (qual)
                {
                    case 0: r = Bolsa.Mover(x, v, y, s.Entre(-1, y.Vagas.Length), new[] { 0, 0, 1, 3, -4, 5000 }[s.Entre(0, 5)]); break;
                    case 1: r = Bolsa.Equipar(m, Vaga(m), corpo); break;
                    case 2: r = Bolsa.Pegar(bau, Vaga(bau), m) > 0 ? null : "nada"; break;
                    case 3:
                        string id = s.Proximo() < 0.3 ? nomes[s.Entre(0, 1)] : nomes[s.Entre(0, nomes.Length - 1)]; int n = itens[id].Unico ? 1 : s.Entre(1, Math.Min(12, itens[id].PilhaMaxima));
                        muda[id] = n; Bolsa onde = new[] { m, bau, loja }[s.Entre(0, 2)];
                        r = Bolsa.Transacao(onde, onde, (b, _) => { foreach (PilhaDeItem p in fabrica.Criar(id, n)) b.Por(p); }); break;
                    case 4: r = m.Fabricar(Gasta, Da, 1, fabrica.Criar); muda["madeira"] = -5; muda["corda"] = -2; muda["arco"] = 1; break;
                    case 5: r = s.Proximo() < 0.5 ? Bolsa.Comprar(m, loja, Vaga(loja)) : Bolsa.Vender(m, loja, Vaga(m)); break;
                    case 6:
                        v = Vaga(m); if (m.Ver(v).id == "pocao" && !m.Ver(v).Vazia) { muda["pocao"] = -1; muda["garrafa"] = 1; }
                        r = m.Usar(v, (_, q) => s.Proximo() < 0.7, (_, q) => { }); break;
                    case 7:
                        x = s.Proximo() < 0.5 ? bau : loja; v = Vaga(x); PilhaDeItem fora = x.Ver(v); if (!fora.Vazia) muda[fora.id] = -fora.n;
                        r = Bolsa.Transacao(x, x, (b, _) => b.TirarDa(v, b.Ver(v).n)); break;
                }
                string qualFoi = $"semente {semente}, operação {k} ({qual}): ";
                if (r == null) feitas[qual]++; else { muda.Clear(); Assert.That(Foto(t), Is.EqualTo(foto), qualFoi + $"recusou por '{r}' e mesmo assim mudou alguma coisa"); }
                var depois = Censo();
                foreach (string id in nomes) Assert.That(depois[id] - antes[id], Is.EqualTo(muda.TryGetValue(id, out int d) ? d : 0), qualFoi + id + ": item criado ou perdido");
                Assert.That(t.Sum(b => b.Moedas), Is.EqualTo(600), qualFoi + "moedas criadas ou perdidas");
                var uids = t.SelectMany(b => b.Vagas).Where(p => p.uid != 0).Select(p => p.uid).ToList();
                Assert.That(uids.Distinct().Count(), Is.EqualTo(uids.Count), qualFoi + "exemplar duplicado");
                Assert.That(t.SelectMany(b => b.Vagas).All(p => p.Vazia || (p.n > 0 && p.n <= itens[p.id].PilhaMaxima)) && t.All(b => b.Moedas >= 0) && m.Peso <= 260, Is.True, qualFoi + "vaga, moeda ou peso inválido");
            }
            Assert.That(feitas.Min(), Is.GreaterThanOrEqualTo(5), "alguma operação quase não aconteceu: " + string.Join(" ", feitas));
        }
    }
}
