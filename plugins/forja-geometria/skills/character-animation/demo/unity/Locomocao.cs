// trecho: locomocao
using System;
using UnityEngine;

// No objeto do Animator. Roda depois de quem move o corpo, para usar a velocidade deste quadro.
[RequireComponent(typeof(Animator)), DefaultExecutionOrder(100)]
public sealed class Locomocao : MonoBehaviour
{
    // Hash uma vez só. O nome do estado leva o da camada.
    static readonly int Velocidade = Animator.StringToHash("Velocidade"), Passada = Animator.StringToHash("Passada"), NoChao = Animator.StringToHash("NoChao");
    static readonly int Ataque = Animator.StringToHash("Base Layer.Ataque"), AtaqueDoTronco = Animator.StringToHash("Tronco.Ataque");

    [SerializeField] CharacterController corpo;
    [SerializeField] Cadencia cadencia = new Cadencia();

    public event Action<string> Pisou; // "e" ou "d"
    public bool AnimacaoMoveOCorpo { get; set; } // ligue em agarrão e escalada, e desligue antes o script que move o corpo

    readonly FiltroDePasso filtro = new FiltroDePasso();
    Animator animator;
    int tronco;

    void Awake()
    {
        animator = GetComponent<Animator>();
        animator.applyRootMotion = true; // sem isto, deltaPosition vem zerado; quem usa ou descarta é o OnAnimatorMove
        tronco = animator.GetLayerIndex("Tronco");
    }

    void Update()
    {
        Vector3 v = corpo.velocity; // a do corpo, e não a da tecla: contra a parede, ela é zero
        v.y = 0f;
        cadencia.Passo(v.magnitude, Time.deltaTime);
        animator.SetFloat(Velocidade, cadencia.Mistura);
        animator.SetFloat(Passada, cadencia.Passada);
        animator.SetBool(NoChao, corpo.isGrounded);
    }

    /// Corta a corrida na hora, sem esperar o passo terminar. Com andando = true, só o tronco golpeia e as pernas continuam.
    public void Atacar(bool andando = false)
    {
        if (andando) animator.CrossFadeInFixedTime(AtaqueDoTronco, 0.12f, tronco);
        else animator.CrossFadeInFixedTime(Ataque, 0.12f, 0);
    }

    void OnAnimatorMove() // só por existir, este método tira do Animator o movimento da raiz
    {
        if (!AnimacaoMoveOCorpo) return;
        corpo.Move(animator.deltaPosition);
        corpo.transform.rotation *= animator.deltaRotation;
    }

    public void Passo(AnimationEvent evento) // o nome da função no evento do clipe
    {
        if (filtro.Deixa(evento.stringParameter, evento.animatorClipInfo.weight, Time.time)) Pisou?.Invoke(evento.stringParameter);
    }
}
// fim: locomocao
