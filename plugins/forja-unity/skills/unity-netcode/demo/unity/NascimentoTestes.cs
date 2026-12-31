using System;
using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

// Vida, morte e ponto de nascimento, como o servidor calcula.
public class NascimentoTestes
{
    [Test]
    public void DoisTirosNoMesmoQuadroContamUmaMorte()
    {
        var v = new VidaNoServidor(0);
        Assert.That(v.Ferir(60, 5), Is.False, "morreu antes da hora");
        Assert.That(v.Ferir(60, 5), Is.True, "o golpe final não matou");
        Assert.That(v.Ferir(60, 5), Is.False, "o segundo tiro contou outra morte");
        Assert.That(v.Atual, Is.EqualTo(0), "a vida passou de zero");
    }

    [Test]
    public void RenasceEmTresSegundosENasceProtegido()
    {
        foreach (int porSegundo in new[] { 20, 50, 144 })
        {
            var v = new VidaNoServidor(0);
            v.Ferir(100, 10);
            int q = porSegundo * 10;
            while (!v.HoraDeRenascer((double)q / porSegundo) && q < porSegundo * 20) { v.Ferir(100, (double)q / porSegundo); q++; }
            Assert.That((double)q / porSegundo, Is.EqualTo(13).Within(1.0 / porSegundo), "renasce 3 s depois de morrer, mesmo se atirarem no corpo");
            v.Encher(13);
            Assert.That(v.Atual, Is.EqualTo(100), "voltou sem vida");
            v.Ferir(100, 14.9); Assert.That(v.Atual, Is.EqualTo(100), "morreu de novo ao nascer");
            v.Ferir(30, 15.1); Assert.That(v.Atual, Is.EqualTo(70), "a proteção não acabou em 2 s");
        }
    }

    [Test]
    public void DanoNegativoNaoCura()
    {
        var v = new VidaNoServidor(0);
        v.Ferir(50, 5); v.Ferir(-500, 5);
        Assert.That(v.Atual, Is.EqualTo(50), "dano negativo virou cura");
    }

    [Test]
    public void QuatroJogadoresNascemEmQuatroPontos()
    {
        var pontos = new List<Vector3>(); for (int i = 0; i < 4; i++) pontos.Add(new Vector3(i * 3f, 0f, 0f));
        var sorte = new System.Random(7);
        for (int vez = 0; vez < 200; vez++) // a fase nova começa com todos ainda na posição da velha, às vezes em cima de um ponto
        {
            var jogadores = new Vector3[4];
            for (int j = 0; j < 4; j++) jogadores[j] = sorte.Next(2) == 0 ? pontos[sorte.Next(4)] : new Vector3(sorte.Next(-50, 50), 0f, sorte.Next(-50, 50));
            for (int j = 0; j < 4; j++)
            {
                var outros = new List<Vector3>(jogadores); outros.RemoveAt(j);
                jogadores[j] = Nascimento.Escolher(pontos, outros);
            }
            Assert.That(new HashSet<Vector3>(jogadores).Count, Is.EqualTo(4), "dois jogadores nasceram no mesmo ponto");
        }
    }

    [Test]
    public void RenasceLongeDosOutros()
    {
        var pontos = new[] { new Vector3(0f, 0f, 0f), new Vector3(40f, 0f, 0f), new Vector3(20f, 0f, 0f) };
        Assert.That(Nascimento.Escolher(pontos, new[] { new Vector3(5f, 0f, 0f), new Vector3(18f, 0f, 0f) }).x, Is.EqualTo(40f), "renasceu ao lado de quem matou");
        Assert.That(Nascimento.Escolher(pontos, Array.Empty<Vector3>()).x, Is.EqualTo(0f), "sozinho na partida, não achou onde nascer");
    }
}
