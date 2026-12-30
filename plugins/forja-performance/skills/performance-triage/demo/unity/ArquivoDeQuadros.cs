// trecho: arquivo
using System;
using System.Globalization;
using System.IO;
using System.Text;

/// O CSV, gravado enquanto o jogo roda. Quando falta memória, o sistema mata o jogo sem avisar: sobra o que já saiu para o arquivo.
public sealed class ArquivoDeQuadros : IDisposable
{
    public const double Cada = 5000; // ms entre uma descarga e outra: é o máximo que se perde
    public const string Colunas = "ms,total_ms,principal_ms,render_ms,gpu_ms,espera_ms,chamadas,setpass,gc_bytes,memoria_mb";

    readonly StreamWriter saida;
    readonly char[] texto = new char[32];
    double pendente;

    public ArquivoDeQuadros(string caminho, string sobre)
    {
        foreach (char c in ",;\t\r\n") sobre = sobre.Replace(c, '.');               // "iPhone14,2" viraria uma coluna com um quadro de 2 ms
        saida = new StreamWriter(caminho, false, new UTF8Encoding(false), 1 << 16); // 64 KB: cabem 5 s a 120 FPS, e nenhuma linha sai pela metade
        saida.Write("# " + sobre + "\n" + Colunas + "\n");
        saida.Flush();
    }

    /// Uma linha por quadro, sem criar lixo. O tempo do quadro vem na primeira coluna, que é a que o quadros.py lê; o que não foi informado fica vazio.
    public void Por(in Quadro q)
    {
        Ms(q.ms, ','); Ms(q.total, ','); Ms(q.principal, ','); Ms(q.render, ','); Ms(q.gpu, ','); Ms(q.espera, ',');
        Inteiro(q.chamadas, ','); Inteiro(q.setpass, ','); Inteiro(q.lixo, ','); Ms(q.memoria, '\n');
        pendente += q.ms;
        if (pendente >= Cada) Descarregar();
    }

    public void Descarregar() { pendente = 0; saida.Flush(); }
    public void Dispose() => saida.Dispose();

    // Sempre com ponto: em aparelho em português, o padrão é "16,67", e a vírgula parte a coluna em duas.
    void Ms(float v, char fim)
    {
        if (v >= 0f && v.TryFormat(texto, out int n, "F2", CultureInfo.InvariantCulture)) saida.Write(texto, 0, n);
        saida.Write(fim);
    }

    void Inteiro(int v, char fim)
    {
        if (v >= 0 && v.TryFormat(texto, out int n, default, CultureInfo.InvariantCulture)) saida.Write(texto, 0, n);
        saida.Write(fim);
    }
}
// fim: arquivo
