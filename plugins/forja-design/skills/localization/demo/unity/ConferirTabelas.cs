// trecho: tabelas
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Localization;
using UnityEngine;

/// Fica em uma pasta Editor. Passa todas as String Tables por ConferirFrase, no menu ou no CI (-executeMethod ConferirTabelas.NoCI).
public static class ConferirTabelas
{
    const string Origem = "pt-BR";

    [MenuItem("Ferramentas/Conferir traduções")]
    static void NoMenu()
    {
        var problemas = Tudo();
        foreach (var p in problemas) Debug.LogError(p);
        Debug.Log($"{problemas.Count} problema(s) de tradução");
    }

    public static void NoCI()
    {
        var problemas = Tudo();
        foreach (var p in problemas) Debug.LogError(p);
        EditorApplication.Exit(problemas.Count == 0 ? 0 : 1);
    }

    static List<string> Tudo()
    {
        var saida = new List<string>();
        foreach (var colecao in LocalizationEditorSettings.GetStringTableCollections())
        {
            var daOrigem = colecao.StringTables.FirstOrDefault(t => t.LocaleIdentifier.Code == Origem);
            if (daOrigem == null) { saida.Add($"{colecao.name}: sem a tabela de {Origem}"); continue; }
            foreach (var chave in colecao.SharedData.Entries)
                foreach (var tabela in colecao.StringTables)
                {
                    string onde = $"{colecao.name}/{chave.Key} [{tabela.LocaleIdentifier.Code}]", texto = tabela.GetEntry(chave.Id)?.Value;
                    if (string.IsNullOrEmpty(texto)) { saida.Add($"{onde}: sem texto"); continue; }
                    saida.AddRange(ConferirFrase.Problemas(daOrigem.GetEntry(chave.Id)?.Value ?? "", texto, tabela.LocaleIdentifier.Code).Select(p => $"{onde}: {p}"));
                }
        }
        return saida;
    }
}
// fim: tabelas
