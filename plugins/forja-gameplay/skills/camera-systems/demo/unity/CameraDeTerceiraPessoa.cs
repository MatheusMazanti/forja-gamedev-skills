// trecho: camera-terceira-pessoa
using UnityEngine;
using UnityEngine.InputSystem;

// No objeto pai da câmera. A câmera é filha dele, com posição e giro zerados.
[DefaultExecutionOrder(100)]
public sealed class CameraDeTerceiraPessoa : MonoBehaviour
{
    [SerializeField] CharacterController personagem; // com a origem no pé
    [SerializeField] InputActionReference olhar;     // Value, Vector2: <Mouse>/delta e <Gamepad>/rightStick
    [SerializeField] LayerMask paredes = 1;          // a camada Default; marque só o cenário
    [SerializeField] Orbita orbita = new Orbita();
    [SerializeField] Olhar opcoes = new Olhar();     // sensibilidade e inversão do menu
    [SerializeField] Braco braco = new Braco();

    void OnEnable()
    {
        if (paredes.value == 0) Debug.LogWarning("Paredes está em Nothing: a câmera vai atravessar tudo.", this);
        olhar.action.Enable();
        Cortar();
    }

    /// Chame depois de teleportar o personagem.
    public void Cortar() { orbita.Iniciar(personagem.transform.position, personagem.transform.eulerAngles.y); braco.Iniciar(); }

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        if (dt == 0f) return; // com o jogo pausado, o mouse não pode girar a câmera
        bool mouse = olhar.action.activeControl?.device is Pointer;
        orbita.Girar(opcoes.Graus(olhar.action.ReadValue<Vector2>(), mouse, dt));
        Vector3 pe = personagem.transform.position;
        orbita.Passo(pe, personagem.isGrounded, dt);

        // A esfera sai do personagem, e não do ponto que a mola atrasa: ao dobrar uma quina, esse ponto entra na parede.
        Vector3 origem = pe + Vector3.up * orbita.altura, ate = orbita.Posicao - origem;
        bool bateu = Physics.SphereCast(origem, braco.raio, ate.normalized, out RaycastHit parede, ate.magnitude, paredes, QueryTriggerInteraction.Ignore);
        transform.SetPositionAndRotation(origem + ate.normalized * braco.Passo(ate.magnitude, bateu ? parede.distance : Mathf.Infinity, dt), orbita.Rotacao);
    }
}
// fim: camera-terceira-pessoa
