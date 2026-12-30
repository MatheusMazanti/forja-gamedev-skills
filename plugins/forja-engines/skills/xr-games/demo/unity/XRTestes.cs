using System;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow).
public class XRTestes
{
    /// O antebraço gira e chega a `pico` m/s em 0,15 s, freia, e o dedo abre `atraso` s depois do pico.
    static float Lance(float hz, float atraso, Quaternion virado, out Vector3 v)
    {
        const float raio = 0.45f, duracao = 0.3f, pico = 6f;
        var memoria = new ArremessoXR();
        for (int i = 0; i / hz <= 0.5f + duracao / 2f + atraso; i++)
        {
            float x = Mathf.Clamp(i / hz - 0.5f, 0f, duracao), a = pico / raio * (x / 2f - duracao / (4f * Mathf.PI) * Mathf.Sin(2f * Mathf.PI * x / duracao));
            memoria.Guardar(i / hz, virado * new Vector3(0f, 1.2f + raio * Mathf.Sin(a), raio * Mathf.Cos(a)), virado * Quaternion.AngleAxis(-a * Mathf.Rad2Deg, Vector3.right));
        }
        memoria.Soltar(out v, out Vector3 w);
        Assert.AreEqual(v.magnitude / raio, w.magnitude, 0.8f, "o giro não acompanhou a velocidade");
        return v.magnitude;
    }

    [Test]
    public void ArremessaIgualEmQualquerTaxa()
    {
        foreach (float hz in new[] { 72f, 90f, 120f })
            foreach (float atraso in new[] { 0.02f, 0.04f, 0.07f })
                Assert.AreEqual(6f, Lance(hz, atraso, Quaternion.identity, out _), 0.3f, $"o arremesso perdeu velocidade a {hz} Hz, com o dedo {atraso} s atrasado");
    }

    [Test]
    public void VelocidadeConstanteSaiExata()
    {
        var m = new ArremessoXR();
        for (int i = 0; i <= 30; i++)
        {
            Quaternion q = Quaternion.AngleAxis(-230f * i / 72f, Vector3.up);
            m.Guardar(i / 72.0, new Vector3(2f, 0f, -3f) * (i / 72f), i % 2 == 0 ? q : new Quaternion(-q.x, -q.y, -q.z, -q.w)); // a mesma rotação, com o sinal trocado
        }
        m.Soltar(out Vector3 v, out Vector3 w);
        Assert.Less((v - new Vector3(2f, 0f, -3f)).magnitude, 1e-3f, $"a velocidade constante saiu errada: {v}");
        Assert.Less((w - new Vector3(0f, -230f * Mathf.Deg2Rad, 0f)).magnitude, 1e-2f, $"o giro foi pelo lado comprido, ou para o lado errado: {w}");
        m.Esquecer();
        m.Soltar(out v, out w);
        Assert.AreEqual(0f, v.magnitude + w.magnitude, 0f, "largou sem amostras e saiu voando");
    }

    [Test]
    public void QuemParouAMaoNaoArremessa()
    {
        var m = new ArremessoXR();
        for (int i = 0; i <= 72; i++) m.Guardar(i / 72.0, Vector3.right * Math.Min(i, 40) / 10f, Quaternion.identity);
        m.Soltar(out Vector3 v, out _);
        Assert.AreEqual(0f, v.magnitude, 1e-4f, "arremessou com a velocidade de antes de parar");
    }

    [Test]
    public void OPainelAbreNaFrenteEUmPoucoAbaixo()
    {
        var olhos = new Vector3(1f, 1.6f, 2f);
        Vector3 p = MedidaXR.NaFrente(olhos, new Vector3(3f, -4f, 0f), 1.5f, 10f) - olhos; // olhando para o chão
        Assert.AreEqual(1.5f, p.magnitude, 1e-4f, "o painel abriu na distância errada");
        Assert.AreEqual(-10f, Mathf.Atan2(p.y, p.x) * Mathf.Rad2Deg, 1e-2f, "o painel não ficou 10 graus abaixo dos olhos");
        Assert.AreEqual(0f, p.z, 1e-5f, "o painel saiu de lado");
    }

    [Test]
    public void TamanhoEmGraus()
    {
        Assert.AreEqual(0.0393f, MedidaXR.EmMetros(1.5f, 1.5f), 1e-4f, "a letra de 1,5 grau a 1,5 m tem 3,9 cm");
        Assert.AreEqual(1.09f, MedidaXR.EmMetros(40f, 1.5f), 5e-3f, "o painel de 40 graus a 1,5 m tem 1,09 m");
        Assert.AreEqual(17f, MedidaXR.EmGraus(MedidaXR.EmMetros(17f, 3f), 3f), 1e-3f, "ida e volta de graus para metros");
        Assert.AreEqual(0.45f, MedidaXR.SubirSentado(1.2f, 1.65f), 1e-5f, "quem joga sentado não subiu até a altura do jogo");
        Assert.AreEqual(0f, MedidaXR.SubirSentado(1.8f, 1.65f), 0f, "afundou quem é mais alto do que o jogo");
    }
}
