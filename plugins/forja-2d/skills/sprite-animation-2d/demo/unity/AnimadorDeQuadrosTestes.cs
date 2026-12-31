using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode.
public class AnimadorDeQuadrosTestes
{
    static AnimadorDeQuadros Novo(string inicial = "parado") => new AnimadorDeQuadros(new[]
    {
        new Clipe { nome = "parado" },
        new Clipe { nome = "correr", ms = new[] { 80, 80, 80, 80, 80, 80 }, eventos = new[] { "", "passo", "", "", "passo" } },
        new Clipe { nome = "pular", ms = new[] { 60, 60 }, repete = false },
        new Clipe { nome = "golpe", ms = new[] { 100, 50, 50, 150 }, prioridade = 1, eventos = new[] { "voz", "liga", "desliga" } },
        new Clipe { nome = "dano", ms = new[] { 150 }, prioridade = 2 },
        new Clipe { nome = "morte", ms = new[] { 100, 100 }, prioridade = 3, fica = true },
    }, inicial);

    static string[] Passar(AnimadorDeQuadros a, float dt) { var s = new List<string>(); a.Avancar(dt, s); return s.ToArray(); }

    [TestCase(10)] [TestCase(30)] [TestCase(50)] [TestCase(144)]
    public void VelocidadeNaoMudaComOFps(int hz)
    {
        AnimadorDeQuadros a = Novo("correr");
        int passos = 0;
        for (int i = 0; i < hz * 48; i++) passos += Passar(a, 1f / hz).Length;
        Assert.That(passos, Is.EqualTo(200).Within(1), "passos em 48 s de corrida"); // 100 voltas de 0,48 s
    }

    [Test]
    public void QuadroLentoNaoPulaEvento() => Assert.That(Passar(Agindo("golpe"), 0.45f), Is.EqualTo(new[] { "voz", "liga", "desliga", "fim:golpe" }), "eventos de um quadro lento");

    static AnimadorDeQuadros Agindo(string acao) { AnimadorDeQuadros a = Novo(); a.Agir(acao); return a; }

    [Test]
    public void OEventoCaiNoPassoCerto()
    {
        AnimadorDeQuadros a = Agindo("golpe");
        var quando = new List<string>();
        for (int i = 1; i <= 25; i++) quando.AddRange(Passar(a, 0.02f).Select(e => $"{e}@{i}")); // 50 Hz, o padrão do FixedUpdate
        Assert.That(quando, Is.EqualTo(new[] { "voz@1", "liga@5", "desliga@8", "fim:golpe@18" }), "passo de cada evento");
    }

    [Test]
    public void QuemVoltouDoFundoNaoOuveUmaRajada() => Assert.That(Passar(Novo("correr"), 60f).Length, Is.LessThanOrEqualTo(4), "passos de uma vez só");

    [Test]
    public void NemQuemVoltouNoMeioDoGolpe()
    {
        AnimadorDeQuadros a = Novo("correr");
        a.Agir("golpe");
        Assert.That(Passar(a, 60f).Length, Is.LessThanOrEqualTo(8), "passos depois do golpe"); // 4 avisos do golpe e uma volta de passos
    }

    [Test]
    public void ORitmoAceleraSoAPassada()
    {
        AnimadorDeQuadros a = Novo();
        a.Base("correr", 2f); Passar(a, 0.08f);
        Assert.That(a.Quadro, Is.EqualTo(2), "o ritmo não acelera a passada");
        a.Agir("golpe"); Passar(a, 0.1f);
        Assert.That(a.Quadro, Is.EqualTo(1), "o golpe herdou o ritmo da corrida");
    }

    [Test]
    public void OPivoFicaNoPe()
    {
        Vector2 p = CorteDeFolha.Pivo(new Vector2Int(40, 25), new Vector2(10, 20));
        Assert.That((p.x, p.y), Is.EqualTo((0.25f, 0.2f)).Within(1e-5f), "o pivô não caiu no pé");
    }

    [Test]
    public void PrioridadeEVolta()
    {
        AnimadorDeQuadros a = Novo();
        a.Base("correr"); Passar(a, 0.1f); a.Base("correr");
        Assert.That(a.Quadro, Is.EqualTo(1), "pedir a mesma animação de novo recomeçou do zero");
        Assert.That(a.Agir("golpe") && !a.Agir("golpe"), "apertar de novo recomeçou o golpe");
        a.Base("parado");
        Assert.That(a.Atual.nome, Is.EqualTo("golpe"), "a base cortou o golpe");
        Passar(a, 0f); a.Agir("dano");
        Assert.That(Passar(a, 0.01f), Is.EqualTo(new[] { "fim:golpe" }), "o dano cortou o golpe sem avisar o fim");
        Assert.That(a.Agir("golpe"), Is.False, "o golpe cortou o dano");
        Assert.That(Passar(a, 0.15f), Is.EqualTo(new[] { "fim:dano" }), "fim do dano");
        Assert.That(a.Atual.nome, Is.EqualTo("parado"), "a ação não voltou para a base atual");
    }

    [TestCase("morte", "fim:morte")] [TestCase("pular", "")]
    public void PoseFinalSegura(string nome, string fim)
    {
        AnimadorDeQuadros a = Novo();
        if (nome == "morte") a.Agir(nome); else a.Base(nome);
        Assert.That(string.Join(",", Passar(a, 5f)), Is.EqualTo(fim), "aviso de fim da pose que segura");
        Assert.That(Passar(a, 5f), Is.Empty, "a pose que segura avisou o fim duas vezes");
        Assert.That((a.Atual.nome, a.Quadro), Is.EqualTo((nome, 1)), "não ficou no último quadro");
    }

    [Test]
    public void QuadroSemDuracaoFalhaNaHora() => Assert.Throws<ArgumentException>(() => new AnimadorDeQuadros(new[] { new Clipe { nome = "correr", ms = new[] { 80, 0 } } }, "correr"), "quadro de 0 ms passou");

    [Test]
    public void AGradeComecaPeloAlto()
    {
        Rect[] r = CorteDeFolha.Grade(4 + 3 * 32 + 2 * 2, 4 + 2 * 24 + 2, new Vector2Int(32, 24), 2, 2);
        Assert.That(r.Length, Is.EqualTo(6), "quantidade de quadros");
        Assert.That((r[1].x, r[1].y), Is.EqualTo((36f, 28f)), "a primeira linha não é a de cima"); // 54 de altura: 54 - 2 - 24
        Assert.That((r[3].x, r[3].y), Is.EqualTo((2f, 2f)), "a segunda linha não é a de baixo");
        Assert.Throws<ArgumentException>(() => CorteDeFolha.Grade(100, 24, new Vector2Int(32, 24)), "folha que não fecha passou calada");
    }
}
