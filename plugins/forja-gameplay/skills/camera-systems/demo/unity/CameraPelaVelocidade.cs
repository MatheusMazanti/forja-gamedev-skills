// trecho: pela-velocidade
using Unity.Cinemachine;
using UnityEngine;

// Na CinemachineCamera de perseguição: recua e abre o campo de visão com a velocidade.
[RequireComponent(typeof(CinemachineFollow))]
public sealed class CameraPelaVelocidade : MonoBehaviour
{
    public Rigidbody veiculo;
    [SerializeField] Perseguicao numeros = new Perseguicao(); // daqui saem só a altura, o recuo e o campo de visão
    CinemachineCamera cam;
    CinemachineFollow seguir;

    void Awake()
    {
        cam = GetComponent<CinemachineCamera>();
        seguir = GetComponent<CinemachineFollow>();
        numeros.Iniciar(0f);
    }

    void LateUpdate() // o CinemachineBrain roda depois, na ordem 100 do mesmo LateUpdate
    {
        numeros.Passo(Vector3.zero, 0f, veiculo.linearVelocity, Time.deltaTime);
        seguir.FollowOffset = new Vector3(0f, numeros.altura, -numeros.Recuo);
        cam.Lens.FieldOfView = numeros.Fov;
    }
}
// fim: pela-velocidade
