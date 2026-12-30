// trecho: impacto
using UnityEngine;

// O evento único. Quem acerta chama impacto.Bater(1, alvo), e nada mais.
public sealed class Impacto : MonoBehaviour
{
    [SerializeField] CameraQueTreme cameraQueTreme;

    /// nivel: 0 leve, 1 médio, 2 forte.
    public void Bater(int nivel, AlvoDeImpacto alvo)
    {
        NivelDeImpacto n = NivelDeImpacto.Todos[nivel];
        alvo.Achatar(n.chute);
        if (n.pausa > 0f) Relogio.Atual.Segurar(n.pausa);
        cameraQueTreme.Bater(n.trauma);
        // Aqui entram o som (AudioSource.PlayOneShot) e as partículas (Emit, com Use Unscaled Time).
    }
}
// fim: impacto
