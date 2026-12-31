// trecho: catalogo
using System.Collections.Generic;
using UnityEngine;

/// Um asset com todos os itens. Quem está nesta lista entra no build; asset solto em uma pasta, não.
[CreateAssetMenu(menuName = "Jogo/Catálogo de itens", fileName = "Catalogo")]
public sealed class CatalogoDeItens : ScriptableObject
{
    [SerializeField] List<Item> itens = new List<Item>();
    Dictionary<string, IItem> porId;

    public IReadOnlyDictionary<string, IItem> PorId => porId ??= Montar();
    void OnValidate() { porId = null; Montar(); } // acusa o id repetido no editor, na hora em que alguém o cria

    Dictionary<string, IItem> Montar()
    {
        var mapa = new Dictionary<string, IItem>();
        foreach (Item item in itens)
            if (!item || string.IsNullOrEmpty(item.Id) || !mapa.TryAdd(item.Id, item)) Debug.LogError($"Catálogo: item vazio, sem id ou com id repetido ({(item ? item.name : "vazio")})", this);
        return mapa;
    }
}
// fim: catalogo
