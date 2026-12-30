// trecho: mapa
using Unity.AI.Navigation;
using UnityEngine;

/// Navmesh de mapa montado durante o jogo. Chame Assar depois de criar o mapa e Mudou quando uma parte dele mudar.
[RequireComponent(typeof(NavMeshSurface))]
public sealed class MapaNavegavel : MonoBehaviour
{
    NavMeshSurface superficie;
    AsyncOperation conta;
    int mudouNo = -1; // quadro

    void Awake() => superficie = GetComponent<NavMeshSurface>();

    /// Trava o jogo até terminar: só atrás da tela de carregamento.
    public void Assar() => superficie.BuildNavMesh();

    /// Pode chamar dez vezes no mesmo quadro, uma por parede que caiu: a conta é uma só.
    public void Mudou() => mudouNo = Time.frameCount;

    void Update()
    {
        if (mudouNo < 0 || Time.frameCount == mudouNo || (conta != null && !conta.isDone)) return; // Destroy só some com a parede no fim do quadro: espera o seguinte
        mudouNo = -1;
        conta = superficie.UpdateNavMesh(superficie.navMeshData); // refaz só os pedaços que mudaram, fora do quadro
    }
}
// fim: mapa
