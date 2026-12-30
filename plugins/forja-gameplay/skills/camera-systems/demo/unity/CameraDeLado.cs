// trecho: camera-de-lado
using UnityEngine;

// No objeto pai da câmera ortográfica, com o Z negativo (por exemplo, -10). A câmera é filha dele.
[DefaultExecutionOrder(100)]
public sealed class CameraDeLado : MonoBehaviour
{
    [SerializeField] Rigidbody2D personagem; // com Interpolate
    [SerializeField] LayerMask chao = ~0;    // sem a camada do personagem
    [SerializeField] SeguirDeLado seguir = new SeguirDeLado();
    // Até onde vai o centro da tela: a borda da fase menos meia tela (Size na vertical, Size × Aspect na horizontal).
    [SerializeField] Vector2 min = new Vector2(-1000f, -1000f), max = new Vector2(1000f, 1000f);
    ContactFilter2D piso;

    void Awake() { piso.SetLayerMask(chao); piso.SetNormalAngle(50f, 130f); }
    void OnEnable() => seguir.Iniciar(personagem.transform.position);

    void LateUpdate()
    {
        seguir.Passo(personagem.transform.position, personagem.linearVelocityX, personagem.IsTouching(piso), Time.deltaTime);
        Vector2 onde = seguir.Posicao;
        transform.position = new Vector3(Mathf.Clamp(onde.x, min.x, max.x), Mathf.Clamp(onde.y, min.y, max.y), transform.position.z);
    }
}
// fim: camera-de-lado
