using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

public sealed class MesaTestes
{
    static int[] Casas(string s) => s.Where(char.IsDigit).Select(c => c - '0').ToArray();
    static EfeitoDeTurno Bate(int chance, int min, int max, params EfeitoSimples[] mais) => new EfeitoDeTurno { tipo = TipoDeEfeito.Golpe, chance = chance, min = min, max = max, mais = mais };
    static EfeitoDeTurno Faz(TipoDeEfeito tipo, int n, Campo campo = 0) => new EfeitoDeTurno { tipo = tipo, n = n, campo = campo };
    static LugarInicial No(string id, string tipo, string lado, int em = -1) => new LugarInicial { id = id, tipo = tipo, lado = lado, em = em };
    static readonly EstadoDeBoneco[] estados = { new EstadoDeBoneco { campo = Campo.Veneno, dano = 1 }, new EstadoDeBoneco { campo = Campo.Fraco, forca = 75 } };

    // Os mesmos jogos da versão web: node turnos.mjs --exemplo tatico
    static DadosDeTurnos Tatico() => new DadosDeTurnos
    {
        iniciativa = Iniciativa.Lados, lados = new[] { "azul", "rubro" }, estados = estados, temMapa = true,
        mapa = new MapaDaGrade { largura = 8, custo = Casas("11111111 11211111 10011211 11011111 11111011 11211001 11111211 11111111") },
        tipos = new[]
        {
            new TipoDeBoneco { id = "cavaleiro", vida = 12, vel = 8, energia = 1, passos = 3, acoes = new[] { "espada", "defender" }, reacoes = new[] { new ReacaoDeTurno { id = "aparar", quando = Momento.Antes, pergunta = true, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 3, Campo.Bloqueio) } }, new ReacaoDeTurno { id = "revidar", quando = Momento.Depois, alcance = 1, faz = new[] { Bate(80, 1, 3) } } } },
            new TipoDeBoneco { id = "arqueiro", vida = 8, vel = 10, energia = 1, passos = 3, acoes = new[] { "arco" }, reacoes = new[] { new ReacaoDeTurno { id = "vigiar", quando = Momento.Passo, alcance = 3, visao = true, faz = new[] { Bate(60, 1, 2) } } } },
            new TipoDeBoneco { id = "bruxa", vida = 7, vel = 12, energia = 2, passos = 3, acoes = new[] { "praga", "fogo", "curar" }, reacoes = new[] { new ReacaoDeTurno { id = "contramagia", quando = Momento.Antes, pergunta = true, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Anular, 0) } } } },
        },
        acoes = new[]
        {
            new AcaoDeTurno { id = "espada", custo = 1, alcance = 1, faz = new[] { Bate(90, 3, 5) } },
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
            new TipoDeBoneco { id = "ladina", vida = 40, vel = 10, energia = 3, mao = 5, baralho = new[] { "golpe", "golpe", "golpe", "golpe", "escudo", "escudo", "escudo", "frasco", "estudo", "giro" } },
            new TipoDeBoneco { id = "lobo", vida = 14, vel = 5, energia = 1, acoes = new[] { "mordida", "uivo" } }, new TipoDeBoneco { id = "ogro", vida = 24, vel = 4, energia = 1, acoes = new[] { "pancada", "uivo" } },
        },
        acoes = new[]
        {
            new AcaoDeTurno { id = "golpe", custo = 1, faz = new[] { Bate(100, 6, 6) } }, new AcaoDeTurno { id = "escudo", custo = 1, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 5, Campo.Bloqueio) } },
            new AcaoDeTurno { id = "frasco", custo = 1, faz = new[] { Faz(TipoDeEfeito.Soma, 5, Campo.Veneno), Faz(TipoDeEfeito.Soma, 2, Campo.Fraco) } },
            new AcaoDeTurno { id = "estudo", custo = 0, alvo = Alvo.Eu, exila = true, faz = new[] { Faz(TipoDeEfeito.Comprar, 2), Faz(TipoDeEfeito.Soma, 1, Campo.Energia) } }, new AcaoDeTurno { id = "giro", custo = 1, alvo = Alvo.Todos, faz = new[] { Faz(TipoDeEfeito.Dano, 4) } },
            new AcaoDeTurno { id = "mordida", custo = 1, faz = new[] { Bate(100, 5, 7) } }, new AcaoDeTurno { id = "pancada", custo = 1, faz = new[] { Bate(80, 9, 12) } }, new AcaoDeTurno { id = "uivo", custo = 1, alvo = Alvo.Eu, faz = new[] { Faz(TipoDeEfeito.Soma, 6, Campo.Bloqueio) } },
        },
        unidades = new[] { No("h1", "ladina", "heroi"), No("m1", "lobo", "monstro"), No("m2", "ogro", "monstro") },
    };
    static readonly Dictionary<string, Func<DadosDeTurnos>> jogos = new Dictionary<string, Func<DadosDeTurnos>> { { "tatico", Tatico }, { "hex", Hex }, { "cartas", Cartas } };

    long s;
    long Acaso() => s = s * 16807 % 2147483647; // o sorteio do teste, separado da sorte do jogo e igual nas três engines
    ComandoDeTurno Qualquer(Mesa m)
    {
        long r = Acaso(); List<ComandoDeTurno> lista = m.Comandos();
        if ((r & 1) == 1) lista = lista.Where(c => c.tipo != TipoDeComando.Mover).ToList();
        return lista[(int)((r >> 1) % lista.Count)];
    }
    static string Foto(Mesa m) => $"{GravacaoDeTurnos.Resumo(m.E)} {string.Join(" ", m.E.agora.pilha.Select(x => $"{x.tipo}{x.de}{x.em}{x.casa}"))} {m.E.agora.espera.contra}";

    [TestCase("tatico", "1 1496560271")] [TestCase("hex", "1 1164710854")] [TestCase("cartas", "9 1849169277")]
    public void MesmaPartidaDaVersaoWeb(string nome, string ouro)
    {
        s = 7; DadosDeTurnos d = jogos[nome](); Mesa m = Mesa.Nova(d, 7); uint partidas = 1;
        for (int i = 0; i < 300; i++) { m.Fazer(Qualquer(m)); if (m.E.agora.fim != "") m = Mesa.Nova(d, 7 + 1000 * partidas++); }
        Assert.AreEqual(ouro, $"{partidas} {GravacaoDeTurnos.Resumo(m.E)}", "300 comandos sorteados deram uma partida diferente da versão web");
    }

    [TestCase("tatico")] [TestCase("hex")] [TestCase("cartas")]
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
                m.Prever(c); Assert.AreEqual(antes, Foto(m), "a prévia, ou um comando recusado, mudou a partida");
                Assert.AreEqual("", m.Fazer(c), "Comandos() ofereceu o que Validar() recusa");
                tela.Receber(m.Fatos); tela.Quadro(1f);
                foreach (Boneco b in m.E.bonecos) { CollectionAssert.AreEqual(b.numeros, tela.Visto[b.id].numeros, "a tela, só com os fatos, ficou diferente do estado"); foreach (Zona z in Enum.GetValues(typeof(Zona))) CollectionAssert.AreEqual(b[z], tela.Visto[b.id][z], "a tela, só com os fatos, ficou com outras cartas"); }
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
        DadosDeTurnos d = Tatico(); d.mapa.custo = Enumerable.Repeat(1, 64).ToArray();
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
        Assert.AreEqual(738005003u, GravacaoDeTurnos.Resumo(m.E), "a máquina jogou diferente da versão web");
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
        Acusa("força 0", d => d.estados = new[] { new EstadoDeBoneco { campo = Campo.Fraco, forca = 0 } }); Acusa("é parede", d => d.unidades[0].em = 17); Acusa("dois na mesma casa", d => d.unidades[0].em = 1); Acusa("lado 'verde'", d => d.unidades[0].lado = "verde"); Acusa("reação arqueiro/vigiar", d => d.tipos[1].reacoes[0].alcance = 0);
    }

    [Test] public void ATelaNaoPula()
    {
        Mesa m = Duelo("arqueiro", "cavaleiro", 0, 28); var tocados = new List<TipoDeFato>(); var tela = new FilaDaTela(m.E, f => { tocados.Add(f.tipo); return f.tipo == TipoDeFato.Andou ? 0.3f : 0f; });
        m.Fazer(ComandoDeTurno.Mover("a", 2)); tela.Receber(m.Fatos); Assert.AreEqual(0, tela.Visto["a"][Campo.Em], "a tela pulou para o fim da jogada");
        tela.Quadro(0.1f); tela.Quadro(0.1f); Assert.AreEqual(1, tocados.Count, "o segundo passo começou antes de o primeiro acabar"); tela.Velocidade = 4f; tela.Quadro(0.1f); Assert.AreEqual(2, tocados.Count, "acelerar não encurtou"); Assert.IsTrue(tela.Ocupada);
        tela.Pular(); Assert.IsFalse(tela.Ocupada); Assert.AreEqual(2, tela.Visto["a"][Campo.Em]);
    }
}
