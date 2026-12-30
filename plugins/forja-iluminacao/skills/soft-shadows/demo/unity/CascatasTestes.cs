using System;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (Assets/Tests/Editor com um .asmdef de teste).
public class CascatasTestes
{
    const float Tela = 16f / 9f;

    // A menor esfera em volta da fatia, por força bruta: testa centros ao longo do eixo da câmera e mede até os oito cantos.
    static float DiametroPorBusca(float perto, float longe, float fov, float aspecto)
    {
        double y = Math.Tan(fov * Math.PI / 360.0), menor = double.MaxValue;
        for (int i = 0; i <= 40000; i++)
        {
            double centro = perto + (longe - perto) * 2.0 * i / 40000, maior = 0;
            foreach (double z in new double[] { perto, longe })
                foreach (int sx in new[] { -1, 1 })
                    foreach (int sy in new[] { -1, 1 })
                        maior = Math.Max(maior, Math.Sqrt(Math.Pow(sx * z * y * aspecto, 2) + Math.Pow(sy * z * y, 2) + Math.Pow(z - centro, 2)));
            menor = Math.Min(menor, maior);
        }
        return (float)(2.0 * menor);
    }

    [TestCase(36f, 2048, 1.8f)] [TestCase(500f, 2048, 24f)] [TestCase(20f, 1024, 2f)] [TestCase(25f, 1024, 2.4f)]
    public void TexelDaTabelaDaSkill(float cobertura, int lado, float cm) =>
        Assert.That(Cascatas.Texel(cobertura, lado) * 100f, Is.EqualTo(cm).Within(cm * 0.03f), "tamanho do texel em cm");

    [TestCase(1, 2048)] [TestCase(2, 1024)] [TestCase(3, 1024)] [TestCase(4, 1024)]
    public void AsCascatasRepartemOMapa(int cascatas, int esperado) =>
        Assert.That(Cascatas.Lado(2048, cascatas), Is.EqualTo(esperado), "lado do mapa de cada cascata");

    [TestCase(0.3f, 8f, 60f, Tela)] [TestCase(8f, 17f, 60f, Tela)] [TestCase(37f, 80f, 60f, Tela)]
    [TestCase(0.3f, 18f, 60f, 9f / 19.5f)] [TestCase(10f, 25f, 35f, Tela)] [TestCase(20f, 25f, 30f, 1f)]
    public void ACoberturaEAMenorEsferaEmVoltaDaFatia(float perto, float longe, float fov, float aspecto)
    {
        float esperado = DiametroPorBusca(perto, longe, fov, aspecto);
        Assert.That(Cascatas.Cobertura(perto, longe, fov, aspecto), Is.EqualTo(esperado).Within(esperado * 0.001f), "largura coberta pela cascata");
    }

    [TestCase(0.018f, 1024, 60f, Tela)] [TestCase(0.024f, 1024, 60f, 9f / 19.5f)] [TestCase(0.02f, 2048, 25f, 1f)]
    public void APrimeiraCascataAcabaOndeOTexelPedidoAcaba(float texel, int lado, float fov, float aspecto)
    {
        float ate = Cascatas.AlcanceDe(texel, lado, fov, aspecto);
        Assert.That(Cascatas.Texel(Cascatas.Cobertura(0f, ate, fov, aspecto), lado), Is.EqualTo(texel).Within(texel * 0.001f), "texel na primeira cascata");
    }

    [TestCase(2)] [TestCase(3)] [TestCase(4)]
    public void OTexelCresceIgualDeUmaCascataParaAOutra(int cascatas)
    {
        float[] fim = Cascatas.Divisoes(7.8f, 80f, cascatas);
        Assert.That(fim.Length, Is.EqualTo(cascatas - 1), "quantidade de divisões");
        Assert.That(fim[0], Is.EqualTo(7.8f).Within(0.001f), "a primeira cascata mudou de tamanho");
        for (int i = 0; i < fim.Length; i++)
        {
            float seguinte = i + 1 < fim.Length ? fim[i + 1] : 80f;
            Assert.That(seguinte / fim[i], Is.EqualTo(Mathf.Pow(80f / 7.8f, 1f / (cascatas - 1))).Within(0.001f), "o salto entre cascatas não é igual");
        }
    }

    // Os números da tabela de references/unity.md: câmera de 60 graus em 16:9, near de 0,3 m e mapa de 2048.
    static void ConferirTabela(float[] fim, float[] cm)
    {
        float perto = 0.3f;
        for (int i = 0; i < fim.Length; i++)
        {
            float texel = Cascatas.Texel(Cascatas.Cobertura(perto, fim[i], 60f, Tela), Cascatas.Lado(2048, fim.Length)) * 100f;
            Assert.That(texel, Is.EqualTo(cm[i]).Within(cm[i] * 0.02f), "texel da tabela, em cm");
            perto = fim[i];
        }
    }

    [Test]
    public void ATabelaDaReferenciaSaiDestaConta()
    {
        ConferirTabela(new[] { 50f }, new[] { 5.8f });
        ConferirTabela(new[] { 0.067f * 50f, 0.2f * 50f, 0.467f * 50f, 50f }, new[] { 0.77f, 2.3f, 5.4f, 11.5f }); // as divisões padrão da URP
        ConferirTabela(new[] { 0.067f * 400f, 0.2f * 400f, 0.467f * 400f, 400f }, new[] { 6.2f, 18.4f, 43f, 92f });
        float[] fim = Cascatas.Divisoes(Cascatas.AlcanceDe(0.018f, 1024, 60f, Tela), 80f, 4);
        Assert.That(fim, Is.EqualTo(new[] { 7.8f, 17f, 36.9f }).Within(0.1f), "fim das cascatas, em metros");
        ConferirTabela(new[] { fim[0], fim[1], fim[2], 80f }, new[] { 1.8f, 3.9f, 8.5f, 18.4f });
    }

    [TestCase(0.018f, 1024, Tela, 7.8f)] [TestCase(0.018f, 2048, Tela, 15.7f)] [TestCase(0.02f, 1024, Tela, 8.7f)]
    [TestCase(0.024f, 1024, 19.5f / 9f, 8.9f)] [TestCase(0.024f, 1024, 9f / 19.5f, 17.5f)]
    public void AteOndeVaiCadaPontoDePartida(float texel, int lado, float aspecto, float metros) =>
        Assert.That(Cascatas.AlcanceDe(texel, lado, 60f, aspecto), Is.EqualTo(metros).Within(0.06f), "fim da primeira cascata em metros");

    [TestCase(1.5f)] [TestCase(2.5f)] [TestCase(3.5f)]
    public void ONormalBiasSegueARegraDaSkill(float raio)
    {
        const float texel = 0.018f;
        float metros = Cascatas.NormalBias(raio) * texel * raio; // a conta que a URP faz com o valor do Inspector
        Assert.That(metros, Is.EqualTo((raio + 1f) * texel).Within(1e-5f), "Normal Bias fora da regra (raio + 1) x texel");
    }
}
