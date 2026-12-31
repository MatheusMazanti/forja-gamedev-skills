// trecho: tiro
using System;
using UnityEngine;

/// Tiro sem Rigidbody, na camada TiroDoJogador ou TiroDoInimigo: é ela que diz em quem ele bate. A cada passo, varre do ponto de antes ao de agora. Nenhuma velocidade atravessa, e ele enxerga gatilho também.
public sealed class TiroVarrido : MonoBehaviour
{
    [SerializeField] float velocidade = 200f, raio = 0.05f, vida = 2f;
    [SerializeField] QueryTriggerInteraction gatilhos = QueryTriggerInteraction.Ignore; // Collide para hitbox em gatilho
    public event Action<Collider, Vector3, Vector3> Acertou; // quem, onde e a normal
    static readonly Collider[] encostado = new Collider[1];
    int mascara;

    void Awake()
    {
        mascara = CamadasDoJogo.Mascara(gameObject.layer); // já deixa de fora quem atirou
        if (mascara == 0) Debug.LogError("o tiro está em uma camada que não bate em nada", this);
    }

    void FixedUpdate()
    {
        float passo = velocidade * Time.fixedDeltaTime;
        // Nasceu encostado: o cano atravessou a parede. O SphereCast não enxerga isso.
        if (Physics.OverlapSphereNonAlloc(transform.position, raio, encostado, mascara, gatilhos) > 0) { Bater(encostado[0], transform.position, -transform.forward); return; }
        if (Physics.SphereCast(transform.position, raio, transform.forward, out RaycastHit toque, passo, mascara, gatilhos)) { Bater(toque.collider, toque.point, toque.normal); return; }
        transform.position += transform.forward * passo;
        vida -= Time.fixedDeltaTime;
        if (vida <= 0f) Destroy(gameObject);
    }
    void Bater(Collider quem, Vector3 onde, Vector3 normal)
    {
        transform.position = onde;
        Acertou?.Invoke(quem, onde, normal);
        enabled = false; // o Destroy só vale no fim do quadro, e pode vir outro FixedUpdate antes
        Destroy(gameObject); // com muitos tiros, devolva à piscina
    }
}
// fim: tiro
