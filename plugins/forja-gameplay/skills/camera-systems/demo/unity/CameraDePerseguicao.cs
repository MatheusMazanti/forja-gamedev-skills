// trecho: camera-perseguicao
using UnityEngine;

// No objeto pai da câmera. A câmera é filha dele, com posição e giro zerados: o tremor de game-feel mexe só nela.
[DefaultExecutionOrder(100)] // depois de quem ainda move o veículo no LateUpdate
public sealed class CameraDePerseguicao : MonoBehaviour
{
    [SerializeField] Rigidbody veiculo;  // com Interpolate
    [SerializeField] Camera lente;       // a câmera filha
    [SerializeField] LayerMask paredes = 1; // a camada Default; marque só o cenário
    [SerializeField] float centro = 1f;  // m acima da origem do veículo: daqui sai a esfera que procura parede
    [SerializeField] Perseguicao seguir = new Perseguicao();
    [SerializeField] Braco braco = new Braco();
    readonly VelocidadeNoQuadro velocidade = new VelocidadeNoQuadro();

    void OnEnable()
    {
        if (paredes.value == 0) Debug.LogWarning("Paredes está em Nothing: a câmera vai atravessar tudo.", this);
        Cortar();
    }

    /// Chame depois de teleportar o veículo.
    public void Cortar() { seguir.Iniciar(veiculo.transform.eulerAngles.y); braco.Iniciar(); }

    void FixedUpdate() => velocidade.Fisica(veiculo.linearVelocity);

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        Transform t = veiculo.transform; // o transform vem interpolado para este quadro; veiculo.position é a do último passo da física
        seguir.Passo(t.position, t.eulerAngles.y, velocidade.Em(Time.time, Time.fixedTime, Time.fixedDeltaTime), dt);

        Vector3 origem = t.position + Vector3.up * centro, ate = seguir.Posicao - origem;
        bool bateu = Physics.SphereCast(origem, braco.raio, ate.normalized, out RaycastHit parede, ate.magnitude, paredes, QueryTriggerInteraction.Ignore);
        Vector3 onde = origem + ate.normalized * braco.Passo(ate.magnitude, bateu ? parede.distance : Mathf.Infinity, dt);

        transform.SetPositionAndRotation(onde, Quaternion.LookRotation(seguir.Mira - onde));
        lente.fieldOfView = seguir.Fov;
    }
}
// fim: camera-perseguicao
