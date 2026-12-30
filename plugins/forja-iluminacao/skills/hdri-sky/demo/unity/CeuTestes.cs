using System;
using NUnit.Framework;
using UnityEngine;

// Testes da lógica: rodam com dotnet test aqui, e na Unity como Edit Mode (Assets/Tests/Editor com um .asmdef de teste).
// Os céus são os mesmos da demo em three.js: sol a 9° do horizonte, brilho forte na água e sol partido na emenda da imagem.
public class CeuTestes
{
    const int L = 512, A = 256;
    static readonly Vector3 Sol = new Vector3(0.55f, 0.16f, -0.8f).normalized;

    // Onde o Skybox/Panoramic lê a textura para desenhar a direção d, com Rotation em 0 (código público do shader).
    static Vector2 NoShader(Vector3 d) => new Vector2(0.5f - Mathf.Atan2(d.z, d.x) / (2f * Mathf.PI), 1f - Mathf.Acos(d.y) / Mathf.PI);

    // O que o vértice do shader faz com o Rotation.
    static Vector3 GirarNoShader(Vector3 d, float graus)
    {
        float s = Mathf.Sin(graus * Mathf.Deg2Rad), c = Mathf.Cos(graus * Mathf.Deg2Rad);
        return new Vector3(c * d.x - s * d.z, d.y, s * d.x + c * d.z);
    }

    // Um céu como o da demo. Só usa NoShader: para cada ponto do céu em volta do sol, pinta o pixel que o shader leria.
    static Color[] Ceu(params (Vector3 direcao, float forca)[] sois)
    {
        var px = new Color[L * A];
        for (int y = 0; y < A; y++) for (int x = 0; x < L; x++)
        {
            float lat = Mathf.PI * ((y + 0.5f) / A) - Mathf.PI / 2f, giro = Mathf.PI - 2f * Mathf.PI * ((x + 0.5f) / L);
            var d = new Vector3(Mathf.Cos(lat) * Mathf.Cos(giro), Mathf.Sin(lat), Mathf.Cos(lat) * Mathf.Sin(giro));
            Assert.That((NoShader(d) - new Vector2((x + 0.5f) / L, (y + 0.5f) / A)).magnitude, Is.LessThan(1e-3f), "o céu do teste não está na orientação do shader");
            float t = Mathf.Sqrt(Mathf.Max(0f, d.y));
            Color c = d.y >= 0f ? Color.Lerp(new Color(1.5f, 0.75f, 0.4f), new Color(0.16f, 0.22f, 0.5f), t) : new Color(0.35f, 0.33f, 0.4f);
            foreach (var (direcao, forca) in sois)
            {
                float halo = Mathf.Max(0f, Vector3.Dot(d, direcao.normalized)), k = 0.8f * Mathf.Pow(halo, 24f) + forca * Mathf.Clamp01((halo - 0.9965f) / 0.0025f);
                c = new Color(c.r + k, c.g + 0.62f * k, c.b + 0.32f * k);
            }
            px[y * L + x] = c;
        }
        return px;
    }

    static float Desvio(Vector3 a, Vector3 b) => Vector3.Angle(a, b);

    [Test]
    public void ADirecaoDoPixelEAQueOShaderDesenha()
    {
        foreach (var d in new[] { Vector3.forward, Vector3.right, new Vector3(0f, 0.6f, -0.8f), new Vector3(-0.6f, 0f, -0.8f), Sol })
        {
            Vector2 uv = NoShader(d);
            Assert.That(Desvio(SolDoCeu.Direcao(uv.x, uv.y), d), Is.LessThan(0.1f), "o pixel aponta para outro lado");
        }
    }

    [Test]
    public void AchaOSolDaDemo()
    {
        Assert.That(Desvio(SolDoCeu.Achar(Ceu((Sol, 300f)), L, A), Sol), Is.LessThan(0.3f), "a luz não vem do sol do céu");
        Vector3 aPino = new Vector3(0.1f, 0.95f, 0.3f).normalized;
        Assert.That(Desvio(SolDoCeu.Achar(Ceu((aPino, 300f)), L, A), aPino), Is.LessThan(0.3f), "o sol alto saiu do lugar");
    }

    [Test]
    public void BrilhoNaAguaNaoDesviaOSol() =>
        Assert.That(Desvio(SolDoCeu.Achar(Ceu((Sol, 300f), (new Vector3(0.55f, -0.3f, -0.8f), 200f)), L, A), Sol), Is.LessThan(1f), "um brilho forte na água desviou o sol");

    [Test]
    public void SolPartidoNaEmendaEAchadoInteiro()
    {
        var naBorda = new Vector3(-1f, 0.16f, 0.001f);
        Assert.That(Desvio(SolDoCeu.Achar(Ceu((naBorda, 300f)), L, A), naBorda), Is.LessThan(0.3f), "o sol na emenda da imagem foi achado pela metade");
    }

    [TestCase(0f)] [TestCase(40f)] [TestCase(275f)]
    public void ALuzSegueOCeuGirado(float rotation)
    {
        Vector3 paraOSol = SolDoCeu.Girar(Sol, rotation);
        Assert.That(Desvio(paraOSol, GirarNoShader(Sol, rotation)), Is.LessThan(0.05f), "o Rotation do céu gira para o outro lado");
        Assert.That(Desvio(SolDoCeu.RotacaoDaLuz(paraOSol) * Vector3.forward, -paraOSol), Is.LessThan(0.05f), "a luz não olha do sol para a cena");
    }

    [TestCase(0f)] [TestCase(90f)] [TestCase(200f)]
    public void OCeuGiraAteOSolFicarNoAzimutePedido(float azimute)
    {
        Vector3 d = GirarNoShader(Sol, SolDoCeu.RotationPara(Sol, azimute));
        Assert.That(Mathf.Abs(Mathf.DeltaAngle(Mathf.Atan2(d.x, d.z) * Mathf.Rad2Deg, azimute)), Is.LessThan(0.05f), "o sol não foi para o azimute pedido");
    }

    [TestCase(5f)] [TestCase(10f)] [TestCase(45f)]
    public void OCeuPorCodigoTemOSolNaAlturaPedida(float altura)
    {
        Color[] px = CeuPorCodigo.Pintar(L, A, altura);
        Assert.That(90f - Desvio(SolDoCeu.Achar(px, L, A), Vector3.up), Is.EqualTo(altura).Within(0.5f), "o sol do céu por código não está na altura pedida");
        Exposicao.Limitar(px, 50f);
        Assert.That(Exposicao.LuzDoCeu(px, L, A), Is.InRange(0.3f, 0.7f), "o céu por código ficou escuro ou claro demais");
    }

    [Test]
    public void OTetoDeBrilhoMantemACorEOLugarDoSol()
    {
        Color[] px = Ceu((Sol, 300f));
        float antes = Exposicao.LuzDoCeu(px, L, A);
        Exposicao.Limitar(px, 50f);
        float maior = 0f, razao = 0f;
        foreach (Color c in px) if (c.r > maior) { maior = c.r; razao = c.b / c.r; }
        Assert.That(maior, Is.EqualTo(50f).Within(0.01f), "o brilho passou do teto");
        Assert.That(razao, Is.EqualTo(0.32f).Within(0.02f), "o teto mudou a cor do sol");
        Assert.That(Desvio(SolDoCeu.Achar(px, L, A), Sol), Is.LessThan(0.3f), "com o teto, o sol saiu do lugar");
        Assert.That(Exposicao.LuzDoCeu(px, L, A), Is.LessThan(antes), "o teto não tirou o sol da luz ambiente");
    }

    [Test]
    public void LuzDoCeuDeUmCeuUniformeEOBrilhoDele()
    {
        var px = new Color[L * A];
        for (int n = 0; n < px.Length; n++) px[n] = n < px.Length / 2 ? Color.black : new Color(0.7f, 0.7f, 0.7f); // só a metade de cima ilumina o chão
        Assert.That(Exposicao.LuzDoCeu(px, L, A), Is.EqualTo(0.7f).Within(0.005f), "luz do céu no chão");
    }

    [TestCase(0.1f)] [TestCase(0.15f)] [TestCase(0.2f)]
    public void ASombraFicaComAFracaoPedida(float fracao)
    {
        Color[] px = Ceu((Sol, 300f));
        Exposicao.Limitar(px, 50f);
        float ceu = Exposicao.LuzDoCeu(px, L, A);
        var laranja = new Color(1f, 0.69f, 0.4f);
        float Linear(float s) => (float)Math.Pow((s + 0.055) / 1.055, 2.4); // sRGB exato
        float doSol = Exposicao.DoSol(ceu, fracao, laranja) * (0.2126f * Linear(laranja.r) + 0.7152f * Linear(laranja.g) + 0.0722f * Linear(laranja.b));
        Assert.That(ceu / (ceu + doSol), Is.EqualTo(fracao).Within(fracao * 0.03f), "fração da luz que sobra na sombra");
        float cinza = 0.18f * (ceu + doSol) * (float)Math.Pow(2, Exposicao.EmEV(ceu, fracao));
        Assert.That(cinza, Is.EqualTo(0.18f).Within(0.006f), "cinza de 18% ao sol, depois da exposição");
    }
}
