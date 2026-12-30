// trecho: botao-guardado
using System;

/// Lembra de um aperto por um tempo curto e o entrega uma vez. Quem aperta pulo um pouco antes de pousar quis pular.
/// Serve também para a tolerância de borda: marque a cada passo no chão, com guardar em 0,10.
[Serializable]
public sealed class BotaoGuardado
{
    public float guardar = 0.12f; // s
    float quando = float.NegativeInfinity;

    /// agora: Time.time, tanto no Update quanto no FixedUpdate.
    public void Marcar(float agora) => quando = agora;
    public bool Valendo(float agora) => agora - quando <= guardar;
    public void Esquecer() => quando = float.NegativeInfinity;

    /// Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto, e um toque vale uma ação.
    public bool Consumir(float agora)
    {
        bool sim = Valendo(agora);
        if (sim) Esquecer();
        return sim;
    }
}
// fim: botao-guardado
