// trecho: velocidade
using UnityEngine;

/// A velocidade da física interpolada para o quadro, como o transform já vem.
/// Crua, ela muda só a cada passo da física, e a câmera que mira pela velocidade anda em degraus.
public sealed class VelocidadeNoQuadro
{
    Vector3 antes, agora;

    public void Fisica(Vector3 velocidade) { antes = agora; agora = velocidade; } // uma vez por FixedUpdate

    /// tempo, tempoFixo e passo: Time.time, Time.fixedTime e Time.fixedDeltaTime.
    public Vector3 Em(float tempo, float tempoFixo, float passo) => Vector3.Lerp(antes, agora, (tempo - tempoFixo) / passo);
}
// fim: velocidade
