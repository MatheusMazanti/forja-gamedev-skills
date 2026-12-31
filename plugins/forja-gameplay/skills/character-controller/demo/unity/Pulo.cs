// trecho: pulo
using System;

/// Pulo por altura e tempo, com tolerância de borda, memória do botão e altura variável. Para cima é positivo.
[Serializable]
public sealed class Pulo
{
    public float altura = 2.2f;         // m
    public float ateTopo = 0.36f;       // s
    public float queda = 0.28f;         // s: menor que a subida
    public float alturaMinima = 0.7f;   // m, soltando o botão cedo
    public float borda = 0.10f;         // s em que ainda dá para pular depois de sair do chão
    public float memoria = 0.12f;       // s em que o botão apertado cedo continua valendo
    public float quedaMaxima = 22f;     // m/s

    public float Velocidade { get; private set; }
    public bool Pulando { get; private set; }
    float tBorda, tBotao;

    public void Apertar() => tBotao = memoria;
    public void BaterNoTeto() => Velocidade = Math.Min(Velocidade, 0f);

    /// Avança um passo e devolve quanto subir (ou descer) em metros.
    public float Passo(bool noChao, bool segurando, float dt)
    {
        float gSobe = 2f * altura / (ateTopo * ateTopo), gDesce = 2f * altura / (queda * queda);
        noChao &= Velocidade <= 0f;     // subindo, o "no chão" é do passo anterior: em 2D, a Unity ainda responde que sim logo depois do pulo
        tBorda = noChao ? borda : tBorda - dt;
        if (noChao) { Velocidade = 0f; Pulando = false; }
        if (tBotao > 0f && tBorda > 0f)
        {
            Velocidade = gSobe * ateTopo;
            tBotao = tBorda = 0f;       // sem zerar os dois, um aperto vira dois pulos
            Pulando = true;
        }
        tBotao -= dt;
        if (Pulando && !segurando) Velocidade = Math.Min(Velocidade, (float)Math.Sqrt(2f * gSobe * alturaMinima));
        float antes = Velocidade;
        Velocidade = Math.Max(antes - (antes > 0f ? gSobe : gDesce) * dt, -quedaMaxima);
        return (antes + Velocidade) * 0.5f * dt; // média das duas velocidades: a altura sai igual em qualquer taxa
    }
}
// fim: pulo
