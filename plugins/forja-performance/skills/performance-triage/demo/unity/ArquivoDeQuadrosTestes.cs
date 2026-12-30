using System;
using System.Globalization;
using System.IO;
using System.Linq;
using NUnit.Framework;

public class ArquivoDeQuadrosTestes
{
    static Quadro Um(float ms) => new Quadro { ms = ms, total = -1f, principal = -1f, render = -1f, gpu = -1f, espera = -1f, chamadas = -1, setpass = -1, lixo = -1, memoria = -1f };
    static readonly Quadro Cheio = new Quadro { ms = 33.333f, total = 33.31f, principal = 8.1f, render = 6f, gpu = 24.3f, espera = 12.004f, chamadas = 1310, setpass = 288, lixo = 123456, memoria = 2512f };

    string caminho;
    [SetUp] public void Criar() => caminho = Path.GetTempFileName();
    [TearDown] public void Apagar() => File.Delete(caminho);

    string NoDisco() // o que outro programa lê agora, com o gravador ainda aberto
    {
        using var leitor = new StreamReader(new FileStream(caminho, FileMode.Open, FileAccess.Read, FileShare.ReadWrite));
        return leitor.ReadToEnd();
    }

    // O mesmo arquivo está em scripts/quadros.py --teste, do outro lado: o que se escreve aqui é o que se lê lá.
    [Test]
    public void EscreveOFormatoQueOQuadrosLe()
    {
        var virgula = (CultureInfo)CultureInfo.InvariantCulture.Clone(); // como em um aparelho em português
        virgula.NumberFormat.NumberDecimalSeparator = ",";
        CultureInfo.CurrentCulture = virgula;

        using (var csv = new ArquivoDeQuadros(caminho, "iPhone14,2 | Metal | 1170x2532"))
        {
            csv.Por(new Quadro { ms = 33.333f, total = 33.31f, principal = 8.1f, render = 6f, gpu = 24.3f, espera = 12.004f, chamadas = 310, setpass = 88, lixo = -1, memoria = 512f });
            csv.Por(Um(16.667f));
        }
        Assert.That(File.ReadAllText(caminho), Is.EqualTo("# iPhone14.2 | Metal | 1170x2532\nms,total_ms,principal_ms,render_ms,gpu_ms,espera_ms,chamadas,setpass,gc_bytes,memoria_mb\n33.33,33.31,8.10,6.00,24.30,12.00,310,88,,512.00\n16.67,,,,,,,,,\n"), "o arquivo não é o que o quadros.py lê");
    }

    // O sistema mata o jogo sem chamar nada: nem OnApplicationPause, nem OnDisable, nem Dispose.
    [TestCase(30)] [TestCase(60)] [TestCase(120)]
    public void JogoMortoNoMeioPerdeNoMaximoCincoSegundos(int fps)
    {
        using var csv = new ArquivoDeQuadros(caminho, "aparelho");
        Quadro q = Cheio;
        q.ms = 1000f / fps;
        int gravados = fps * 58; // morre com 58 s
        for (int i = 0; i < gravados; i++) csv.Por(q);
        string[] linhas = NoDisco().Split('\n');
        Assert.That(linhas.Skip(2).Take(linhas.Length - 3).All(l => l.Count(c => c == ',') == 9) && linhas[^1] == "", "saiu uma linha pela metade");
        Assert.That(gravados - (linhas.Length - 3), Is.InRange(fps, fps * 5), "quadros perdidos quando o sistema mata o jogo");
        csv.Descarregar();
        Assert.That(NoDisco().Split('\n').Length - 3, Is.EqualTo(gravados), "a pausa não descarregou tudo");
    }

    [Test]
    public void GravarNoArquivoNaoAlocaMemoria()
    {
        using var csv = new ArquivoDeQuadros(caminho, "aparelho");
        for (int i = 0; i < 1000; i++) csv.Por(Cheio);
        long antes = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 36000; i++) csv.Por(Cheio); // 20 minutos a 30 FPS
        Assert.That(GC.GetAllocatedBytesForCurrentThread() - antes, Is.LessThan(36000), "gravar o CSV cria lixo a cada quadro");
    }
}
