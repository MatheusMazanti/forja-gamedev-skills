// trecho: id
using System.Collections.Generic;
using UnityEngine;

/// Identificador que não muda quando a cena é editada. Ponha em cada baú, porta ou item que o save precisa lembrar.
[DisallowMultipleComponent]
public sealed class IdEstavel : MonoBehaviour
{
    [SerializeField] string id; // vazio no prefab; quem preenche é GerarIds, ao salvar a cena

    static readonly HashSet<string> vivos = new HashSet<string>();

    public string Id => id;
    public bool Feito => SaveDoJogo.Atual.Dados.objetos.Contains(id);

    public void MarcarFeito()
    {
        if (Feito) return;
        SaveDoJogo.Atual.Dados.objetos.Add(id);
        SaveDoJogo.Atual.MarcarAlterado();
    }

    void Awake() { if (string.IsNullOrEmpty(id) || !vivos.Add(id)) Debug.LogError("Identificador vazio ou repetido. Abra a cena no editor e salve.", this); }
    void OnDestroy() => vivos.Remove(id);

    /// Posições da lista que precisam de um identificador novo: as vazias e as repetidas. O primeiro da hierarquia fica com o dele.
    public static List<int> PrecisamDeNovo(IReadOnlyList<string> ids)
    {
        var vistos = new HashSet<string>();
        var trocar = new List<int>();
        for (int i = 0; i < ids.Count; i++)
            if (string.IsNullOrEmpty(ids[i]) || !vistos.Add(ids[i])) trocar.Add(i);
        return trocar;
    }
}
// fim: id
