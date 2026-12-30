using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

public sealed class MesaTestes
{
    static int[] Casas(string s) => s.Where(char.IsDigit).Select(c => c - '0').ToArray();
    static EfeitoDeTurno Bate(int chance, int min, int max, params EfeitoSimples[] mais) => new EfeitoDeTurno { tipo = TipoDeEfeito.Golpe, chance = chance, min = min, max = max, mais = mais };
    static EfeitoDeTurno Faz(TipoDeEfeito tipo, int n, Campo campo = 0, bool emMim = false) => new EfeitoDeTurno { tipo = tipo, n = n, campo = campo, emMim = emMim };
    static LugarInicial No(string id, string tipo, string lado, int em = -1) => new LugarInicial { id = id, tipo = tipo, lado = lado, em = em };
    static readonly EstadoDeBoneco[] estados = { new EstadoDeBoneco { campo = Campo.Veneno, dano = 1 }, new EstadoDeBoneco { campo = Campo.Fraco, forca = 75 } };

    const string mato = "11111111 11211111 10011211 11011111 11111011 11211001 11111211 11111111"; // no 2, custa mais entrar e é mais difícil de acertar

    // Os mesmos jogos da versão web: node turnos.mjs --exemplo tatico
    static DadosDeTurnos Tatico() => new DadosDeTurnos
    {
        iniciativa = Iniciativa.Lados, lados = new[] { "azul", "rubro" }, estados = estados, temMapa = true,
        mapa = new MapaDaGrade { largura = 8, custo = Casas(mato), cobertura = Casas(mato).Select(c => c == 2 ? 20 : 0).ToArray() },
        tipos = new[]
        {
            new TipoDeBoneco { id = "cavaleiro", vida = 12, vel = 8, energia = 1, passos = 3, acoes = new[] { "espada", "defender" }, reacoes = new[] { new ReacaoDeTurno { id = "aparar", quando = Momento.Antes, pergunta = true, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 3, Campo.Bloqueio) } }, new ReacaoDeTurno { id = "revidar", quando = Momento.Depois, alcance = 1, faz = new[] { Bate(80, 1, 3) } } } },
            new TipoDeBoneco { id = "arqueiro", vida = 8, vel = 10, energia = 1, passos = 3, acoes = new[] { "arco" }, reacoes = new[] { new ReacaoDeTurno { id = "vigiar", quando = Momento.Passo, alcance = 3, visao = true, faz = new[] { Bate(60, 1, 2) } } } },
            new TipoDeBoneco { id = "bruxa", vida = 7, vel = 12, energia = 2, passos = 3, acoes = new[] { "praga", "fogo", "curar" }, reacoes = new[] { new ReacaoDeTurno { id = "contramagia", quando = Momento.Antes, pergunta = true, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Anular, 0) } } } },
        },
        acoes = new[]
        {
            new AcaoDeTurno { id = "espada", custo = 1, alcance = 1, encerra = true, faz = new[] { Bate(90, 3, 5) } },
            new AcaoDeTurno { id = "defender", custo = 1, alvo = Alvo.Eu, tempo = 60, faz = new[] { Faz(TipoDeEfeito.Soma, 2, Campo.Bloqueio) } },
            new AcaoDeTurno { id = "arco", custo = 1, alcance = 4, visao = true, faz = new[] { Bate(70, 2, 4) } },
            new AcaoDeTurno { id = "praga", custo = 1, alcance = 3, visao = true, faz = new[] { Bate(100, 1, 1, new EfeitoSimples { tipo = TipoDeEfeito.Soma, campo = Campo.Veneno, n = 2 }, new EfeitoSimples { tipo = TipoDeEfeito.Soma, campo = Campo.Fraco, n = 1 }) } },
            new AcaoDeTurno { id = "fogo", custo = 2, alcance = 2, alvo = Alvo.Todos, faz = new[] { Faz(TipoDeEfeito.Dano, 3) } },
            new AcaoDeTurno { id = "curar", custo = 1, alcance = 2, alvo = Alvo.Aliado, faz = new[] { Faz(TipoDeEfeito.Cura, 4) } },
        },
        unidades = new[] { No("a1", "cavaleiro", "azul", 3), No("a2", "arqueiro", "azul", 1), No("a3", "bruxa", "azul", 5), No("b1", "cavaleiro", "rubro", 60), No("b2", "arqueiro", "rubro", 62), No("b3", "bruxa", "rubro", 58) },
    };
    static DadosDeTurnos Hex()
    {
        DadosDeTurnos d = Tatico(); d.iniciativa = Iniciativa.Linha;
        d.mapa = new MapaDaGrade { forma = FormaDaGrade.Hex, largura = 7, custo = Casas("1111111 1121111 1101211 1111111 1121011 1111211 1111111") };
        d.unidades = new[] { No("a1", "cavaleiro", "azul", 2), No("a2", "arqueiro", "azul", 4), No("b1", "cavaleiro", "rubro", 46), No("b2", "arqueiro", "rubro", 44) };
        return d;
    }
    static DadosDeTurnos Cartas() => new DadosDeTurnos
    {
        iniciativa = Iniciativa.Velocidade, lados = new[] { "heroi", "monstro" }, estados = estados,
        tipos = new[]
        {
            new TipoDeBoneco { id = "ladina", vida = 40, vel = 10, energia = 3, mao = 5, baralho = new[] { "golpe", "golpe", "golpe", "golpe", "escudo", "escudo", "escudo", "frasco", "estudo", "giro", "rajada", "investida", "afiar" } },
            new TipoDeBoneco { id = "lobo", vida = 14, vel = 5, energia = 1, acoes = new[] { "mordida", "uivo" } }, new TipoDeBoneco { id = "ogro", vida = 24, vel = 4, energia = 1, acoes = new[] { "pancada", "uivo" } },
        },
        acoes = new[]
        {
            new AcaoDeTurno { id = "golpe", custo = 1, faz = new[] { Bate(100, 6, 6) } }, new AcaoDeTurno { id = "escudo", custo = 1, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 5, Campo.Bloqueio) } },
            new AcaoDeTurno { id = "frasco", custo = 1, faz = new[] { Faz(TipoDeEfeito.Soma, 5, Campo.Veneno), Faz(TipoDeEfeito.Soma, 2, Campo.Fraco) } },
            new AcaoDeTurno { id = "estudo", custo = 0, alvo = Alvo.Eu, exila = true, faz = new[] { Faz(TipoDeEfeito.Comprar, 2), Faz(TipoDeEfeito.Soma, 1, Campo.Energia) } }, new AcaoDeTurno { id = "giro", custo = 1, alvo = Alvo.Todos, faz = new[] { Faz(TipoDeEfeito.Dano, 4) } },
            new AcaoDeTurno { id = "rajada", custo = 1, faz = new[] { Bate(100, 4, 4), Faz(TipoDeEfeito.Comprar, 1, emMim: true) } }, new AcaoDeTurno { id = "investida", custo = 1, faz = new[] { Bate(100, 4, 4), Faz(TipoDeEfeito.Soma, 3, Campo.Bloqueio, true) } }, new AcaoDeTurno { id = "afiar", custo = 0, alvo = Alvo.Carta, exila = true, faz = new[] { Faz(TipoDeEfeito.Baratear, 1) } },
            new AcaoDeTurno { id = "mordida", custo = 1, faz = new[] { Bate(100, 5, 7) } }, new AcaoDeTurno { id = "pancada", custo = 1, faz = new[] { Bate(80, 9, 12) } }, new AcaoDeTurno { id = "uivo", custo = 1, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 6, Campo.Bloqueio) } },
        },
        unidades = new[] { No("h1", "ladina", "heroi"), No("m1", "lobo", "monstro"), No("m2", "ogro", "monstro") },
    };
    static DadosDeTurnos Cheia() { DadosDeTurnos d = Cartas(); d.tipos[0].mao = 10; AcaoDeTurno estudo = Acao(d, "estudo"); estudo.exila = false; estudo.faz[0].n = 4; return d; } // com a mão no limite
    static PassoDoPlano Passo(params string[] opcoes) => new PassoDoPlano { opcoes = opcoes };
    static DadosDeTurnos ComIntencao()
    {
        DadosDeTurnos d = Cartas(); d.iniciativa = Iniciativa.Lados;
        d.acoes = d.acoes.Concat(new[] { new AcaoDeTurno { id = "benzer", custo = 1, alvo = Alvo.Aliado, faz = new[] { Faz(TipoDeEfeito.Cura, 6) } }, new AcaoDeTurno { id = "varrer", custo = 1, alvo = Alvo.Todos, faz = new[] { Bate(100, 4, 4) } } }).ToArray();
        d.tipos[1].plano = new[] { Passo("mordida"), Passo("mordida", "uivo") };
        d.tipos[2].plano = new[] { Passo("uivo"), Passo("pancada", "varrer"), Passo("pancada") }; d.tipos[2].acoes = new[] { "pancada", "uivo", "varrer" };
        d.tipos = d.tipos.Append(new TipoDeBoneco { id = "paje", vida = 18, vel = 6, energia = 1, acoes = new[] { "benzer", "mordida" }, plano = new[] { Passo("benzer", "mordida") } }).ToArray();
        d.unidades = new[] { No("h1", "ladina", "heroi"), No("h2", "ladina", "heroi"), No("m1", "lobo", "monstro"), No("m2", "ogro", "monstro"), No("m3", "paje", "monstro") };
        return d;
    }
    static AcaoDeTurno Acao(DadosDeTurnos d, string id) => d.acoes.First(a => a.id == id);
    static readonly Dictionary<string, Func<DadosDeTurnos>> jogos = new Dictionary<string, Func<DadosDeTurnos>> { { "tatico", Tatico }, { "hex", Hex }, { "cartas", Cartas }, { "cheia", Cheia }, { "intencao", ComIntencao } };

    long s;
    long Acaso() => s = s * 16807 % 2147483647; // o sorteio do teste, separado da sorte do jogo e igual nas três engines
    ComandoDeTurno Qualquer(Mesa m)
    {
        long r = Acaso(); List<ComandoDeTurno> lista = m.Comandos();
        if ((r & 1) == 1) lista = lista.Where(c => c.tipo != TipoDeComando.Mover).ToList();
        return lista[(int)((r >> 1) % lista.Count)];
    }
    static string Foto(Mesa m) => $"{GravacaoDeTurnos.Resumo(m.E)} {string.Join(" ", m.E.agora.pilha.Select(x => $"{x.tipo}{x.de}{x.em}{x.casa}{x.carta}"))} {m.E.agora.espera.contra}";

    [TestCase("tatico", "1 472845831")] [TestCase("hex", "1 934543255")] [TestCase("cartas", "10 3644527312")] [TestCase("cheia", "11 3843402773")] [TestCase("intencao", "8 2828911943")]
    public void MesmaPartidaDaVersaoWeb(string nome, string ouro)
    {
        s = 7; DadosDeTurnos d = jogos[nome](); Mesa m = Mesa.Nova(d, 7); uint partidas = 1, conta = 0;
        for (int i = 0; i < 300; i++) { m.Fazer(m.Anunciado() ?? Qualquer(m)); conta = unchecked((conta ^ GravacaoDeTurnos.Resumo(m.E)) * 16777619); if (m.E.agora.fim != "") m = Mesa.Nova(d, 7 + 1000 * partidas++); }
        Assert.AreEqual(ouro, $"{partidas} {conta}", "300 comandos sorteados deram uma partida diferente da versão web");
    }

    [TestCase("tatico")] [TestCase("hex")] [TestCase("cartas")] [TestCase("cheia")] [TestCase("intencao")]
    public void DesfazerRefazerETela(string nome)
    {
        DadosDeTurnos d = jogos[nome]();
        foreach (uint semente in new uint[] { 1, 2, 3 })
        {
            s = semente; Mesa m = Mesa.Nova(d, semente); var fotos = new List<string> { Foto(m) }; var feitos = new List<ComandoDeTurno>();
            var tela = new FilaDaTela(m.Inicio, _ => 0f); Assert.AreEqual(0, tela.Visto.Values.Sum(b => b[Zona.Mao].Length), "a primeira mão apareceu antes de ser comprada"); tela.Receber(m.Fatos);
            for (int i = 0; i < 400 && m.E.agora.fim == ""; i++)
            {
                string antes = Foto(m); ComandoDeTurno c = Qualquer(m);
                Assert.AreNotEqual("", m.Fazer(ComandoDeTurno.Agir("ninguem", "voar", "a1")), "aceitou comando de quem não existe");
                Assert.AreNotEqual("", m.Fazer(ComandoDeTurno.Jogar(m.E.bonecos[0].id, 99, "b1")), "jogou carta que não tem");
                if (!m.E.agora.espera.Aberta) foreach (Boneco b in m.E.bonecos) { ComandoDeTurno torto = ComandoDeTurno.Responder(m.E.bonecos[0].id, ""); torto.alvo = b.id; torto.carta = 0; Assert.AreNotEqual("", m.Validar(torto), "aceitou resposta sem pergunta"); }
                m.Prever(c); Assert.AreEqual(antes, Foto(m), "a prévia, ou um comando recusado, mudou a partida");
                Assert.AreEqual("", m.Fazer(c), "Comandos() ofereceu o que Validar() recusa");
                tela.Receber(m.Fatos); tela.Quadro(1f);
                foreach (Boneco b in m.E.bonecos) { CollectionAssert.AreEqual(b.numeros, tela.Visto[b.id].numeros, "a tela, só com os fatos, ficou diferente do estado"); Assert.AreEqual(b.intencao, tela.Visto[b.id].intencao, "a tela, só com os fatos, não soube da intenção"); foreach (Zona z in Enum.GetValues(typeof(Zona))) CollectionAssert.AreEqual(b[z], tela.Visto[b.id][z], "a tela, só com os fatos, ficou com outras cartas"); }
                CollectionAssert.AreEqual(m.E.copias, tela.Cartas, "a tela, só com os fatos, não soube da carta que mudou");
                Assert.IsTrue(m.E.agora.fim != "" || m.Vivo(m.E.agora.espera.Aberta ? m.E.agora.espera.quem : m.E.agora.vez[0]) != null, "a vez ficou com quem morreu");
                fotos.Add(Foto(m)); feitos.Add(c);
            }
            for (int i = feitos.Count - 1; i >= 0; i--) { m.Desfazer(); Assert.AreEqual(fotos[i], Foto(m), "desfazer não devolveu o estado de antes"); }
            Assert.IsFalse(m.Desfazer());
            for (int i = 0; i < feitos.Count; i++) { m.Fazer(feitos[i]); Assert.AreEqual(fotos[i + 1], Foto(m), "refazer deu outro resultado"); }
        }
    }

    static Mesa Duelo(string a, string b, int casaA = 27, int casaB = 28, Action<DadosDeTurnos> ajuste = null)
    {
        DadosDeTurnos d = Tatico(); d.mapa.custo = Enumerable.Repeat(1, 64).ToArray(); d.mapa.cobertura = new int[0]; d.acoes[0].encerra = false;
        d.unidades = new[] { No("a", a, "azul", casaA), No("b", b, "rubro", casaB) };
        ajuste?.Invoke(d);
        return Mesa.Nova(d, 3);
    }
    static int VidaDe(Mesa m, string id) => m.E.bonecos.First(x => x.id == id)[Campo.Vida];

    [Test] public void ReacaoPergunta()
    {
        void Certeiro(DadosDeTurnos d) { d.acoes[0].faz = new[] { Bate(100, 4, 4) }; d.tipos[0].reacoes[1].faz = new[] { Bate(100, 2, 2) }; }
        Mesa m = Duelo("cavaleiro", "cavaleiro", 27, 28, Certeiro); m.Fazer(ComandoDeTurno.Agir("a", "espada", "b"));
        Assert.AreEqual("espera", m.Fazer(ComandoDeTurno.Passar("a")), "a pergunta não parou a partida"); Assert.IsFalse(m.PodeDesfazer);
        m.Fazer(ComandoDeTurno.Responder("b", "aparar")); Assert.AreEqual((11, 12), (VidaDe(m, "b"), VidaDe(m, "a")), "aparar deveria deixar passar 1 de 4, e gastar a reação");
        m = Duelo("cavaleiro", "cavaleiro", 27, 28, Certeiro); m.Fazer(ComandoDeTurno.Agir("a", "espada", "b")); m.Fazer(ComandoDeTurno.Responder("b", "")); m.Fazer(ComandoDeTurno.Responder("a", ""));
        Assert.AreEqual((8, 10), (VidaDe(m, "b"), VidaDe(m, "a")), "recusar a pergunta deveria dar 4 de dano e levar 2 de volta");
        m = Duelo("cavaleiro", "bruxa"); m.Fazer(ComandoDeTurno.Agir("a", "espada", "b")); m.Fazer(ComandoDeTurno.Responder("b", "contramagia"));
        Assert.AreEqual(7, VidaDe(m, "b"), "a contramagia não anulou o golpe que interrompeu"); Assert.AreEqual(0, m.E.agora.pilha.Length);
    }

    [Test] public void QuemMorreNaPropriaVezPassaAVez()
    {
        Mesa m = Duelo("cavaleiro", "cavaleiro", 27, 28, d => { d.iniciativa = Iniciativa.Velocidade; d.unidades = d.unidades.Append(No("c", "bruxa", "azul", 0)).ToArray(); d.tipos[0].reacoes = new[] { new ReacaoDeTurno { id = "revidar", quando = Momento.Depois, alcance = 1, faz = new[] { Bate(100, 50, 50) } } }; });
        m.Fazer(ComandoDeTurno.Passar("c")); m.Fazer(ComandoDeTurno.Agir("a", "espada", "b"));
        Assert.IsNull(m.Vivo("a")); CollectionAssert.AreEqual(new[] { "b" }, m.E.agora.vez, "morreu no contra-ataque, e a vez não passou");
        m = Duelo("cavaleiro", "arqueiro", 24, 28, d => { d.tipos[0].reacoes = new ReacaoDeTurno[0]; d.tipos[1].reacoes[0].faz = new[] { Bate(100, 50, 50) }; });
        m.Fazer(ComandoDeTurno.Mover("a", 27)); Assert.AreEqual(1, m.Fatos.Count(f => f.tipo == TipoDeFato.Andou), "continuou andando depois de cair"); Assert.AreEqual("rubro", m.E.agora.fim);
    }

    [TestCase(27, 28, 0, 30, 12)] [TestCase(27, 28, 30, 29, 10)] [TestCase(30, 31, 0, 31, 10)]
    public void Empurrar(int casaA, int casaB, int parede, int ate, int vida)
    {
        Mesa m = Duelo("cavaleiro", "cavaleiro", casaA, casaB, d => { d.acoes[0].faz = new[] { Faz(TipoDeEfeito.Empurrar, 2) }; if (parede > 0) d.mapa.custo[parede] = 0; });
        var golpe = ComandoDeTurno.Agir("a", "espada", "b"); Assert.AreEqual(vida < 12, m.Prever(golpe).ContainsKey("b"), "empurrar parou na casa errada, e a prévia também");
        m.Fazer(golpe); Assert.AreEqual((ate, vida), (m.Vivo("b")[Campo.Em], VidaDe(m, "b")), "empurrar parou na casa errada, ou não machucou na parede");
        m.Desfazer(); Assert.AreEqual((casaB, 12), (m.Vivo("b")[Campo.Em], VidaDe(m, "b")));
    }

    [Test] public void PreviaBateComOsSorteios()
    {
        var tiro = ComandoDeTurno.Agir("a", "arco", "b"); int acertos = 0; Mesa.Previsto p = null;
        for (uint k = 0; k < 4000; k++)
        {
            Mesa m = Duelo("arqueiro", "cavaleiro", 27, 30, d => { d.tipos[0].vida = 3; d.tipos[0].reacoes = new ReacaoDeTurno[0]; }); m.E.agora.sorte = k * 7919;
            p ??= m.Prever(tiro)["b"]; m.Fazer(tiro); if (VidaDe(m, "b") < 3) acertos++;
        }
        Assert.AreEqual(0.7, p.chance, 1e-9, "a prévia do tiro de 70%"); Assert.AreEqual(1.4 / 3, p.cai, 1e-9); Assert.AreEqual((2, 3), (p.min, p.max)); Assert.AreEqual(p.chance, acertos / 4000.0, 0.025, "a prévia promete uma chance, e os sorteios dão outra");
    }

    [Test] public void PreviaComPerguntaModificadoresEResultadosDemais()
    {
        Mesa m = Duelo("cavaleiro", "cavaleiro"); var golpe = ComandoDeTurno.Agir("a", "espada", "b"); var p = m.Prever(golpe);
        Assert.IsTrue(p.ContainsKey("b") && p.ContainsKey("a"), "a prévia contra quem pode aparar veio vazia"); Assert.AreEqual(0.9, p["b"].chance, 1e-9, "a prévia contra quem pode aparar"); Assert.AreEqual((3, 5, 3), (p["b"].min, p["b"].max, p["a"].max), "a prévia contra quem pode aparar"); CollectionAssert.AreEqual(new[] { "aparar" }, p["b"].pergunta, "a prévia não disse que o outro pode responder"); Assert.IsFalse(p["b"].aproximado);
        m.Fazer(golpe); Assert.IsTrue(m.E.agora.espera.Aberta, "a prévia deixou a pergunta desligada");
        var tiro = ComandoDeTurno.Agir("a", "arco", "b");
        m = Duelo("arqueiro", "cavaleiro", 27, 30, d => { d.tipos[0].reacoes = new ReacaoDeTurno[0]; d.mapa.cobertura = Enumerable.Range(0, 64).Select(c => c == 30 ? 20 : 0).ToArray(); d.estados = new[] { new EstadoDeBoneco { campo = Campo.Fraco, sofre = 150 } }; });
        m.Vivo("b").numeros[(int)Campo.Fraco] = 1; p = m.Prever(tiro); Assert.AreEqual(0.5, p["b"].chance, 1e-9, "70% contra 20 de cobertura"); Assert.AreEqual((3, 6), (p["b"].min, p["b"].max), "2 a 4 de dano em quem sofre 150%");
        m = Duelo("arqueiro", "cavaleiro", 27, 30, d => { d.tipos[0].reacoes = new ReacaoDeTurno[0]; d.tipos[0].vida = 40; Acao(d, "arco").faz = Enumerable.Range(0, 5).Select(_ => Bate(80, 1, 3)).ToArray(); });
        p = m.Prever(tiro); Assert.Greater(p["b"].chance, 0.99, "cinco golpes de 80% acertam ao menos um em 99,97%"); Assert.IsTrue(p["b"].aproximado && p["b"].max > 10, "a prévia sorteada não avisou");
    }

    [TestCase(TipoDeEfeito.Empurrar, 1, -1, "25 24")] [TestCase(TipoDeEfeito.Soma, -99, -1, "25")] [TestCase(TipoDeEfeito.Parar, 0, -1, "25")] [TestCase(TipoDeEfeito.Parar, 0, 25, "25 26")]
    public void InterrompidoNoCaminho(TipoDeEfeito tipo, int n, int aliado, string quer)
    {
        Mesa m = Duelo("cavaleiro", "arqueiro", 24, 28, d => { d.tipos[0].reacoes = new ReacaoDeTurno[0]; d.tipos[1].reacoes[0].faz = new[] { Faz(tipo, n, Campo.Passos) }; if (aliado > 0) d.unidades = d.unidades.Append(No("c", "bruxa", "azul", aliado)).ToArray(); });
        m.Fazer(ComandoDeTurno.Mover("a", 27)); Assert.AreEqual(quer, string.Join(" ", m.Fatos.Where(f => f.casa >= 0).Select(f => f.casa)), "quem foi interrompido no meio do caminho não ficou onde estava"); Assert.GreaterOrEqual(m.Vivo("a")[Campo.Passos], 0);
        var g = new Grade(new MapaDaGrade { forma = FormaDaGrade.Hex, largura = 8, custo = Enumerable.Repeat(1, 64).ToArray() }); var (q, r) = g.Eixo(27); var (a, b) = g.Rumo(28, 27); Assert.AreEqual(26, g.Casa(q + a, r + b), "empurrado de longe, saiu para o lado errado");
    }

    [Test] public void EfeitosDosDados()
    {
        var golpe = ComandoDeTurno.Agir("a", "espada", "b"); (int, int) VidaEBloqueio(Mesa x, string id) { Boneco u = x.E.bonecos.First(k => k.id == id); return (u[Campo.Vida], u[Campo.Bloqueio]); }
        Mesa m = Duelo("cavaleiro", "arqueiro", 27, 28, d => d.acoes[0].faz = new[] { Bate(100, 5, 5, new EfeitoSimples { tipo = TipoDeEfeito.Cura, n = 3, emMim = true }), Faz(TipoDeEfeito.Soma, 5, Campo.Bloqueio, true) }); m.Vivo("a").numeros[(int)Campo.Vida] = 6; m.Fazer(golpe);
        Assert.AreEqual(((9, 5), (3, 0)), (VidaEBloqueio(m, "a"), VidaEBloqueio(m, "b")), "o efeito com emMim não caiu em quem usou");
        m = Duelo("cavaleiro", "cavaleiro", 27, 28, d => d.acoes[0].faz = new[] { Faz(TipoDeEfeito.Soma, -5, Campo.Bloqueio), Faz(TipoDeEfeito.Soma, -3, Campo.Veneno) }); m.Fazer(golpe); Assert.AreEqual((0, 0), (m.Vivo("b")[Campo.Bloqueio], m.Vivo("b")[Campo.Veneno]), "soma negativa deixou o número abaixo de zero");
        m = Duelo("cavaleiro", "bruxa", 27, 28, d => d.tipos[2].reacoes[0].faz = new[] { Faz(TipoDeEfeito.Anular, 0), Faz(TipoDeEfeito.Soma, 2, Campo.Bloqueio) }); m.Fazer(golpe); m.Fazer(ComandoDeTurno.Responder("b", "contramagia")); Assert.AreEqual((7, 2), VidaEBloqueio(m, "b"), "Anular tirou outro efeito, e não o golpe");
        LugarInicial[] Mais(DadosDeTurnos d) => d.unidades.Append(No("c", "bruxa", "azul", 0)).ToArray();
        m = Duelo("cavaleiro", "arqueiro", 27, 28, d => { d.acoes[0].encerra = true; d.acoes[0].faz = new[] { Bate(100, 1, 1), Faz(TipoDeEfeito.Dano, 5) }; d.tipos[1].reacoes = new[] { new ReacaoDeTurno { id = "espinho", quando = Momento.Antes, alcance = 1, faz = new[] { Faz(TipoDeEfeito.Dano, 50) } } }; d.unidades = Mais(d); });
        m.Fazer(golpe); Assert.IsNull(m.Vivo("a")); Assert.AreEqual(8, VidaDe(m, "b"), "quem caiu na reação ainda acertou o resto da ação"); CollectionAssert.AreEqual(new[] { "c" }, m.E.agora.vez);
        m = Duelo("cavaleiro", "arqueiro", 27, 28, d => { d.acoes[0].encerra = true; d.unidades = Mais(d); }); m.Fazer(golpe); CollectionAssert.AreEqual(new[] { "c" }, m.E.agora.vez, "a ação que encerra a vez deixou andar depois");
        m = Duelo("cavaleiro", "arqueiro", 24, 28, d => { d.tipos[0].reacoes = new ReacaoDeTurno[0]; d.tipos[1].reacoes[0].faz = new[] { Bate(100, 1, 1) }; }); m.Fazer(ComandoDeTurno.Mover("a", 25)); Assert.AreEqual(11, VidaDe(m, "a")); Assert.IsFalse(m.PodeDesfazer, "viu a reação do outro e pôde desfazer");
        m = Duelo("cavaleiro", "cavaleiro", 27, 28, d => { d.acoes[0].faz = new[] { Bate(100, 4, 4) }; d.tipos[0].reacoes = d.tipos[0].reacoes.Take(1).ToArray(); }); m.Fazer(golpe); m.Fazer(ComandoDeTurno.Responder("b", "")); Assert.AreEqual("azul", m.LadoDaVez); Assert.IsFalse(m.PodeDesfazer, "desfez a decisão do outro lado");
    }

    [Test] public void CartaQueMudaOutraECartaQueCompra()
    {
        int NaMao(Mesa x, string nome) => x.E.bonecos[0][Zona.Mao].Where(c => x.E.copias[c].acao == nome).DefaultIfEmpty(-1).First();
        uint k = 1; Mesa m; do m = Mesa.Nova(Cartas(), k++); while (NaMao(m, "afiar") < 0 || NaMao(m, "golpe") < 0);
        int afiar = NaMao(m, "afiar"), outra = NaMao(m, "golpe"); string antes = Foto(m); var tela = new FilaDaTela(m.E, _ => 0f);
        Assert.AreEqual(4, m.Comandos().Count(c => c.carta == afiar)); Assert.AreEqual("alvo", m.Fazer(ComandoDeTurno.Jogar("h1", afiar, "", afiar)), "a carta que muda outra aceitou a si mesma"); Assert.AreEqual("alvo", m.Fazer(ComandoDeTurno.Jogar("h1", afiar)));
        Assert.AreEqual("", m.Fazer(ComandoDeTurno.Jogar("h1", afiar, "", outra))); tela.Receber(m.Fatos); tela.Pular();
        Assert.AreEqual(1, m.E.copias.Count(c => c.acao == "golpe" && c.custo == 0), "baratear não mudou só a cópia escolhida"); Assert.AreEqual(0, tela.Cartas[outra].custo, "a tela não soube do custo novo da carta"); Assert.IsTrue(m.PodeDesfazer);
        m.Desfazer(); Assert.AreEqual(antes, Foto(m), "baratear não se desfaz"); Assert.AreEqual(1, m.E.copias[outra].custo);
        DadosDeTurnos d = Cartas(); d.tipos[0].baralho = new[] { "golpe", "golpe", "escudo", "estudo" }; AcaoDeTurno estudo = Acao(d, "estudo"); estudo.exila = false; estudo.faz = new[] { Faz(TipoDeEfeito.Comprar, 1) };
        m = Mesa.Nova(d, 1); m.Fazer(ComandoDeTurno.Jogar("h1", NaMao(m, "estudo"))); Assert.AreEqual(-1, NaMao(m, "estudo"), "a carta que compra comprou ela mesma"); Assert.AreEqual(1, m.E.bonecos[0][Zona.Descarte].Length);
        m = Mesa.Nova(Cheia(), 1); Boneco u = m.E.bonecos[0]; int est = Array.FindIndex(m.E.copias, c => c.acao == "estudo"); int[] outras = Enumerable.Range(0, 13).Where(c => c != est).ToArray(); uint sorte = m.E.agora.sorte;
        u.montes[(int)Zona.Mao].cartas = outras.Take(8).Append(est).ToArray(); u.montes[(int)Zona.Compra].cartas = outras.Skip(8).Take(2).ToArray(); u.montes[(int)Zona.Descarte].cartas = outras.Skip(10).ToArray(); m.Fazer(ComandoDeTurno.Jogar("h1", est));
        Assert.AreEqual((10, 0, 3, sorte), (u[Zona.Mao].Length, u[Zona.Compra].Length, u[Zona.Descarte].Length, m.E.agora.sorte), "com a mão cheia, comprar reembaralhou o descarte");
        Assert.IsNull(MesaNaCena.Lugar(m.Grade, m.E.bonecos[0][Campo.Em], 1f), "em jogo sem mapa, a cena pede o lugar de uma casa que não existe"); Assert.AreEqual(new Vector3(2f, 0f, -2f), MesaNaCena.Lugar(new Grade(Tatico().mapa), 9, 2f));
    }

    [Test] public void QuemAnunciouFazOQueAnunciou()
    {
        int feitas = 0;
        for (uint semente = 1; semente <= 15; semente++)
        {
            s = semente; Mesa m = Mesa.Nova(ComIntencao(), semente);
            for (int i = 0; i < 150 && m.E.agora.fim == ""; i++)
            {
                if (!(m.Anunciado() is ComandoDeTurno c)) { m.Fazer(Qualquer(m)); continue; }
                string antes = Foto(m); Mesa.Mostrada dito = m.Anuncio(c.quem);
                Assert.AreEqual(antes, Foto(m), "Anuncio() mexeu na partida"); Assert.AreEqual(c, Adversario.Pensar(m), "a máquina não fez o que o inimigo anunciou");
                var vidas = new[] { "h1", "h2" }.ToDictionary(id => id, id => VidaDe(m, id));
                m.Fazer(c); if (c.tipo == TipoDeComando.Agir) feitas++;
                if (dito == null) continue;
                foreach (string id in vidas.Keys)
                {
                    int perdeu = vidas[id] - VidaDe(m, id); dito.previsto.TryGetValue(id, out Mesa.Previsto x);
                    Assert.IsTrue(perdeu > 0 ? x != null && perdeu >= x.min && perdeu <= x.max : x == null || x.chance < 1, $"a intenção prometeu de {x?.min} a {x?.max} em {id}, e ele perdeu {perdeu}");
                }
            }
        }
        Assert.Greater(feitas, 60, "quase nenhuma intenção para conferir");
    }

    [Test] public void ONumeroDaIntencaoMudaComOJogo()
    {
        DadosDeTurnos d = ComIntencao(); d.tipos[1].plano = new[] { Passo("mordida") }; Acao(d, "mordida").faz = new[] { Bate(100, 3, 3), Bate(100, 3, 3) }; d.unidades = d.unidades.Take(3).ToArray();
        Mesa m = Mesa.Nova(d, 1); Boneco lobo = m.Vivo("m1"); string alvo = lobo.intencao.alvo, outro = alvo == "h1" ? "h2" : "h1";
        (string, int, int) Ve() { Mesa.Mostrada a = m.Anuncio("m1"); return (a.alvo, a.bruto.TryGetValue(a.alvo, out var b) ? b.max : 0, a.previsto.TryGetValue(a.alvo, out var p) ? p.max : 0); }
        void Por(Boneco b, Campo campo, int n) => b.numeros[(int)campo] = n;
        Assert.AreEqual((alvo, 6, 6), Ve(), "duas mordidas de 3 deveriam mostrar 6");
        Por(lobo, Campo.Fraco, 1); Por(m.Vivo(alvo), Campo.Bloqueio, 3); Assert.AreEqual((alvo, 4, 1), Ve(), "com fraco e 3 de bloqueio, o ícone deveria dizer 4, e a perda, 1");
        Por(lobo, Campo.Fraco, 0); Por(m.Vivo(alvo), Campo.Bloqueio, 0); Por(m.Vivo(alvo), Campo.Vida, 2); Assert.AreEqual((alvo, 6, 2), Ve(), "o golpe que mata deveria mostrar o número inteiro");
        Por(m.Vivo(alvo), Campo.Veneno, 9); Por(m.Vivo(alvo), Campo.Vida, 1); m.Fazer(ComandoDeTurno.Passar(alvo)); // cai do veneno, no fim da vez dele
        Assert.IsNull(m.Vivo(alvo)); Assert.AreEqual((outro, 6, 6), Ve(), "o alvo caiu, e a jogada não foi para o outro"); Assert.AreEqual("mordida", lobo.intencao.acao);
        lobo.intencao.acao = ""; m.Fazer(ComandoDeTurno.Passar(outro)); Assert.IsNull(m.Anuncio("m1")); Assert.AreEqual(TipoDeComando.Passar, m.Anunciado()?.tipo, "atordoado, deveria perder a vez");
        m.Fazer(m.Anunciado().Value); Assert.AreEqual("mordida", lobo.intencao.acao, "depois de perder a vez, não planejou de novo");
        d.tipos[1].plano = new[] { Passo("benzer") }; d.tipos[1].acoes = new[] { "benzer" }; d.unidades = d.unidades.Append(No("m2", "ogro", "monstro")).ToArray();
        m = Mesa.Nova(d, 1); m.Vivo("m2").numeros[(int)Campo.Vida] -= 5; foreach (string h in new[] { "h1", "h2", "m1" }) m.Fazer(ComandoDeTurno.Passar(h)); Assert.AreEqual("m2", m.Vivo("m1").intencao.alvo, "a cura não vai para o aliado mais ferido");
        d = ComIntencao(); d.tipos[0].reacoes = new[] { new ReacaoDeTurno { id = "aparar", quando = Momento.Antes, pergunta = true, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 9, Campo.Bloqueio) } } };
        d.tipos[2].plano = new[] { Passo("varrer") }; d.unidades = d.unidades.Where(x => x.id == "h1" || x.id == "m1" || x.id == "m2").ToArray();
        m = Mesa.Nova(d, 1); m.Fazer(ComandoDeTurno.Passar("h1")); m.Fazer(ComandoDeTurno.Agir("m1", "mordida", "h1")); Assert.AreEqual("h1", m.E.agora.espera.quem);
        Assert.IsTrue(m.Anuncio("m2").bruto is { } visto && visto.TryGetValue("h1", out var x1) && x1.max == 4, "com uma pergunta aberta, a intenção do outro inimigo sumiu da tela");
    }

    [Test] public void OrdemPrevistaEDesfazerDoJogador()
    {
        Mesa m = Duelo("bruxa", "cavaleiro", 0, 63, d => { d.iniciativa = Iniciativa.Linha; d.acoes[1].tempo = 100; d.tipos[2].acoes = new[] { "defender" }; });
        List<string> ordem = m.Ordem(100);
        foreach (string quem in ordem) { Assert.AreEqual(quem, m.E.agora.vez[0], "a barra de ordem mostrou uma vez que não aconteceu"); m.Fazer(ComandoDeTurno.Agir(quem, "defender")); m.Fazer(ComandoDeTurno.Passar(quem)); }
        Assert.AreEqual(1.5, ordem.Count(x => x == "a") / (double)ordem.Count(x => x == "b"), 0.05, "vel 12 deveria agir 1,5 vez o que age vel 8");
        m = Duelo("arqueiro", "cavaleiro", 0, 28); m.Fazer(ComandoDeTurno.Mover("a", 8)); Assert.IsTrue(m.PodeDesfazer, "andar sem revelar nada deveria poder voltar"); m.Fazer(ComandoDeTurno.Passar("a")); Assert.IsFalse(m.PodeDesfazer, "passou a vez e pôde voltar");
        m = Duelo("arqueiro", "cavaleiro", 0, 63); Assert.AreEqual(36, m.Ameaca(m.Vivo("a")).Count, "a ameaça do arqueiro no canto");
    }

    [Test] public void GravarERepetir()
    {
        DadosDeTurnos d = Tatico(); s = 11; var (g, m) = GravacaoDeTurnos.Comecar(d, 11);
        for (int i = 0; i < 80; i++) g.Fazer(m, Qualquer(m));
        uint antes = GravacaoDeTurnos.Resumo(m.E); g.Fazer(m, Qualquer(m)); g.Desfazer(m); Assert.AreEqual(antes, GravacaoDeTurnos.Resumo(g.estado)); Assert.AreEqual(80, g.comandos.Count);
        Assert.AreEqual(-1, g.Repetir(d), "a mesma semente com os mesmos comandos deu outra partida");
        d.tipos[0].vida = 13; Assert.AreEqual(0, g.Repetir(d), "as regras mudaram, e a repetição não percebeu");
        g.estado.bonecos[0].numeros = g.estado.bonecos[0].numeros.Take(9).ToArray(); Assert.AreEqual(0, g.Abrir(d).E.bonecos[0][Campo.Fraco], "o save de quando havia menos estados não abre");
        g.estado.bonecos[0].montes = g.estado.bonecos[0].montes.Take(4).ToArray(); Assert.AreEqual(0, g.Abrir(d).E.bonecos[0][Zona.Jogo].Length, "o save de quando havia menos montes não abre");
    }

    [Test] public void GradeIgualAForcaBruta()
    {
        foreach (var (mapa, quer) in new[] { ("110 111", true), ("111 101", true), ("101 101", false) }) Assert.AreEqual(quer, new Grade(new MapaDaGrade { largura = 3, custo = Casas(mapa) }).Ve(0, 5), "na divisa de duas casas, basta uma estar aberta");
        s = 5;
        foreach (FormaDaGrade forma in Enum.GetValues(typeof(FormaDaGrade)))
        {
            var lisa = new Grade(new MapaDaGrade { forma = forma, largura = 9, custo = Enumerable.Repeat(1, 72).ToArray() });
            foreach (int de in new[] { 0, 8, 40, 71 }) { var ate = lisa.Alcance(de, 99).Gasto; for (int c = 0; c < 72; c++) Assert.IsTrue(ate[c] == lisa.Distancia(de, c) && lisa.Ve(de, c), $"{forma}: a distância de {de} a {c} não é a de andar"); }
            for (int k = 0; k < 20; k++)
            {
                var g = new Grade(new MapaDaGrade { forma = forma, largura = 8, custo = Enumerable.Range(0, 56).Select(_ => new[] { 0, 0, 1, 1, 1, 1, 2, 3 }[Acaso() % 8]).ToArray() });
                int de = (int)(Acaso() % 56), pontos = 1 + (int)(Acaso() % 9); var r = g.Alcance(de, pontos); int[] bruta = Enumerable.Range(0, 56).Select(c => c == de ? 0 : 9999).ToArray();
                for (int volta = 0; volta < 56; volta++) for (int c = 0; c < 56; c++) foreach (int v in g.Vizinhos[c]) bruta[v] = Math.Min(bruta[v], bruta[c] + g.Custo[v]);
                for (int c = 0; c < 56; c++)
                {
                    Assert.AreEqual(bruta[c] <= pontos ? bruta[c] : -1, r.Gasto.TryGetValue(c, out int gasto) ? gasto : -1, $"{forma}: o alcance errou o custo de uma casa");
                    if (r.Gasto.ContainsKey(c)) Assert.AreEqual(gasto, r.Caminho(c).Sum(x => g.Custo[x]), $"{forma}: o caminho não gasta o que o alcance prometeu");
                    for (int d = 0; d < c; d++) Assert.AreEqual(g.Ve(c, d), g.Ve(d, c), $"{forma}: um vê o outro, e o outro não vê ele");
                }
            }
        }
    }

    [Test] public void AMaquina()
    {
        Mesa m = Mesa.Nova(Hex(), 3); for (int i = 0; i < 60 && m.E.agora.fim == ""; i++) m.Fazer(Adversario.Pensar(m));
        Assert.AreEqual(3782198524u, GravacaoDeTurnos.Resumo(m.E), "a máquina jogou diferente da versão web");
        int venceu = 0; for (uint k = 0; k < 6; k++) { s = k + 1; m = Mesa.Nova(Hex(), k); for (int i = 0; i < 400 && m.E.agora.fim == ""; i++) m.Fazer(m.LadoDaVez == "azul" ? Adversario.Pensar(m) : Qualquer(m)); if (m.E.agora.fim == "azul") venceu++; }
        Assert.GreaterOrEqual(venceu, 5, "a máquina perdeu para quem joga ao acaso");
        m = Mesa.Nova(Cartas(), 5); string dela = Foto(m.SemSegredo("heroi")); Assert.AreEqual("", m.Validar(Adversario.Pensar(m)));
        m.E.bonecos[0].montes[(int)Zona.Compra].cartas = m.E.bonecos[0][Zona.Compra].Reverse().ToArray(); m.E.agora.sorte = 999; Assert.AreEqual(dela, Foto(m.SemSegredo("heroi")), "a máquina conhece a ordem do baralho, ou a sorte que vem");
    }

    [Test] public void ErrosDePreenchimento()
    {
        foreach (var jogo in jogos.Values) CollectionAssert.IsEmpty(jogo().Erros());
        void Acusa(string quer, Action<DadosDeTurnos> estraga) { DadosDeTurnos d = Tatico(); estraga(d); Assert.IsTrue(d.Erros().Any(e => e.Contains(quer)), $"não acusou o preenchimento errado: {quer}"); }
        Acusa("alcance 0", d => d.acoes[2].alcance = 0); Acusa("com chance 0", d => d.acoes[0].faz[0].chance = 0); Acusa("sem efeitos", d => d.acoes[1].faz = null); Acusa("só aceita efeito simples", d => d.acoes[0].faz[0].mais = new EfeitoSimples[] { Bate(50, 1, 1) }); Acusa("'gelo' não existe", d => d.tipos[0].acoes = new[] { "gelo" }); Acusa("vel começam em 1", d => d.tipos[0].vel = 0);
        Acusa("Soma no campo Em", d => d.acoes[1].faz = new[] { Faz(TipoDeEfeito.Soma, 1) }); Acusa("estado no campo Em", d => d.estados = new[] { new EstadoDeBoneco { dano = 1 } }); Acusa("Dano com n 0", d => d.acoes[4].faz[0].n = 0); Acusa("emMim não vale", d => d.acoes[0].faz[0].emMim = true); Acusa("Empurrar precisa de mapa", d => { d.temMapa = false; d.acoes[0].faz = new[] { Faz(TipoDeEfeito.Empurrar, 1) }; }); Acusa("Anular só vale", d => d.tipos[1].reacoes[0].faz = new[] { Faz(TipoDeEfeito.Anular, 0) }); Acusa("Anular só vale", d => d.acoes[0].faz = new[] { Faz(TipoDeEfeito.Anular, 0) }); Acusa("Parar só vale", d => d.tipos[0].reacoes[0].faz = new[] { Faz(TipoDeEfeito.Parar, 0) }); Acusa("Baratear precisa", d => d.acoes[0].faz = new[] { Faz(TipoDeEfeito.Baratear, 1) }); Acusa("reação não escolhe carta", d => d.tipos[0].reacoes[0].alvo = Alvo.Carta); Acusa("linhas completas", d => d.mapa.largura = 0); Acusa("cobertura precisa", d => d.mapa.cobertura = new int[3]); Acusa("reage 0", d => d.tipos[0].reage = 0);
        Acusa("plano é para jogo sem mapa", d => d.tipos[1].plano = new[] { Passo("arco") }); Acusa("a jogada 'voar' do plano", d => d.tipos[1].plano = new[] { Passo("voar") });
        Acusa("em 0 zera", d => d.estados = new[] { new EstadoDeBoneco { campo = Campo.Fraco, forca = 0 } }); Acusa("é parede", d => d.unidades[0].em = 17); Acusa("dois na mesma casa", d => d.unidades[0].em = 1); Acusa("lado 'verde'", d => d.unidades[0].lado = "verde"); Acusa("reação arqueiro/vigiar", d => d.tipos[1].reacoes[0].alcance = 0);
    }

    [Test] public void ATelaNaoPula()
    {
        Mesa m = Duelo("arqueiro", "cavaleiro", 0, 28); var tocados = new List<TipoDeFato>(); var tela = new FilaDaTela(m.E, f => { tocados.Add(f.tipo); return f.tipo == TipoDeFato.Andou ? 0.3f : 0f; });
        m.Fazer(ComandoDeTurno.Mover("a", 2)); tela.Receber(m.Fatos); Assert.AreEqual(0, tela.Visto["a"][Campo.Em], "a tela pulou para o fim da jogada");
        tela.Quadro(0.1f); tela.Quadro(0.1f); Assert.AreEqual(1, tocados.Count, "o segundo passo começou antes de o primeiro acabar"); tela.Velocidade = 4f; tela.Quadro(0.1f); Assert.AreEqual(2, tocados.Count, "acelerar não encurtou"); Assert.IsTrue(tela.Ocupada);
        tela.Pular(); Assert.IsFalse(tela.Ocupada); Assert.AreEqual(2, tela.Visto["a"][Campo.Em]);
    }
}
