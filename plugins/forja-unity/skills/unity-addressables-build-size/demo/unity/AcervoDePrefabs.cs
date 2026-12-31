// trecho: prefabs
using UnityEngine;
using UnityEngine.AddressableAssets;
using UnityEngine.ResourceManagement.AsyncOperations;

/// O acervo do jogo inteiro. Cria a si mesmo antes da primeira cena.
public sealed class AcervoDePrefabs : MonoBehaviour
{
    const double Espera = 10; // s: cobre a troca de fase sem recarregar o que as duas usam

    static Acervo<AsyncOperationHandle<GameObject>> acervo;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Criar()
    {
        acervo = new Acervo<AsyncOperationHandle<GameObject>>(
            chave => Addressables.LoadAssetAsync<GameObject>(chave),
            pedido => Addressables.Release(pedido),
            pedido => pedido.IsDone && pedido.Status == AsyncOperationStatus.Failed,
            Espera);
        var objeto = new GameObject(nameof(AcervoDePrefabs));
        DontDestroyOnLoad(objeto);
        objeto.AddComponent<AcervoDePrefabs>();
    }

    public static AsyncOperationHandle<GameObject> Pegar(AssetReferenceGameObject prefab) => acervo.Pegar(prefab.RuntimeKey.ToString());
    public static void Soltar(AssetReferenceGameObject prefab) => acervo.Soltar(prefab.RuntimeKey.ToString(), Time.realtimeSinceStartup);
    public static string EmUso() => acervo.EmUso();

    /// Ligue em Application.lowMemory, no celular.
    public static void FecharOcioso() => acervo.Limpar(double.PositiveInfinity);

    void Update() => acervo.Limpar(Time.realtimeSinceStartup);
}
// fim: prefabs
