// trecho: bala
using UnityEngine;

/// Exemplo de objeto da piscina: persegue um inimigo e volta sozinha quando acerta ou quando o tempo acaba.
[RequireComponent(typeof(ItemDePiscina))]
public sealed class Bala : MonoBehaviour, IReinicia
{
    [SerializeField] float velocidade = 20f, vida = 0.5f; // m/s, s
    [SerializeField] LayerMask alvos;                     // cenário e inimigo; sem a layer das balas e a de quem atira. Vazio, ela atravessa tudo

    ItemDePiscina item, alvo;
    int vezDoAlvo;
    float resta;

    void Awake() => item = GetComponent<ItemDePiscina>();
    public void Reiniciar() { resta = vida; alvo = null; }
    public void Perseguir(ItemDePiscina inimigo) { alvo = inimigo; vezDoAlvo = inimigo.Vez; }

    void Update()
    {
        if (alvo && !alvo.Vale(vezDoAlvo)) alvo = null;   // ele morreu, e o mesmo objeto já pode ser outro inimigo
        if (alvo) transform.LookAt(alvo.transform.position);
        transform.position += transform.forward * (velocidade * Time.deltaTime);
        resta -= Time.deltaTime;                          // e não uma corrotina na arma: ela devolveria a vida seguinte
        if (resta <= 0f) item.Devolver();
    }

    void OnTriggerEnter(Collider outro)
    {
        if ((alvos & (1 << outro.gameObject.layer)) == 0) return;
        item.Devolver();                                  // aplique o dano antes desta linha; dois alvos no mesmo passo chamam duas vezes
    }
}
// fim: bala
