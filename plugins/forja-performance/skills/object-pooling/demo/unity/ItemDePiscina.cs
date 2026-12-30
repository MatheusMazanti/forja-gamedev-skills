// trecho: item
using UnityEngine;

/// O script do jogo que guarda estado (vida, alvo, cor, temporizador) implementa isto e zera tudo.
public interface IReinicia { void Reiniciar(); }

/// Vai na raiz do prefab. Zera o que a Unity guarda de uma vida para a outra.
[DisallowMultipleComponent]
public sealed class ItemDePiscina : MonoBehaviour
{
    Piscina dona;
    Vector3 escala;
    Rigidbody corpo;
    Rigidbody2D corpo2D;
    TrailRenderer[] trilhas;
    ParticleSystem[] particulas;
    IReinicia[] estados;

    public void Devolver() { if (dona) dona.Devolver(this); else Destroy(gameObject); } // sem piscina, o prefab ainda serve
    /// Quem guarda referência a este objeto guarda junto a Vez. Quando Vale(vez) dá falso, ele já é outro.
    public int Vez => dona ? dona.Uso.Vez(this) : 0;
    public bool Vale(int vez) => !dona || dona.Uso.Vale(this, vez);

    internal void Preparar(Piscina piscina) // procura os componentes uma vez só, no carregamento
    {
        dona = piscina;
        escala = transform.localScale;
        TryGetComponent(out corpo);
        TryGetComponent(out corpo2D);
        trilhas = GetComponentsInChildren<TrailRenderer>(true);
        particulas = GetComponentsInChildren<ParticleSystem>(true);
        estados = GetComponentsInChildren<IReinicia>(true);
    }

    internal void Acordar(Vector3 onde, Quaternion giro)
    {
        transform.SetPositionAndRotation(onde, giro);    // ainda desligado: a física não vê o salto
        transform.localScale = escala;
        foreach (var e in estados) e.Reiniciar();
        gameObject.SetActive(true);                      // aqui roda o OnEnable: nada abaixo mexe na velocidade que ele deu
        foreach (var t in trilhas) t.Clear();            // depois de mudar de lugar: senão um risco liga a morte ao nascimento
        foreach (var p in particulas) { p.Clear(false); if (p.main.playOnAwake) p.Play(false); }
    }

    internal void Guardar()
    {
        if (corpo && !corpo.isKinematic) corpo.linearVelocity = corpo.angularVelocity = Vector3.zero;
        if (corpo2D) { corpo2D.linearVelocity = Vector2.zero; corpo2D.angularVelocity = 0f; }
        transform.SetParent(dona.transform, false);      // solta a flecha do inimigo em que ela cravou
        gameObject.SetActive(false);                     // para Update, corrotinas, física e desenho
    }

    void OnDestroy() { if (dona) dona.Uso.Esquecer(this); }
}
// fim: item
