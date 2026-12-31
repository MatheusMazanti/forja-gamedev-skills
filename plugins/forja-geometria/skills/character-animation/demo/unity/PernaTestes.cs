using System;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (os .asmdef estão em unity-workflow: o de testes só enxerga código que também tem o dele).
// O boneco é o mesmo do teste de Godot: coxa de 45 cm, canela de 42 cm, clipe feito a 1,5 m/s, com o pé apoiado em metade do ciclo.
public class PernaTestes
{
    const float Coxa = 0.45f, Canela = 0.42f, AlturaDoQuadril = 0.86f, Tornozelo = 0.08f, Ciclo = 0.8f, VelocidadeDoClipe = 1.5f;

    // Pé em relação ao quadril na fase f: x para a frente, y acima do chão.
    static Vector2 PeNoClipe(float f)
    {
        f = Mathf.Repeat(f, 1f);
        float metade = VelocidadeDoClipe * Ciclo * 0.25f;
        return f < 0.5f ? new Vector2(Mathf.Lerp(metade, -metade, f * 2f), 0f)
            : new Vector2(Mathf.Lerp(-metade, metade, Mathf.SmoothStep(0f, 1f, f * 2f - 1f)), 0.12f * Mathf.Sin(Mathf.PI * (f * 2f - 1f)));
    }

    static (float deslize, float folga, float tranco, float quadril, float joelho) Andar(float graus, bool prender, Func<float, float> velocidade, bool passada = true, int hz = 60, PesPresos pes = null)
    {
        pes ??= new PesPresos();
        float dt = 1f / hz, z = 0f, fase = 0f, descidaAntes = 0f, subida = Mathf.Tan(graus * Mathf.Deg2Rad);
        float flutua = 0.25f * (1f / Mathf.Cos(graus * Mathf.Deg2Rad) - 1f); // a cápsula de 25 cm de raio encosta de lado, e a base dela fica acima da rampa
        float deslize = 0f, folga = 0f, tranco = 0f, quadril = 0f, joelho = 9f;
        var inicio = new float?[2]; var antes = new (float coxa, float canela)[2];
        for (int q = 0; q < 6 * hz; q++)
        {
            float v = velocidade(q * dt);
            z += v * dt; fase += dt / Ciclo * (passada ? Mathf.Clamp(v / VelocidadeDoClipe, 0.6f, 1.6f) : 1f);
            float y = z * subida + flutua, descida = 0f;
            var pe = new Vector3[2];
            for (int i = 0; i < 2; i++)
            {
                Vector2 c = PeNoClipe(fase + 0.5f * i);
                Vector3 clipe = new Vector3(0f, y + c.y + Tornozelo, z + c.x), olhar = clipe + pes.Desvio(i);
                pe[i] = prender ? pes.Passo(i, clipe, new Vector3(0f, olhar.z * subida, olhar.z), y, Tornozelo, true, dt) : clipe;
            }
            if (prender) descida = pes.Quadril(dt);
            for (int i = 0; i < 2; i++)
            {
                var raiz = new Vector3(0f, y + AlturaDoQuadril + descida, z);
                var (meio, ponta) = DoisOssos.Resolver(raiz, pe[i], raiz + new Vector3(0f, -0.4f, 2f), Coxa, Canela);
                Vector3 a = meio - raiz, b = ponta - meio;
                float gCoxa = Mathf.Atan2(a.z, -a.y) * Mathf.Rad2Deg, gCanela = Mathf.Atan2(b.z, -b.y) * Mathf.Rad2Deg - gCoxa;
                if (q > hz) tranco = Mathf.Max(tranco, Mathf.Max(Mathf.Abs(gCoxa - antes[i].coxa), Mathf.Abs(gCanela - antes[i].canela)));
                antes[i] = (gCoxa, gCanela);
                float f = Mathf.Repeat(fase + 0.5f * i, 1f);
                if (f < 0.08f || f > 0.42f) { inicio[i] = null; continue; }
                if (q <= hz) continue;
                inicio[i] ??= ponta.z;
                deslize = Mathf.Max(deslize, Mathf.Abs(ponta.z - inicio[i].Value));
                folga = Mathf.Max(folga, Mathf.Abs(ponta.y - ponta.z * subida - Tornozelo));
                joelho = Mathf.Min(joelho, meio.z - (raiz.z + ponta.z) / 2f);
            }
            if (q > hz) quadril = Mathf.Max(quadril, Mathf.Abs(descida - descidaAntes));
            descidaAntes = descida;
        }
        return (deslize, folga, tranco, quadril, joelho);
    }

    [Test]
    public void PresoOPeNaoDeslizaNemComAPassadaErrada() =>
        Assert.That(Andar(0f, true, _ => 1f, passada: false).deslize, Is.LessThan(0.005f), "o pé preso desliza");

    static float Mudando(float t) => 1.5f + 0.5f * Mathf.Sin(t * 4.2f);

    [Test]
    public void SemPassadaOPePatinaEComElaNao()
    {
        Assert.That(Andar(0f, false, _ => 1f, passada: false).deslize, Is.EqualTo(0.133f).Within(0.01f), "sem a passada, o pé deveria patinar 13 cm");
        Assert.That(Andar(0f, false, _ => 1f).deslize, Is.LessThan(0.005f), "com a passada, o pé ainda patina");
    }

    [TestCase(25f, 30)] [TestCase(25f, 60)] [TestCase(25f, 144)] [TestCase(-25f, 30)] [TestCase(-25f, 60)] [TestCase(-25f, 144)]
    public void NaRampaOPeFicaPreso(float graus, int hz)
    {
        Assert.That(Andar(graus, false, _ => 1f, hz: hz).folga, Is.GreaterThan(0.1f), "sem prender, o pé deveria ficar longe do chão");
        var r = Andar(graus, true, Mudando, hz: hz);
        Assert.That(r.folga, Is.LessThan(0.005f), "o pé preso não encosta na rampa");
        Assert.That(r.deslize, Is.LessThan(0.005f), "o pé preso desliza na rampa");
        Assert.That(r.joelho, Is.GreaterThan(0f), "o joelho dobrou para trás");
        if (hz != 60) return; // giro e quadril são por quadro, então só valem com a taxa junto
        Assert.That(r.tranco, Is.LessThan(graus > 0f ? 21f : 9f), "o joelho estala");
        Assert.That(r.quadril, Is.LessThan(0.025f), "o quadril salta");
    }

    // Um pé parado, com a sola no chão do clipe, a 10 cm do eixo.
    static Vector3 Parado(float graus) => Quaternion.Euler(0f, graus, 0f) * new Vector3(0.1f, Tornozelo, 0.2f);

    [Test]
    public void GirarNoLugarSoltaOPeEEleVoltaAoClipe()
    {
        var pes = new PesPresos(); const float dt = 1f / 60f;
        Vector3 antes = default; float salto = 0f, longe = 0f;
        for (int q = 0; q < 120; q++)
        {
            Vector3 clipe = Parado(Mathf.Min(q * 12f, 180f)), olhar = clipe + pes.Desvio(0); // 720 graus por segundo
            Vector3 pe = pes.Passo(0, clipe, new Vector3(olhar.x, 0f, olhar.z), 0f, Tornozelo, true, dt);
            if (q > 0) salto = Mathf.Max(salto, Vector3.Distance(pe, antes));
            longe = Mathf.Max(longe, Vector3.Distance(pe, clipe)); antes = pe;
        }
        Assert.That(longe, Is.LessThan(0.301f), "a correção passou de 30 cm");
        Assert.That(salto, Is.LessThan(0.09f), "o pé saltou ao soltar"); // o clipe anda 4,7 cm por quadro, e a volta soma até 3,3
        Assert.That(Vector3.Distance(antes, Parado(180f)), Is.LessThan(0.001f), "o pé não voltou para o clipe");
    }

    // Parado em uma plataforma que se move: o corpo, o clipe e o chão andam juntos.
    [Test]
    public void EmPlataformaOPeVaiJunto([Values(0f, 2f)] float lado, [Values(-2f, 0f, 2f)] float sobe)
    {
        var pes = new PesPresos(); const float dt = 1f / 60f; Vector3 anda = new Vector3(lado, sobe, 0f) * dt, onde = Vector3.zero;
        for (int q = 0; q < 120; q++)
        {
            if (q > 0) onde += anda;
            Vector3 clipe = onde + Parado(0f), olhar = clipe + pes.Desvio(0);
            Vector3 pe = pes.Passo(0, clipe, new Vector3(olhar.x, onde.y, olhar.z), onde.y, Tornozelo, true, dt, q > 0 ? anda : Vector3.zero);
            Assert.That(Vector3.Distance(pe, clipe), Is.LessThan(0.001f), "em plataforma, o pé ficou para trás");
        }
    }

    [Test]
    public void NoPuloOPeNaoProcuraOChao()
    {
        var pes = new PesPresos();
        for (int q = 0; q < 60; q++) { pes.Passo(0, new Vector3(0f, 0.4f + Tornozelo, 0f), Vector3.zero, 0.4f, Tornozelo, false, 1f / 60f); pes.Passo(1, new Vector3(0f, 0.4f + Tornozelo, 0f), Vector3.zero, 0.4f, Tornozelo, false, 1f / 60f); pes.Quadril(1f / 60f); }
        Assert.That(pes.Desvio(0).magnitude + Mathf.Abs(pes.Quadril(1f / 60f)), Is.LessThan(1e-5f), "no pulo, a perna esticou atrás do chão");
    }

    [Test]
    public void NaBeiraDoBuracoAPernaNaoEsticaAteOFundo()
    {
        var pes = new PesPresos();
        for (int q = 0; q < 60; q++) pes.Passo(0, new Vector3(0f, Tornozelo, 0f), new Vector3(0f, -0.45f, 0f), 0f, Tornozelo, true, 1f / 60f);
        Assert.That(pes.Desvio(0).y, Is.EqualTo(-0.3f).Within(0.001f), "na beira do buraco, a correção passou de 30 cm");
    }

    // Os mesmos pontos de scripts/ik.mjs, com x para a frente virando z.
    [TestCase(0.2f, -0.7f, 1f, 0.33374f, -0.30186f)] [TestCase(0.2f, -0.7f, -1f, -0.12389f, -0.43261f)]
    public void IkDaOMesmoJoelhoDoScript(float x, float y, float lado, float joelhoX, float joelhoY)
    {
        var (meio, ponta) = DoisOssos.Resolver(Vector3.zero, new Vector3(0f, y, x), new Vector3(0f, -0.35f, lado * 2f), Coxa, Canela);
        Assert.That(Vector3.Distance(meio, new Vector3(0f, joelhoY, joelhoX)), Is.LessThan(1e-4f), "o joelho não dobra para o lado da dica");
        Assert.That(Vector3.Distance(ponta, new Vector3(0f, y, x)), Is.LessThan(1e-5f), "o pé não chega ao alvo");
    }

    [Test]
    public void OssoNaoMudaDeTamanhoEAPernaNuncaFicaReta()
    {
        for (int i = 0; i < 500; i++)
        {
            float t = i * 0.7f, longe = 0.05f + i % 11 * 0.09f;
            Vector3 alvo = Quaternion.Euler(t * 50f, t * 31f, 0f) * Vector3.down * longe, dica = Quaternion.Euler(0f, i * 13f, 0f) * new Vector3(0f, -0.3f, 2f);
            var (meio, ponta) = DoisOssos.Resolver(Vector3.zero, alvo, dica, Coxa, Canela);
            Assert.That(meio.magnitude, Is.EqualTo(Coxa).Within(1e-4f), "a coxa mudou de comprimento");
            Assert.That(Vector3.Distance(meio, ponta), Is.EqualTo(Canela).Within(1e-3f), "a canela mudou de comprimento");
            Assert.That(Vector3.Angle(meio, ponta - meio), Is.GreaterThan(3f), "a perna ficou reta, e o joelho estala");
            if (longe < 0.869f) Assert.That(Vector3.Distance(ponta, alvo), Is.LessThan(1e-4f), "o pé não chega ao alvo alcançável");
        }
    }
}
