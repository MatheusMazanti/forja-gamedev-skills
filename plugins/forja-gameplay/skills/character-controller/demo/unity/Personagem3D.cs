// trecho: personagem3d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(CharacterController))]
public sealed class Personagem3D : MonoBehaviour
{
    [SerializeField] float velocidade = 5f, ateMaxima = 0.10f, ateParar = 0.08f, giro = 720f;
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] Transform camera;
    [SerializeField] InputActionReference mover, pular;

    CharacterController corpo;
    Vector3 plano; // velocidade no chão, em m/s

    void Awake() => corpo = GetComponent<CharacterController>();
    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }

    void Update()
    {
        float dt = Time.deltaTime;
        Vector2 e = Vector2.ClampMagnitude(mover.action.ReadValue<Vector2>(), 1f); // senão a diagonal é 41% mais rápida
        Vector3 frente = Vector3.ProjectOnPlane(camera.forward, Vector3.up).normalized;
        Vector3 alvo = (frente * e.y + Vector3.Cross(Vector3.up, frente) * e.x) * velocidade;
        plano = Vector3.MoveTowards(plano, alvo, velocidade / (e == Vector2.zero ? ateParar : ateMaxima) * dt);
        if (e != Vector2.zero) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(alvo), giro * dt);

        if (pular.action.WasPressedThisFrame()) pulo.Apertar();
        bool noChao = corpo.isGrounded;
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        if (noChao && !pulo.Pulando) sobe = -Mathf.Max(0.05f, plano.magnitude * dt); // cola na rampa; sem isto ele desce quicando
        if ((corpo.Move(plano * dt + Vector3.up * sobe) & CollisionFlags.Above) != 0) pulo.BaterNoTeto();
    }
}
// fim: personagem3d
