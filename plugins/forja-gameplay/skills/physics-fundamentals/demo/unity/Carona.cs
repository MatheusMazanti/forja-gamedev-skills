// trecho: carona
using UnityEngine;

/// Quanto a plataforma andou desde a última pergunta. O personagem anda no Update, e ela, no FixedUpdate: somar o passo da física em cada quadro, a 144 Hz, daria 2,9 vezes o certo.
public sealed class Carona
{
    object quem;
    Vector3 ultima;

    /// plataforma null: não está em cima de nenhuma. No quadro em que pisa, ainda não andou nada com ela.
    public Vector3 Gastar(object plataforma, Vector3 agora)
    {
        Vector3 andou = plataforma != null && ReferenceEquals(plataforma, quem) ? agora - ultima : Vector3.zero;
        quem = plataforma; ultima = agora;
        return andou;
    }
}
// fim: carona
