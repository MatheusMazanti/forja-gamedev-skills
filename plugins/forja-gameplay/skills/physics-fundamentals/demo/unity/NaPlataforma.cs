// trecho: naplataforma
using UnityEngine;

/// No objeto do CharacterController. Some Andou() ao Move() do personagem, uma vez por quadro.
public sealed class NaPlataforma : MonoBehaviour
{
    readonly Carona carona = new Carona();
    PlataformaMovel sob;
    bool tocou;

    public Vector3 Andou()
    {
        if (!tocou || !sob) sob = null; // o último Move() não encostou nela: pulou, ou saiu
        tocou = false;
        return carona.Gastar(sob, sob == null ? Vector3.zero : sob.transform.position); // com Interpolate, é a posição desenhada: sem tremor
    }
    void OnControllerColliderHit(ControllerColliderHit toque) // vem durante o Move()
    {
        if (toque.normal.y < 0.5f) return; // encostou de lado
        sob = toque.collider.GetComponentInParent<PlataformaMovel>();
        tocou = true;
    }
}
// fim: naplataforma
