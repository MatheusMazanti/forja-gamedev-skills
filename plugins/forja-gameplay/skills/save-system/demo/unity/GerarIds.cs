// trecho: editor
using System;
using System.Linq;
using UnityEditor;
using UnityEngine;
using UnityEngine.SceneManagement;

/// Vai em uma pasta chamada Editor. Ao salvar a cena ativa, dá identificador a quem não tem ou repete o de outro.
sealed class GerarIds : AssetModificationProcessor
{
    static string[] OnWillSaveAssets(string[] caminhos)
    {
        if (!caminhos.Any(c => c.EndsWith(".unity"))) return caminhos;
        IdEstavel[] objetos = DaCena();
        foreach (int i in IdEstavel.PrecisamDeNovo(objetos.Select(o => o.Id).ToArray())) Trocar(objetos[i]);
        return caminhos;
    }

    /// Só para cena copiada de outra: as duas ficam com os mesmos identificadores. Em cena já publicada, isto apaga o que os jogadores fizeram nela.
    [MenuItem("Tools/Save/Trocar todos os identificadores da cena ativa")]
    static void TrocarTodos()
    {
        foreach (IdEstavel o in DaCena()) Trocar(o);
    }

    static IdEstavel[] DaCena() => SceneManager.GetActiveScene().GetRootGameObjects().SelectMany(raiz => raiz.transform.GetComponentsInChildren<IdEstavel>(true)).ToArray();

    static void Trocar(IdEstavel objeto)
    {
        var s = new SerializedObject(objeto); // por aqui a mudança também fica guardada em instância de prefab
        s.FindProperty("id").stringValue = Guid.NewGuid().ToString("N");
        s.ApplyModifiedProperties();
        Debug.Log(objeto.name + " ganhou um identificador novo.", objeto);
    }
}
// fim: editor
