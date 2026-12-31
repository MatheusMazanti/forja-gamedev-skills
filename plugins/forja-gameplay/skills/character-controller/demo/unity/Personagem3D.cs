// trecho: personagem3d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(CharacterController))]
public sealed class Personagem3D : MonoBehaviour
{
    [SerializeField] Corrida corrida = new Corrida { maxima = 5f };
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] float giro = 720f; // graus por segundo
    [SerializeField] Transform visao;   // a câmera que segue o personagem
    [SerializeField] InputActionReference mover, pular;

    CharacterController corpo;
    Vector3 plano; // velocidade no chão, em m/s

    void Awake() => corpo = GetComponent<CharacterController>();
    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }

    void Update()
    {
        float dt = Time.deltaTime;
        if (dt == 0f) return; // jogo pausado
        Vector2 e = Vector2.ClampMagnitude(mover.action.ReadValue<Vector2>(), 1f); // senão a diagonal é 41% mais rápida
        Vector3 frente = Vector3.ProjectOnPlane(visao.forward, Vector3.up).normalized;
        Vector3 alvo = (frente * e.y + Vector3.Cross(Vector3.up, frente) * e.x) * corrida.maxima;
        plano = corrida.Passo(plano, alvo, dt);
        if (e != Vector2.zero) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(alvo), giro * dt);

        if (pular.action.WasPressedThisFrame()) pulo.Apertar();
        bool noChao = corpo.isGrounded;
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        if (noChao && !pulo.Pulando) sobe = -Mathf.Max(0.05f, plano.magnitude * dt); // cola na rampa; sem isto ele desce quicando
        CollisionFlags bateu = corpo.Move(plano * dt + Vector3.up * sobe);
        if ((bateu & CollisionFlags.Above) != 0) pulo.BaterNoTeto();
        if ((bateu & CollisionFlags.Sides) != 0) plano = Vector3.ClampMagnitude(Vector3.ProjectOnPlane(corpo.velocity, Vector3.up), plano.magnitude); // na parede, fica só o que andou: sair dela não espera
    }
}
// fim: personagem3d
