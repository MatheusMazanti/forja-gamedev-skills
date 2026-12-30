using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow).
public class InimigoTestes
{
    static readonly Vector3 Posto = new Vector3(7f, 0f, -4f); // longe da origem, para um eixo trocado aparecer
    static Vector3 Em(float dx, float dz) => Posto + new Vector3(dx, 0f, dz);
    static Vector3 Girado(float d, float graus) => Em(d * Mathf.Cos(graus * Mathf.Deg2Rad), d * Mathf.Sin(graus * Mathf.Deg2Rad));

    /// Faz o papel do NavMeshAgent em um chão vazio: anda em linha reta até o destino e olha para onde anda. Começa olhando para +x.
    sealed class Corpo
    {
        public readonly CerebroDoInimigo c;
        public readonly VezDeAtacar vez;
        public readonly List<EstadoDoInimigo> eventos = new List<EstadoDoInimigo>();
        public Vector3 pos, frente = Vector3.right;
        public int acertos;
        public bool preso;

        public Corpo(Vector3 onde, VezDeAtacar vez = null, params Vector3[] rota)
        {
            pos = onde;
            this.vez = vez ?? new VezDeAtacar();
            c = new CerebroDoInimigo(new AjusteDoInimigo(), this.vez, rota.Length > 0 ? rota : new[] { onde });
            c.Mudou += eventos.Add;
            c.Acertou += () => acertos++;
        }

        public void Passo(Vector3 jogador, bool parede = false, float dt = 1f / 60f)
        {
            c.Passo(new Sentidos { posicao = pos, frente = frente, jogador = jogador, parede = parede, chegou = Vector3.Distance(pos, c.Destino) < 0.2f }, dt);
            Vector3 rumo = c.Destino - pos;
            if (c.Encara) frente = c.Frente;
            else if (!preso && c.Velocidade > 0f && rumo.magnitude > 1e-3f) { frente = rumo.normalized; pos = Vector3.MoveTowards(pos, c.Destino, c.Velocidade * dt); }
        }

        public void Rodar(Vector3 jogador, float s, bool parede = false) { for (int k = 0; k < Mathf.RoundToInt(s * 60f); k++) Passo(jogador, parede); }

        /// Roda até entrar no estado (ou sair dele) e devolve quantos segundos levou.
        public float Ate(EstadoDoInimigo estado, Vector3 jogador, int hz = 60, bool parede = false)
        {
            int k = 0;
            for (; k < hz * 60 && c.Estado != estado; k++) Passo(jogador, parede, 1f / hz);
            Assert.That(c.Estado, Is.EqualTo(estado), "não chegou ao estado");
            return k / (float)hz;
        }
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void NotarLevaTempoEMenosDePerto(int hz)
    {
        Assert.That(new Corpo(Posto).Ate(EstadoDoInimigo.Perseguir, Em(10f, 0f), hz), Is.EqualTo(0.6f).Within(1.6f / hz), "segundos para notar a 10 m");
        Assert.That(new Corpo(Posto).Ate(EstadoDoInimigo.Perseguir, Em(5f, 0f), hz), Is.EqualTo(0.375f).Within(1.6f / hz), "segundos para notar a 5 m");
    }

    [Test]
    public void OMedidorDesceDevagar()
    {
        var i = new Corpo(Posto);
        i.Rodar(Em(10f, 0f), 0.5f); i.Rodar(Em(10f, 0f), 0.4f, parede: true);
        Assert.That(i.c.Alerta, Is.EqualTo(0.5f / 0.6f - 0.2f).Within(0.02f), "o medidor de percepção não desceu pela metade da velocidade");
        i.Rodar(Em(10f, 0f), 0.3f);
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Perseguir), "o medidor de percepção recomeçou do zero");
    }

    [Test]
    public void VeSoNoConeENoAlcanceESemParede()
    {
        bool Viu(Vector3 onde, bool parede = false) { var i = new Corpo(Posto); i.Rodar(onde, 3f, parede); return i.eventos.Count > 0; }
        Assert.That(new[] { 50f, -50f, 60f, -60f, 180f }.Select(g => Viu(Girado(6f, g))), Is.EqualTo(new[] { true, true, false, false, false }), "o cone de visão não tem 110°");
        Assert.That((Viu(Em(11.9f, 0f)), Viu(Em(12.1f, 0f))), Is.EqualTo((true, false)), "a visão não vai até 12 m");
        Assert.That(Viu(Em(-2f, 0f)), Is.True, "não percebeu quem estava a 2 m, nas costas");
        Assert.That(Viu(Em(8f, 0f), parede: true) || Viu(Em(1.5f, 0f), parede: true), Is.False, "viu através da parede");
        Assert.That(Viu(Em(1f, 0f) + Vector3.up * 13f), Is.False, "viu quem estava 13 m acima");
    }

    [Test]
    public void PersegueAteOndeViuProcuraEVolta()
    {
        var i = new Corpo(Posto);
        i.Rodar(Em(11f, -4f), 1f);
        float antes = Vector3.Distance(i.pos, Em(11f, -4f)); i.Rodar(Em(11f, -4f), 1f);
        Assert.That(antes - Vector3.Distance(i.pos, Em(11f, -4f)), Is.EqualTo(4f).Within(0.05f), "velocidade ao perseguir");

        i = new Corpo(Posto);
        i.Rodar(Em(6f, 0f), 1f);
        float ate = i.Ate(EstadoDoInimigo.Procurar, Em(6f, 9f), parede: true);
        Assert.That(Vector3.Distance(i.pos, Em(6f, 0f)), Is.LessThan(0.05f), "terminou onde viu o jogador por último");
        float procura = i.Ate(EstadoDoInimigo.Patrulha, Em(6f, 9f), parede: true);
        Assert.That(ate, Is.EqualTo(3f).Within(0.05f), "segundos até parar de perseguir quem sumiu");
        Assert.That(procura, Is.EqualTo(4f).Within(0.05f), "segundos de procura");
        Assert.That(Vector3.Distance(i.pos, Em(6f, 0f)), Is.LessThan(0.05f), "saiu de onde viu o jogador enquanto procurava");
        i.Rodar(Em(6f, 9f), 5f, parede: true);
        Assert.That(Vector3.Distance(i.pos, Posto), Is.LessThan(0.05f), "não voltou para o posto"); // 6 m a 1,5 m/s
        Assert.That(Vector3.Angle(i.frente, Vector3.right), Is.LessThan(1f), "voltou ao posto de costas para o que vigiava");
        i.Rodar(Em(6f, 0f), 10f, parede: true); // muito depois, ele continua de guarda
        Assert.That(i.Ate(EstadoDoInimigo.Perseguir, Em(10f, 0f)), Is.LessThan(0.7f), "voltou ao posto e não viu o jogador passar na frente");
    }

    [Test]
    public void LevarDanoEComoVerQuemBateu()
    {
        var i = new Corpo(Posto);
        i.c.Ferir(Em(-8f, 0f));
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Perseguir), "levou um tiro pelas costas e não reagiu");
        Assert.That(i.Ate(EstadoDoInimigo.Procurar, Em(-8f, 20f)), Is.EqualTo(3f).Within(0.05f), "segundos até parar de perseguir quem atirou e sumiu");
        Assert.That(Vector3.Distance(i.pos, Em(-8f, 0f)), Is.LessThan(0.05f), "não foi ao lugar de onde veio o tiro");

        i = new Corpo(Posto);
        i.c.Ferir(Em(-8f, 0f)); i.c.Atordoar(1f);
        i.Rodar(Em(-8f, 0f), 1.1f);
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Perseguir), "o golpe forte pelas costas o devolveu à patrulha");

        i = new Corpo(Posto);
        i.Ate(EstadoDoInimigo.Aviso, Em(1.5f, 0f)); i.c.Ferir(Em(1.5f, 0f));
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Aviso), "um dano comum interrompeu o golpe dele");
        i.c.Morrer(); i.c.Ferir(Em(1.5f, 0f));
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Morto), "o dano ressuscitou o morto");
    }

    [Test]
    public void AtordoadoPorMuitoTempoProcuraOndeViu()
    {
        var i = new Corpo(Posto);
        i.Rodar(Em(6f, 0f), 0.3f);
        i.c.Atordoar(4f); // mais que os 3 s de memória: ele sai do atordoamento direto para a procura
        i.Ate(EstadoDoInimigo.Procurar, Em(6f, 9f), parede: true);
        i.Passo(Em(6f, 9f), parede: true);
        Assert.That(i.c.Velocidade, Is.EqualTo(1.5f), "ficou parado enquanto procurava");
        i.Ate(EstadoDoInimigo.Patrulha, Em(6f, 9f), parede: true);
        Assert.That(Vector3.Distance(i.pos, Em(6f, 0f)), Is.LessThan(0.2f), "procurou em outro lugar, e não onde viu o jogador");
    }

    [Test]
    public void NaoDesisteDeQuemReaparece()
    {
        var i = new Corpo(Posto);
        i.Rodar(Em(6f, 0f), 1f);
        for (int k = 0; k < 3; k++) { i.Rodar(Em(6f, 0f), 2f, parede: true); i.Rodar(Em(6f, 0f), 0.1f); }
        Assert.That(i.eventos, Does.Not.Contain(EstadoDoInimigo.Procurar), "desistiu de quem ele viu há menos de 3 s");
        i.Ate(EstadoDoInimigo.Procurar, Em(6f, 9f), parede: true);
        i.Rodar(Em(6f, 9f), 1f, parede: true);
        i.Rodar(Em(11f, 0f), 0.2f);
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Procurar), "achou o jogador de novo sem precisar notar");
        i.Rodar(Em(11f, 0f), 0.5f);
        Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Perseguir), "viu o jogador durante a procura e não foi atrás");
    }

    [Test]
    public void PatrulhaParaEmCadaPontoEDaAVolta()
    {
        Vector3 longe = Em(0f, 100f);
        var i = new Corpo(Posto, null, Posto, Em(3f, 0f), Em(3f, 3f));
        i.Rodar(longe, 1.9f); Assert.That(i.pos, Is.EqualTo(Posto), "não esperou no ponto");
        i.Rodar(longe, 2.1f); Assert.That(Vector3.Distance(i.pos, Em(2.85f, 0f)), Is.LessThan(0.15f), "não andou a 1,5 m/s até o segundo ponto");
        i.Rodar(longe, 4.2f); Assert.That(Vector3.Distance(i.pos, Em(3f, 3f)), Is.LessThan(0.3f), "não foi ao terceiro ponto");
        i.Rodar(longe, 4.8f); Assert.That(Vector3.Distance(i.pos, Posto), Is.LessThan(0.3f), "não fechou a volta");
    }

    [Test]
    public void PontoSemAcessoNaoPrendeOInimigo()
    {
        var i = new Corpo(Posto, null, Em(5f, 0f), Em(0f, 5f)) { preso = true };
        i.Rodar(Em(0f, 100f), 29f); Assert.That(i.c.Destino, Is.EqualTo(Em(5f, 0f)));
        i.Rodar(Em(0f, 100f), 2f); Assert.That(i.c.Destino, Is.EqualTo(Em(0f, 5f)), "ficou preso em um ponto sem acesso");
        i = new Corpo(Posto); i.Rodar(Em(6f, 0f), 1f); i.preso = true; i.pos = Posto;
        i.Rodar(Em(6f, 9f), 32f, parede: true); Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Procurar));
        i.Rodar(Em(6f, 9f), 2f, parede: true); Assert.That(i.c.Estado, Is.EqualTo(EstadoDoInimigo.Patrulha), "ficou preso na procura");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void OGolpeTemAvisoEDescanso(int hz)
    {
        var i = new Corpo(Posto);
        i.Ate(EstadoDoInimigo.Aviso, Em(1.5f, 0f), hz);
        Assert.That(i.Ate(EstadoDoInimigo.Golpe, Em(1.5f, 0f), hz), Is.EqualTo(0.45f).Within(1.1f / hz), "segundos de aviso");
        Assert.That(i.Ate(EstadoDoInimigo.Descanso, Em(1.5f, 0f), hz), Is.EqualTo(0.15f).Within(1.1f / hz), "segundos de golpe");
        Assert.That(i.acertos, Is.EqualTo(1), "nunca acerta parado");
        Assert.That(i.Ate(EstadoDoInimigo.Perseguir, Em(1.5f, 0f), hz), Is.EqualTo(0.9f).Within(1.1f / hz), "segundos de descanso");
    }

    [Test]
    public void SairDoArcoOuDoAlcanceDuranteOAvisoSalva()
    {
        int Acertos(Vector3 noAviso, Vector3 depois, bool parede = false)
        {
            var i = new Corpo(Posto);
            i.Ate(EstadoDoInimigo.Aviso, noAviso);
            i.Ate(EstadoDoInimigo.Descanso, depois, parede: parede);
            return i.acertos;
        }
        Assert.That(new[] { 0f, 58f, 62f, 135f, 180f }.Select(g => Acertos(Em(1.5f, 0f), Girado(1.5f, g))), Is.EqualTo(new[] { 1, 1, 0, 0, 0 }), "o golpe não respeita o arco de 120°");
        Assert.That((Acertos(Em(1.7f, 0f), Em(1.9f, 0f)), Acertos(Em(1.7f, 0f), Em(2.1f, 0f))), Is.EqualTo((1, 0)), "recuar durante o aviso não evitou o golpe");
        Assert.That(Acertos(Em(1.5f, 0f), Em(1.5f, 0f), parede: true), Is.Zero, "o golpe atravessou a parede");
        var costas = new Corpo(Posto);
        costas.Ate(EstadoDoInimigo.Descanso, Em(-1.5f, 0f));
        Assert.That(costas.acertos, Is.EqualTo(1), "não se virou para quem ficou nas costas");
    }

    [TestCase(2f, true)] [TestCase(3f, false)]
    public void JogadorAndandoEmCirculo(float velocidade, bool leva)
    {
        var i = new Corpo(Posto);
        for (int k = 0; k < 3600; k++) i.Passo(Girado(1.5f, velocidade / 1.5f * k / 60f * Mathf.Rad2Deg));
        int golpes = i.eventos.Count(e => e == EstadoDoInimigo.Golpe);
        Assert.That(golpes, Is.GreaterThan(30), "perdeu de vista quem andava em volta dele, a 1,5 m");
        Assert.That(i.acertos, Is.EqualTo(leva ? golpes : 0), "golpes certos em quem anda em círculo");
    }

    static readonly Vector3 Alvo = Em(2f, 0f);
    static List<Corpo> Fila(int n) { var vez = new VezDeAtacar(); return Enumerable.Range(0, n).Select(k => new Corpo(Em(0f, (k - (n - 1) / 2f) * 0.4f), vez)).ToList(); }
    static int Atacando(IEnumerable<Corpo> grupo) => grupo.Count(i => i.c.Estado == EstadoDoInimigo.Aviso || i.c.Estado == EstadoDoInimigo.Golpe);

    [Test]
    public void SoDoisAtacamJuntosEAVezCircula()
    {
        var grupo = Fila(6); int maior = 0;
        for (int k = 0; k < 900; k++) { grupo.ForEach(i => i.Passo(Alvo)); maior = Math.Max(maior, Atacando(grupo)); }
        Assert.That(maior, Is.EqualTo(2), "quantos atacaram juntos");
        Assert.That(grupo.Count(i => i.acertos > 0), Is.GreaterThanOrEqualTo(3), "a vez não circula no grupo");
    }

    [Test]
    public void QuemMorreNoAvisoDevolveAVezNoMesmoPasso()
    {
        var grupo = Fila(6); int mortos = 0, espera = 0, pior = 0;
        for (int k = 0; k < 1200; k++)
        {
            Corpo vitima = mortos < 4 ? grupo.Find(i => i.c.Estado == EstadoDoInimigo.Aviso) : null;
            if (vitima != null) { vitima.c.Morrer(); mortos++; }
            grupo.ForEach(i => i.Passo(Alvo));
            espera = mortos == 0 || Atacando(grupo) > 0 ? 0 : espera + 1;
            if (mortos < 4) pior = Math.Max(pior, espera);
        }
        Assert.That((mortos, pior), Is.EqualTo((4, 0)), "a morte no aviso não devolveu a vez");
        Assert.That(grupo.All(i => i.c.Estado == EstadoDoInimigo.Morto ? i.acertos == 0 : i.acertos > 3), Is.True, "os vivos pararam de atacar, ou um morto acertou");
    }

    [Test]
    public void AVezDeQuemSumiuVenceEmMeioSegundo()
    {
        var vez = new VezDeAtacar(1);
        Corpo dono = new Corpo(Posto, vez), outro = new Corpo(Em(0f, 0.4f), vez);
        while (dono.c.Estado != EstadoDoInimigo.Aviso) { dono.Passo(Em(1.5f, 0f)); outro.Passo(Em(1.5f, 0f)); }
        for (int k = 0; k < 33; k++) { dono.Passo(Em(1.5f, 0f)); outro.Passo(Em(1.5f, 0f)); } // 0,55 s: mais que a validade, e o dono ainda está no golpe
        Assert.That(outro.c.Estado, Is.EqualTo(EstadoDoInimigo.Perseguir), "tomou a vez de quem ainda estava agindo");
        Assert.That(outro.Ate(EstadoDoInimigo.Aviso, Em(1.5f, 0f)), Is.EqualTo(0.5f).Within(0.05f), "segundos até a vez de quem sumiu vencer");
    }

    [Test]
    public void QuemParaNoAvisoPerdeAVezEVoltaParaAFila()
    {
        var grupo = Fila(4);
        while (Atacando(grupo) < 2) grupo.ForEach(i => i.Passo(Alvo));
        var parados = grupo.Where(i => i.c.Estado == EstadoDoInimigo.Aviso).ToList();
        for (int k = 0; k < 60; k++) foreach (Corpo i in grupo.Except(parados)) i.Passo(Alvo);
        int maior = 0;
        for (int k = 0; k < 300; k++) { grupo.ForEach(i => i.Passo(Alvo)); maior = Math.Max(maior, Atacando(grupo)); }
        Assert.That((parados.Count, maior), Is.EqualTo((2, 2)), "quem parou no meio do aviso voltou batendo sem a vez");
    }

    [Test]
    public void AtordoarInterrompeOGolpe()
    {
        var i = new Corpo(Posto, new VezDeAtacar(1));
        i.Ate(EstadoDoInimigo.Aviso, Em(1.5f, 0f));
        i.c.Atordoar(1f);
        Assert.That(i.c.Velocidade, Is.Zero, "andou atordoado");
        i.Rodar(Em(1.5f, 0f), 0.9f);
        Assert.That((i.acertos, i.vez.Ocupadas), Is.EqualTo((0, 0)), "atordoar não interrompeu o golpe");
        i.Rodar(Em(1.5f, 0f), 1.5f);
        Assert.That(i.acertos, Is.EqualTo(1), "não voltou do atordoamento");
        Assert.That(i.eventos[i.eventos.IndexOf(EstadoDoInimigo.Atordoado) + 1], Is.EqualTo(EstadoDoInimigo.Perseguir), "esqueceu o jogador ao sair do atordoamento");
    }

    [TestCase(0.5f, false)] [TestCase(1f, true)]
    public void PassoRaroPedeValidadeMaior(float validade, bool todosAcertam)
    {
        var vez = new VezDeAtacar(2, validade);
        var grupo = Enumerable.Range(0, 6).Select(k => new Corpo(Em(0f, k * 0.3f), vez)).ToList();
        for (int k = 0; k < 100; k++) grupo.ForEach(i => i.Passo(Em(1.4f, 0.75f), false, 0.6f));
        Assert.That(grupo.All(i => i.acertos > 0), Is.EqualTo(todosAcertam), "com um passo a cada 0,6 s");
    }
}
