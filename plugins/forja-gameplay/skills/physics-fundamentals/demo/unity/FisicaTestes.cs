using System;
using System.Collections.Generic;
using System.Linq;
using NUnit.Framework;

public sealed class FisicaTestes
{
    /// Um passo de física que só confere o fim do passo e empurra para o lado mais perto, como o modo Discrete.
    static (bool passou, bool visto) Simular(float v, float tamanho, float parede, float dt, float x)
    {
        float alcance = (tamanho + parede) / 2f; bool visto = false;
        while (x < 3f * alcance + v * dt)
        {
            x += v * dt;
            if (Math.Abs(x) < alcance) { visto = true; if (x <= 0f) return (false, true); x = alcance; }
        }
        return (true, visto);
    }

    [TestCase(0.1f, 0.1f, 0.02f)] [TestCase(0.4f, 0.02f, 1f / 60f)]
    public void AContaDoAtravessamento(float tamanho, float parede, float dt)
    {
        float segura = ContaDeFisica.LimiteDaParede(tamanho, parede, dt), enxerga = ContaDeFisica.LimiteDoGatilho(tamanho, parede, dt);
        foreach (float vezes in new[] { 0.5f, 0.98f, 1.5f, 1.96f, 3f, 12f })
        {
            float v = segura * vezes; int passou = 0, cego = 0; const int n = 500;
            for (int k = 0; k < n; k++) { var r = Simular(v, tamanho, parede, dt, -(tamanho + parede) - (k + 0.5f) / n * v * dt); if (r.passou) passou++; if (!r.visto) cego++; }
            Assert.AreEqual(ContaDeFisica.Escapa(v, segura), passou / (float)n, 0.01f, $"a parede a {vezes} vezes o limite");
            Assert.AreEqual(ContaDeFisica.Escapa(v, enxerga), cego / (float)n, 0.01f, $"o gatilho a {vezes} vezes o limite da parede");
        }
        Assert.AreEqual(5f, ContaDeFisica.LimiteDaParede(0.1f, 0.1f, 0.02f), 1e-4f, "o limite de 5 m/s a 50 Hz, citado no texto");
    }

    [TestCase(0.02f)] [TestCase(1f / 120f)]
    public void ImpulsoDaAAltura(float dt)
    {
        foreach (float massa in new[] { 1f, 80f })
        {
            float v = ContaDeFisica.ImpulsoParaAltura(massa, 2f, 9.81f, dt) / massa, y = 0f, maior = 0f;
            for (int i = 0; i < 400; i++) { v -= 9.81f * dt; y += v * dt; maior = Math.Max(maior, y); } // a ordem do PhysX: velocidade antes da posição
            Assert.AreEqual(2f, maior, 0.01f, $"o impulso deveria levar {massa} kg a 2 m");
        }
        Assert.AreEqual((1f, 0.5f, 0f, 0f), (ContaDeFisica.QuedaDaExplosao(0f, 4f), ContaDeFisica.QuedaDaExplosao(2f, 4f), ContaDeFisica.QuedaDaExplosao(9f, 4f), ContaDeFisica.QuedaDaExplosao(0f, 0f)), "a força da explosão na distância");
    }

    [Test] public void Camadas()
    {
        for (int a = CamadasDoJogo.Primeira; a <= CamadasDoJogo.Ultima; a++) for (int b = CamadasDoJogo.Primeira; b <= CamadasDoJogo.Ultima; b++)
        {
            Assert.AreEqual(CamadasDoJogo.Batem(a, b), CamadasDoJogo.Batem(b, a));
            Assert.AreEqual(CamadasDoJogo.Batem(a, b), (CamadasDoJogo.Mascara(a) & 1 << b) != 0, "a máscara não combina com a tabela");
        }
        // A tabela do SKILL.md, na mesma ordem: 1 bate, 0 atravessa.
        string[] tabela = { "0111110", "1010111", "1111010", "1010010", "1100010", "1111110", "0100000" };
        for (int i = 0; i < 7; i++) for (int j = 0; j < 7; j++) Assert.AreEqual(tabela[i][j] == '1', CamadasDoJogo.Batem(CamadasDoJogo.Primeira + i, CamadasDoJogo.Primeira + j), $"camadas {i} e {j} diferentes da tabela do texto");
    }

    [Test] public void Presenca()
    {
        var vivos = new HashSet<string> { "ana", "rui" }; var desligados = new HashSet<string>(); var diario = new List<string>();
        Presenca<string, string> Nova(float folga, bool umaVez) { var p = new Presenca<string, string>(folga, umaVez); p.Entrou += x => diario.Add($"+{x}"); p.Saiu += x => diario.Add($"-{x}"); diario.Clear(); return p; }
        void Passos(Presenca<string, string> p, float s) { for (float t = 0f; t < s; t += 0.02f) p.Passo(0.02f, desligados.Contains, x => !vivos.Contains(x)); }
        var g = Nova(0.2f, false);
        g.Tocar("ana", "pé"); g.Tocar("ana", "mão"); g.Largar("ana", "mão"); Passos(g, 1f); CollectionAssert.AreEqual(new[] { "+ana" }, diario, "um corpo com dois colisores entrou duas vezes, ou saiu com um deles dentro");
        g.Largar("ana", "pé"); for (int i = 0; i < 50; i++) { g.Tocar("ana", "pé"); Passos(g, 0.02f); g.Largar("ana", "pé"); Passos(g, 0.02f); } CollectionAssert.AreEqual(new[] { "+ana" }, diario, "tremer na borda virou entrada nova");
        Passos(g, 0.1f); Assert.AreEqual(1, diario.Count, "a saída valeu antes da folga"); Passos(g, 0.2f); CollectionAssert.AreEqual(new[] { "+ana", "-ana" }, diario); g.Largar("ana", "pé");
        g.Tocar("rui", "pé"); vivos.Remove("rui"); Passos(g, 0.02f); CollectionAssert.AreEqual(new[] { "+ana", "-ana", "+rui", "-rui" }, diario, "quem foi destruído lá dentro continua contado"); Assert.AreEqual(0, g.Dentro.Count);
        // Agachar troca a cápsula em pé pela baixa: a Unity não avisa a saída da que foi desligada.
        g = Nova(0.2f, false); g.Tocar("ana", "em pé"); desligados.Add("em pé"); Passos(g, 0.02f); g.Tocar("ana", "agachada"); Passos(g, 1f); CollectionAssert.AreEqual(new[] { "+ana" }, diario, "agachar lá dentro virou saída");
        g.Largar("ana", "agachada"); Passos(g, 0.3f); CollectionAssert.AreEqual(new[] { "+ana", "-ana" }, diario, "quem trocou de colisor lá dentro nunca mais saiu");
        var moeda = Nova(0f, true); moeda.Tocar("ana", "pé"); moeda.Tocar("beto", "pé"); CollectionAssert.AreEqual(new[] { "+ana" }, diario, "a moeda foi pega por dois no mesmo passo");
        vivos.Add("beto"); foreach (string quem in new[] { "ana", "beto", "ana" }) { moeda.Tocar(quem, "pé"); moeda.Largar(quem, "pé"); Passos(moeda, 0.1f); } CollectionAssert.AreEqual(new[] { "+ana", "-ana" }, diario, "no gatilho de uma vez, saiu quem não entrou");
    }

    [TestCase(144f)] [TestCase(30f)]
    public void CaronaNaPlataforma(float quadros)
    {
        // A plataforma anda 4 m em 2 s, a 50 passos por segundo; o personagem pergunta uma vez por quadro.
        float plataforma = 0f, pessoa = 0f, passo = 0f; var carona = new Carona(); object ela = new object();
        for (float t = 0f; t < 2.5f; t += 1f / quadros)
        {
            for (; passo <= t; passo += 0.02f) plataforma = 2f - 2f * (float)Math.Cos(Math.PI * Math.Min(passo, 2f) / 2f);
            pessoa += carona.Gastar(ela, new UnityEngine.Vector3(plataforma, 0f, 0f)).x;
        }
        Assert.AreEqual(4f, pessoa, 0.01f, $"a {quadros} quadros por segundo, a pessoa andou diferente da plataforma");
        Assert.AreEqual(0f, carona.Gastar(null, UnityEngine.Vector3.zero).x); Assert.AreEqual(0f, carona.Gastar(ela, new UnityEngine.Vector3(9f, 0f, 0f)).x, "voltar para a plataforma deu um salto");
    }
}
