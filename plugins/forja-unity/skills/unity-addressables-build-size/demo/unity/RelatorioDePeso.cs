// trecho: relatorio
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

/// Fica em Assets/Editor. Lê o último build do Player, mostra o que pesa e compara com a vez anterior.
public static class RelatorioDePeso
{
    const string Arquivo = "peso-do-build.tsv"; // na pasta do projeto; o anterior vira peso-do-build-antes.tsv

    [MenuItem("Tools/Peso do último build")]
    public static void Mostrar()
    {
        BuildReport relatorio = BuildReport.GetLatestReport();
        if (relatorio == null) { Debug.LogError("faça um build do Player antes"); return; }

        var arquivos = new List<(string nome, long bytes)>();
        var categorias = new List<(string nome, long bytes)>();
        foreach (PackedAssets pacote in relatorio.packedAssets)
            foreach (PackedAssetInfo p in pacote.contents)
            {
                arquivos.Add((string.IsNullOrEmpty(p.sourceAssetPath) ? "(embutido)" : p.sourceAssetPath, (long)p.packedSize));
                categorias.Add((Peso.Categoria(p.type?.Name), (long)p.packedSize));
            }

        List<(string nome, long bytes)> agora = Peso.Somar(arquivos);
        Escrever("Por categoria, antes da compressão", Peso.Somar(categorias));
        Escrever("Os 20 maiores arquivos", agora.Take(20));
        if (File.Exists(Arquivo))
        {
            string antes = File.ReadAllText(Arquivo);
            Escrever("O que mais mudou desde o relatório anterior", Peso.Comparar(Peso.Ler(antes), agora).Take(20));
            File.WriteAllText("peso-do-build-antes.tsv", antes);
        }
        File.WriteAllText(Arquivo, Peso.Gravar(agora));
        Debug.Log($"Saída do build: {Peso.Mega((long)relatorio.summary.totalSize)} em {relatorio.summary.outputPath}. Lista inteira em {Arquivo}.");
    }

    static void Escrever(string titulo, IEnumerable<(string nome, long bytes)> linhas) =>
        Debug.Log(titulo + "\n" + string.Join("\n", linhas.Select(l => $"{Peso.Mega(l.bytes),12}  {l.nome}")));
}
// fim: relatorio
