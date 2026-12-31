// trecho: personagem2d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(Rigidbody2D))]
public sealed class Personagem2D : MonoBehaviour
{
    [SerializeField] Corrida corrida = new Corrida();
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] LayerMask chao = ~0;
    [SerializeField] InputActionReference mover, pular;

    Rigidbody2D corpo;
    ContactFilter2D piso, teto;
    readonly ContactPoint2D[] contato = new ContactPoint2D[1];

    void Awake()
    {
        corpo = GetComponent<Rigidbody2D>();
        piso.SetLayerMask(chao); piso.SetNormalAngle(50f, 130f);   // contato embaixo, com rampa de até 40 graus
        teto.SetLayerMask(chao); teto.SetNormalAngle(230f, 310f);
    }

    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }
    void Update() { if (pular.action.WasPressedThisFrame()) pulo.Apertar(); } // no Update: o FixedUpdate perde toque curto

    void FixedUpdate()
    {
        float dt = Time.fixedDeltaTime;
        bool noChao = corpo.GetContacts(piso, contato) > 0;
        Vector2 normal = noChao && !pulo.Pulando ? contato[0].normal : Vector2.up;
        float v = Vector2.Dot(corpo.linearVelocity, Corrida.Rumo(normal)), alvo = mover.action.ReadValue<Vector2>().x * corrida.maxima;
        v = corrida.Passo(Vector3.right * v, Vector3.right * alvo, dt).x;

        if (corpo.IsTouching(teto)) pulo.BaterNoTeto();
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        corpo.linearVelocity = noChao && !pulo.Pulando ? Corrida.NoChao(normal, v) : new Vector2(v, sobe / dt); // com gravidade 0, a física anda exatamente isto
    }
}
// fim: personagem2d
