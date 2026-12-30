using System;
using System.Collections.Generic;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
public class CameraTestes
{
    // Arranca até 64 m/s (230 km/h), faz uma curva de 240 graus que cruza o 360, e freia. Devolve o que a câmera fez, e onde ela estava a cada segundo.
    static (float min, float max, float aos16, float atraso, float erroMira, float altura, int aFrente, List<Vector3> onde) Correr(int fps)
    {
        var cam = new Perseguicao(); float dt = 1f / fps, rumo = 200f, min = 99f, max = 0f, aos16 = 0f, atraso = 0f, erroMira = 0f; int aFrente = 0;
        Vector3 carro = Vector3.zero, mira = Vector3.zero; var onde = new List<Vector3>();
        cam.Iniciar(rumo);
        for (int i = 0; i < fps * 20; i++)
        {
            float t = i * dt, v = t < 8f ? t * 8f : t < 16f ? 64f : Mathf.Max(0f, 64f - (t - 16f) * 20f);
            if (t > 10f && t < 13f) rumo += 1.4f * Mathf.Rad2Deg * dt;
            float graus = Mathf.Repeat(rumo, 360f); // de 0 a 360, como em transform.eulerAngles
            Vector3 frente = Quaternion.Euler(0f, graus, 0f) * Vector3.forward, vel = frente * v;
            carro += vel * dt;
            cam.Passo(carro, graus, vel, dt);
            Vector3 atras = cam.Posicao - carro; float altura = atras.y; atras.y = 0f;
            min = Mathf.Min(min, atras.magnitude); max = Mathf.Max(max, atras.magnitude);
            atraso = Mathf.Max(atraso, Vector3.Angle(frente, -atras));
            if (Vector3.Dot(-atras, frente) < 5f || Mathf.Abs(altura - 2.2f) > 1e-3f) aFrente++;
            if (i == fps * 2) aos16 = atras.magnitude;
            if (i == Mathf.RoundToInt(fps * 14f)) mira = cam.Mira;
            if (i == Mathf.RoundToInt(fps * 14.4f)) erroMira = (carro - mira).magnitude;
            if ((i + 1) % fps == 0) onde.Add(cam.Posicao - carro);
        }
        return (min, max, aos16, atraso, erroMira, cam.Posicao.y, aFrente, onde);
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)] [TestCase(240)]
    public void AtrasDoVeiculoADistanciaFicaNaFaixa(int fps)
    {
        var r = Correr(fps);
        Assert.That(r.min, Is.GreaterThan(5.99f), "menor distância até o carro, de 0 a 230 km/h");
        Assert.That(r.max, Is.InRange(7.45f, 7.51f), "maior distância até o carro, de 0 a 230 km/h");
        Assert.That(r.aos16, Is.InRange(6.2f, 6.4f), "distância até o carro a 16 m/s");
        Assert.That(r.aFrente, Is.Zero, "quadros em que a câmera não ficou atrás e acima do carro");
        Assert.That(r.atraso, Is.InRange(18f, 21f), "graus que a câmera abre na curva, sem dar a volta ao cruzar 360");
        Assert.That(r.erroMira, Is.LessThan(1f), "metros entre a mira e onde o carro está 0,4 s depois");
    }

    [TestCase(30)] [TestCase(144)]
    public void AtrasDoVeiculoADependenciaDoFps(int fps)
    {
        List<Vector3> a = Correr(fps).onde, b = Correr(60).onde;
        for (int s = 0; s < 20; s++) Assert.That((a[s] - b[s]).magnitude, Is.LessThan(0.15f), "metros de diferença para 60 quadros por segundo");
    }

    [Test]
    public void ACruzar360VaiPeloLadoCurto()
    {
        var cam = new Perseguicao(); Vector3 frente = Quaternion.Euler(0f, 10f, 0f) * Vector3.forward; float maior = 0f;
        cam.Iniciar(350f);
        for (int i = 0; i < 90; i++) { cam.Passo(Vector3.zero, 10f, Vector3.zero, 1f / 60f); Vector3 olhar = -cam.Posicao; olhar.y = 0f; maior = Mathf.Max(maior, Vector3.Angle(olhar, frente)); }
        Assert.That(maior, Is.LessThan(20.1f), "o veículo foi de 350 para 10 graus, e a câmera deu a volta inteira");
    }

    [Test]
    public void AtrasDoVeiculoNaCurvaENaBatida()
    {
        var cam = new Perseguicao(); float graus = 0f, dt = 1f / 60f;
        cam.Iniciar(0f);
        for (int i = 0; i < 300; i++) { graus += 0.8f * Mathf.Rad2Deg * dt; cam.Passo(Vector3.zero, graus, Vector3.zero, dt); }
        Vector3 paraOCarro = -cam.Posicao; paraOCarro.y = 0f;
        Assert.That(Vector3.Angle(Quaternion.Euler(0f, graus, 0f) * Vector3.forward, paraOCarro), Is.EqualTo(11.1f).Within(0.3f), "graus que a câmera abre em curva de 0,8 rad/s");
        for (int i = 0; i < 300; i++) cam.Passo(Vector3.zero, graus, Vector3.forward * 200f, dt);
        Assert.That(cam.Recuo, Is.EqualTo(7.5f).Within(0.01f), "recuo muito acima da velocidade máxima");
        float antes = cam.Recuo, pulo = 0f;
        for (int i = 0; i < 60; i++) { cam.Passo(Vector3.zero, graus, Vector3.zero, dt); pulo = Mathf.Max(pulo, antes - cam.Recuo); antes = cam.Recuo; }
        Assert.That(pulo, Is.LessThan(0.075f), "metros que a câmera pula em um quadro, na batida");
        Assert.That(antes, Is.EqualTo(6f).Within(0.02f), "recuo 1 s depois da batida");
        Vector3 onde = cam.Posicao;
        for (int i = 0; i < 5; i++) cam.Passo(Vector3.zero, graus, Vector3.zero, 0f); // Time.timeScale em 0
        Assert.That((cam.Posicao - onde).magnitude, Is.LessThan(1e-4f), "com o jogo pausado, a câmera andou");
    }

    [TestCase(30f, 25f, 0f, 15f)] [TestCase(-30f, 25f, 0f, -15f)] [TestCase(350f, 25f, 20f, 5f)] [TestCase(30f, 0f, 0f, 30f)] [TestCase(30f, 12f, 200f, 30f)]
    public void NaDerrapagemElaFicaEntreOBicoEOCaminho(float bico, float rapidez, float vai, float esperado)
    {
        var cam = new Perseguicao(); cam.Iniciar(bico);
        for (int i = 0; i < 180; i++) cam.Passo(Vector3.zero, bico, Quaternion.Euler(0f, vai, 0f) * Vector3.forward * rapidez, 1f / 60f);
        float onde = Mathf.Atan2(-cam.Posicao.x, -cam.Posicao.z) * Mathf.Rad2Deg;
        Assert.That(Mathf.DeltaAngle(onde, esperado), Is.EqualTo(0f).Within(0.1f), "graus da câmera na derrapagem, parado e de ré");
    }

    // Raspada no muro a 30 graus e batida de frente, a 25 m/s: a velocidade muda em um quadro, e a câmera não vira de uma vez.
    [TestCase(21.7f, 0f)] [TestCase(0f, 0f)]
    public void NaBatidaACameraNaoViraDeUmaVez(float paraFrente, float paraOLado)
    {
        var cam = new Perseguicao(); Vector3 antes = Vector3.zero, vai = Quaternion.Euler(0f, 30f, 0f) * Vector3.forward * 25f; float pior = 0f;
        cam.Iniciar(30f);
        for (int i = 0; i < 120; i++)
        {
            cam.Passo(Vector3.zero, 30f, i < 60 ? vai : new Vector3(paraOLado, 0f, paraFrente), 1f / 60f);
            Vector3 olha = cam.Mira - cam.Posicao; if (i > 0) pior = Mathf.Max(pior, Vector3.Angle(antes, olha)); antes = olha;
        }
        Assert.That(pior, Is.LessThan(3f), "graus que a câmera vira em um quadro, na batida");
        Assert.That(cam.Mira.magnitude, Is.EqualTo(paraFrente * 0.4f).Within(0.01f), "1 s depois da batida, a mira não chegou à velocidade nova");
    }

    // Física a 50 passos por segundo, curva com 10 m/s² para o lado a 20 m/s, e o transform interpolado como a Unity faz.
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void AMiraNaoAndaEmDegraus(int fps)
    {
        const float h = 0.02f; float dt = 1f / fps, fixo = 0f, passo = 10f / 20f * Mathf.Rad2Deg * h, g0 = 0f, g1 = 0f, antes = 0f, giroAntes = 0f, degrau = 0f;
        Vector3 p0 = Vector3.zero, p1 = Vector3.zero, v = Vector3.forward * 20f; var vel = new VelocidadeNoQuadro(); var cam = new Perseguicao();
        cam.Iniciar(0f); vel.Fisica(v); vel.Fisica(v);
        for (int i = 1; i < fps * 4; i++)
        {
            float t = i * dt;
            while (fixo + h <= t) { fixo += h; p0 = p1; g0 = g1; g1 += passo; v = Quaternion.Euler(0f, g1, 0f) * Vector3.forward * 20f; p1 += v * h; vel.Fisica(v); }
            float a = (t - fixo) / h;
            cam.Passo(Vector3.Lerp(p0, p1, a), Mathf.Lerp(g0, g1, a), vel.Em(t, fixo, h), dt);
            Vector3 d = cam.Mira - cam.Posicao; float olhar = Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, giro = olhar - antes;
            if (i > fps) degrau = Mathf.Max(degrau, Mathf.Abs(giro - giroAntes));
            antes = olhar; giroAntes = giro;
        }
        Assert.That(degrau, Is.LessThan(0.01f), "graus de tranco na mira, de um quadro para o outro");
    }

    [TestCase(0f, 60f)] [TestCase(32f, 66.36f)] [TestCase(64f, 78f)] [TestCase(99f, 78f)]
    public void OCampoDeVisaoAbreComAVelocidade(float v, float fov)
    {
        var cam = new Perseguicao();
        cam.Iniciar(0f);
        cam.Passo(Vector3.zero, 0f, new Vector3(0f, -30f, v), 1f / 60f); // cair não é correr
        Assert.That(cam.Fov, Is.EqualTo(fov).Within(0.02f), "campo de visão pela velocidade");
        Assert.That(cam.Mira.y, Is.Zero, "a queda balançou a mira");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void AParedeEncurtaNaHoraEAVoltaEhLenta(int fps)
    {
        var braco = new Braco(); float dt = 1f / fps;
        Assert.That(braco.Passo(6f, Mathf.Infinity, dt), Is.EqualTo(6f), "sem parede, a distância mudou");
        Assert.That(braco.Passo(6f, 2f, dt), Is.EqualTo(2f).Within(1e-4f), "distância no quadro em que a parede entrou");
        Assert.That(braco.Passo(6f, 1f, dt), Is.EqualTo(1f).Within(1e-4f), "distância com a parede mais perto");
        float antes = 1f, pulo = 0f, d = 0f;
        for (int i = 0; i < fps; i++) { d = braco.Passo(6f, Mathf.Infinity, dt); pulo = Mathf.Max(pulo, (d - antes) * fps); antes = d; }
        Assert.That(pulo, Is.LessThan(11f), "m/s com que a câmera volta quando a parede sai");
        Assert.That(d, Is.GreaterThan(5.75f), "distância 1 s depois de a parede sair");
        for (int i = 0; i < fps * 3; i++) braco.Passo(6f, Mathf.Infinity, dt);
        Assert.That(braco.Passo(7f, Mathf.Infinity, dt), Is.EqualTo(7f).Within(0.01f), "sem parede, o braço atrasou o recuo da mola");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void TerceiraPessoaFicaUmPoucoParaTras(int fps)
    {
        var o = new Orbita(); float dt = 1f / fps; Vector3 pe = Vector3.zero;
        o.Iniciar(pe, 0f, 0f);
        Assert.That((o.Posicao - new Vector3(0f, 1.5f, -4f)).magnitude, Is.LessThan(1e-4f), "a câmera não começou atrás do personagem");
        Vector3 rumo = Quaternion.Euler(0f, 45f, 0f) * Vector3.forward; // na diagonal: a mola de X e a de Z são duas
        for (int i = 0; i < fps * 3; i++) { pe += rumo * (6f * dt); o.Passo(pe, true, dt); }
        Assert.That(o.Centro.y, Is.EqualTo(1.5f).Within(1e-4f), "andando, a câmera saiu da altura da cabeça");
        Vector3 falta = pe + Vector3.up * 1.5f - o.Centro;
        Assert.That(falta.magnitude, Is.EqualTo(0.87f).Within(0.08f), "metros que a câmera fica para trás a 6 m/s");
        Assert.That(Vector3.Angle(falta, rumo), Is.LessThan(0.1f), "andando na diagonal, a câmera foi para o lado");
        for (int i = 0; i < fps * 3; i++) o.Passo(pe, true, dt);
        o.Girar(new Vector2(0f, 45f));
        Assert.That((o.Posicao - o.Centro - new Vector3(0f, 2.8284f, -2.8284f)).magnitude, Is.LessThan(1e-3f), "olhando de cima, a câmera não subiu");
        Vector3 onde = o.Posicao; o.Passo(pe, true, dt);
        Assert.That((o.Posicao - onde).magnitude, Is.LessThan(1e-5f), "parado, a câmera se mexe");
    }

    // Um segundo de mouse a 600 px/s, e um segundo de analógico no fim do curso.
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void OGiroNaoDependeDoFps(int fps)
    {
        var olhar = new Olhar(); float dt = 1f / fps; var mouse = new Orbita(); var analogico = new Orbita();
        mouse.Iniciar(Vector3.zero, 0f, 0f); analogico.Iniciar(Vector3.zero, 0f, 0f);
        for (int i = 0; i < fps; i++) { mouse.Girar(olhar.Graus(new Vector2(600f * dt, 0f), true, dt)); analogico.Girar(olhar.Graus(new Vector2(0.5f, 0f), false, dt)); }
        Assert.That(mouse.Giro, Is.EqualTo(60f).Within(0.05f), "graus que 600 px de mouse giram");
        Assert.That(analogico.Giro, Is.EqualTo(90f).Within(0.05f), "graus que meio analógico gira em 1 s");
        olhar.sensibilidade = 2f; olhar.inverterX = true; mouse.Iniciar(Vector3.zero, 0f, 0f);
        for (int i = 0; i < fps; i++) mouse.Girar(olhar.Graus(new Vector2(600f * dt, 0f), true, dt));
        Assert.That(mouse.Giro, Is.EqualTo(240f).Within(0.1f), "com sensibilidade 2 e o eixo X invertido, 600 px giram 120 graus para o outro lado");
    }

    [Test]
    public void OlharParaCimaTemLimiteEInverte()
    {
        var olhar = new Olhar(); var o = new Orbita();
        o.Iniciar(Vector3.zero, 0f);
        o.Girar(olhar.Graus(new Vector2(0f, 9999f), true, 0.02f));
        Assert.That(o.Inclinacao, Is.EqualTo(-30f), "mouse para cima deveria olhar para cima, até o limite");
        olhar.inverterY = true;
        o.Girar(olhar.Graus(new Vector2(0f, 9999f), true, 0.02f));
        Assert.That(o.Inclinacao, Is.EqualTo(70f), "a opção de inverter não inverteu");
        Assert.That((o.Rotacao * Vector3.forward).y, Is.LessThan(-0.9f), "inclinação positiva deveria olhar para baixo");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void AAlturaEsperaOPouso(int fps)
    {
        var a = new AlturaDePouso(); float dt = 1f / fps;
        a.Iniciar(0f);
        for (int i = 0; i < fps * 0.64f; i++) { float t = i * dt / 0.64f; a.Passo(2.2f * 4f * t * (1f - t), false, dt); }
        Assert.That(a.Valor, Is.Zero, "a câmera subiu com o pulo");
        for (int i = 0; i < fps; i++) a.Passo(2f, true, dt);
        Assert.That(a.Valor, Is.InRange(1.9f, 2f), "altura 1 s depois de pousar 2 m acima");
        a.Passo(9f, false, dt);
        for (int i = 0; i < fps; i++) a.Passo(9f, false, dt);
        Assert.That(a.Valor, Is.InRange(5.8f, 6.01f), "quem sobe sem pousar saiu da tela");
        a.Iniciar(0f); float y = 0f;
        for (int i = 0; i < fps; i++) { y -= 22f * dt; a.Passo(y, false, dt); }
        Assert.That(a.Valor - y, Is.LessThan(2.5f), "metros que a câmera fica para trás em queda de 22 m/s");
    }

    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void DeLadoComOsNumerosDaSkill(int fps)
    {
        var cam = new SeguirDeLado(); float dt = 1f / fps; var eu = new Vector2(0f, 0f);
        cam.Iniciar(eu);
        eu.x = 0.3f;
        for (int i = 0; i < fps; i++) cam.Passo(eu, 0f, true, dt);
        Assert.That(cam.Posicao.x, Is.Zero, "a câmera andou com o jogador dentro da zona morta");
        foreach (float lado in new[] { 1f, -1f })
        {
            for (int i = 0; i < fps * 3; i++) { eu.x += 6f * lado * dt; cam.Passo(eu, 6f * lado, true, dt); }
            Assert.That((cam.Posicao.x - eu.x) * lado, Is.EqualTo(2.31f).Within(0.12f), "unidades que a câmera vai à frente do jogador");
            Assert.That((cam.Posicao.x - eu.x) * lado / cam.tela, Is.InRange(0.10f, 0.15f), "fração da tela que a câmera mostra a mais à frente");
        }
        eu.y = 2f;
        for (int i = 0; i < fps * 2; i++) cam.Passo(eu, 0f, true, dt);
        Assert.That(cam.Posicao.y, Is.EqualTo(2f).Within(0.02f), "o jogador pousou 2 unidades acima, e a câmera não subiu");
        // Outra unidade: tela de 480 px e 220 px/s. E um arranque de 660 px/s, que não pode olhar mais à frente do que o limite.
        var foguete = new SeguirDeLado { tela = 480f, velocidadeMaxima = 220f }; foguete.Iniciar(Vector2.zero); Vector2 onde = Vector2.zero;
        foreach (float v in new[] { 220f, 660f })
        {
            for (int i = 0; i < fps * 3; i++) { onde.x += v * dt; foguete.Passo(onde, v, true, dt); }
            Assert.That(foguete.Posicao.x - onde.x, Is.EqualTo(62.4f).Within(v * dt * 0.6f), "a antecipação passou do limite");
        }
        cam.Passo(eu + new Vector2(80f, 0f), 0f, true, dt);
        Assert.That(cam.Posicao.x, Is.EqualTo(eu.x + 80f).Within(1e-3f), "o teleporte de 80 unidades deslizou em vez de cortar");
    }
}
