// trecho: personagem2d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(Rigidbody2D))]
public sealed class Personagem2D : MonoBehaviour
{
    [SerializeField] float velocidade = 7f, ateMaxima = 0.10f, ateParar = 0.08f, paraVirar = 0.08f;
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] LayerMask chao = ~0;
    [SerializeField] InputActionReference mover, pular;

    Rigidbody2D corpo;
    ContactFilter2D piso, teto;
    bool virando;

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
        float dt = Time.fixedDeltaTime, vx = corpo.linearVelocity.x, alvo = mover.action.ReadValue<Vector2>().x * velocidade;
        if (alvo * vx < 0f) virando = true;
        else if (alvo == 0f || Mathf.Approximately(vx, alvo)) virando = false;
        float tempo = alvo == 0f ? ateParar : virando ? paraVirar * 0.5f : ateMaxima;
        vx = Mathf.MoveTowards(vx, alvo, velocidade / tempo * dt);

        if (corpo.IsTouching(teto)) pulo.BaterNoTeto();
        float sobe = pulo.Passo(corpo.IsTouching(piso), pular.action.IsPressed(), dt);
        corpo.linearVelocity = new Vector2(vx, sobe / dt); // com gravidade 0, a física anda exatamente isto
    }
}
// fim: personagem2d
