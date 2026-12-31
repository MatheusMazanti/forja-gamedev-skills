using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode, com Corrida.cs no projeto.
public class CorridaTestes
{
    static Vector3 Para(float graus) => Quaternion.Euler(0f, graus, 0f) * Vector3.forward * 7f;

    // Segundos até a velocidade ir de uma à outra.
    static float Levar(Corrida c, Vector3 de, Vector3 ate, int hz)
    {
        int n = 0;
        for (; de != ate && n < 9999; n++) de = c.Passo(de, ate, 1f / hz);
        return (float)n / hz;
    }

    [TestCase(30)] [TestCase(60)] [TestCase(240)]
    public void ArrancarVirarEPararTemCadaUmOSeuTempo(int hz)
    {
        var c = new Corrida(); float folga = 1.01f / hz;
        Assert.That(Levar(c, Vector3.zero, Para(0f), hz), Is.EqualTo(0.10f).Within(folga), "tempo de arrancada");
        Assert.That(Levar(c, Para(0f), Para(180f), hz), Is.EqualTo(0.08f).Within(folga), "tempo de virada");
        Assert.That(Levar(c, Para(0f), Vector3.zero, hz), Is.EqualTo(0.08f).Within(folga), "tempo de parada");
        for (int graus = 0; graus <= 360; graus += 5) Assert.That(Levar(c, Para(0f), Para(graus), hz), Is.LessThan(0.08f + folga), "virar para um lado qualquer demora mais que dar meia-volta");
    }

    [Test]
    public void ArrancarDepoisDeVirarVoltaAoTempoDaArrancada()
    {
        var c = new Corrida(); Vector3 v = Para(0f);
        for (int i = 0; i < 4; i++) v = c.Passo(v, Para(180f), 1f / 240f); // virada interrompida no meio
        Levar(c, v, Vector3.zero, 240);
        Assert.That(Levar(c, Vector3.zero, Para(0f), 240), Is.EqualTo(0.10f).Within(0.005f), "arrancada depois de uma virada");
        Assert.That(Levar(c, Para(180f) * 1e-5f, Para(0f), 240), Is.EqualTo(0.10f).Within(0.005f), "parado, o resto da conta da física contou como virada");
    }

    // Chão sem atrito: o contato só tira a parte da velocidade que entra nele. A 50 passos por segundo, um passo de cada vez.
    [Test]
    public void EmRampaNaoSaiDoChaoNemEscorrega([Values(-38, -30, -15, 0, 15, 30, 38)] int graus, [Values(-1f, 0f, 1f)] float lado)
    {
        var c = new Corrida(); Vector2 normal = Quaternion.Euler(0f, 0f, graus) * Vector3.up, rampa = Quaternion.Euler(0f, 0f, graus) * Vector3.right, corpo = Vector2.zero, onde = Vector2.zero;
        for (int i = 0; i < 100; i++)
        {
            Vector2 v = Corrida.NoChao(normal, c.Passo(Vector3.right * Vector2.Dot(corpo, Corrida.Rumo(normal)), Vector3.right * (lado * 7f), 0.02f).x);
            Assert.That(Vector2.Dot(v, normal), Is.LessThan(0f), "na rampa, o personagem saiu do chão");
            corpo = v - normal * Vector2.Dot(v, normal);
            onde += corpo * 0.02f;
        }
        if (lado == 0f) Assert.That(onde.magnitude, Is.LessThan(0.001f), "parado na rampa, ele escorrega");
        Assert.That(Vector2.Dot(corpo, rampa), Is.EqualTo(lado * 7f).Within(0.01f), "a rampa mudou a velocidade");
    }
}
