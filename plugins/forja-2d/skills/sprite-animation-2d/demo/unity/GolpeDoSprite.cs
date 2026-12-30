// trecho: golpe
using System.Collections.Generic;
using UnityEngine;

public interface IApanha { void Apanhar(int dano); }

/// Vai no personagem, com o Rigidbody2D. Acerta quem está no alcance no instante em que a animação avisa.
[RequireComponent(typeof(Rigidbody2D))]
public sealed class GolpeDoSprite : MonoBehaviour
{
    [SerializeField] SpriteAnimado sprite;                    // o filho que anima e vira
    [SerializeField] Vector2 centro = new Vector2(1f, 0.6f);  // em metros a partir do pé, com o personagem virado para a direita
    [SerializeField] float raio = 0.6f;
    [SerializeField] LayerMask inimigos;                      // só a camada deles: começa vazia, e vazia não acerta ninguém
    [SerializeField] int dano = 1;

    readonly List<Collider2D> achados = new List<Collider2D>();
    readonly HashSet<IApanha> feridos = new HashSet<IApanha>();
    Rigidbody2D corpo;

    void Awake() => corpo = GetComponent<Rigidbody2D>();
    void OnEnable() => sprite.Evento += AoEvento;
    void OnDisable() => sprite.Evento -= AoEvento; // sem isto, o personagem que voltou do pool bate duas vezes

    void AoEvento(string nome)
    {
        if (nome != "golpe") return;
        var filtro = new ContactFilter2D { useTriggers = true }; // o corpo que apanha pode ser um trigger
        filtro.SetLayerMask(inimigos);
        Vector2 ponto = sprite.transform.TransformPoint(centro); // segue a escala -1 do filho: o alcance vira junto
        Physics2D.OverlapCircle(ponto, raio, filtro, achados);
        feridos.Clear();
        foreach (Collider2D c in achados)
        {
            if (c.attachedRigidbody == corpo) continue;
            var alvo = c.GetComponentInParent<IApanha>();
            if (alvo != null && feridos.Add(alvo)) alvo.Apanhar(dano); // inimigo com dois colisores apanha uma vez
        }
    }
}
// fim: golpe
