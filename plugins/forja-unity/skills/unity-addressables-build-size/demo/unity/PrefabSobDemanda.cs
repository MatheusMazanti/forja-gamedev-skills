// trecho: demanda
using System.Collections;
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

/// Carrega e cria um prefab enquanto este objeto está ligado. Ligue e desligue o objeto por distância, sala ou menu.
public sealed class PrefabSobDemanda : MonoBehaviour
{
    [SerializeField] AssetReferenceGameObject prefab; // e não GameObject: referência direta põe o prefab inteiro na cena

    GameObject copia;

    void OnEnable() => StartCoroutine(Carregar());

    IEnumerator Carregar()
    {
        AsyncOperationHandle<GameObject> pedido = AcervoDePrefabs.Pegar(prefab);
        if (!pedido.IsDone) yield return pedido;
        if (pedido.Status == AsyncOperationStatus.Succeeded) copia = Instantiate(pedido.Result, transform);
        else Debug.LogError($"{name}: não carregou {prefab.RuntimeKey}", this);
    }

    void OnDisable() // também roda ao destruir, e ao trocar de cena
    {
        if (copia != null) Destroy(copia); // primeiro a cópia, depois o arquivo de onde ela veio
        AcervoDePrefabs.Soltar(prefab);
    }
}
// fim: demanda
