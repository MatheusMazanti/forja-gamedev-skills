// trecho: cadencia
using System;

/// Casa a mistura dos clipes e a velocidade de reprodução com a velocidade real, para o pé não patinar.
[Serializable]
public sealed class Cadencia
{
    // Um valor por clipe, na ordem da Blend Tree: parado, andar, correr. Meça os seus: estes são do boneco de teste.
    public float[] velocidades = { 0f, 1.5f, 4f };   // m/s em que cada clipe foi feito
    public float[] duracoes = { 2f, 0.8f, 0.6f };    // s de cada clipe
    public float minima = 0.6f, maxima = 1.6f;       // fora disto, o clipe é outro
    public float meiaVida = 0.08f;                   // s: metade do caminho até a mistura nova

    public float Mistura { get; private set; }       // parâmetro da Blend Tree, em m/s
    public float Passada { get; private set; } = 1f; // multiplicador de velocidade do estado

    public void Passo(float velocidade, float dt)
    {
        // Abaixo da velocidade do clipe de andar, primeiro ele toca mais devagar. Só depois entra o clipe parado.
        float andar = velocidades[1], alvo = velocidade < andar ? Math.Min(velocidade / minima, andar) : Math.Min(velocidade, velocidades[velocidades.Length - 1]);
        Mistura = Suavizar(Mistura, alvo, meiaVida, dt);
        if (velocidade < 0.01f && Mistura < 0.001f) Mistura = 0f; // a suavização nunca chega: o clipe de andar continuaria tocando com peso mínimo
        float feita = VelocidadeDa(Mistura);
        Passada = feita < 0.01f ? 1f : Math.Min(maxima, Math.Max(minima, velocidade / feita));
    }

    /// Velocidade em que o pé recua com dois clipes misturados. Não é a média das duas: o clipe mais longo pesa mais.
    public float VelocidadeDa(float mistura)
    {
        int i = 1;
        while (i < velocidades.Length - 1 && mistura > velocidades[i]) i++;
        float w = Math.Min(1f, Math.Max(0f, (mistura - velocidades[i - 1]) / (velocidades[i] - velocidades[i - 1])));
        float ciclo = (1f - w) * duracoes[i - 1] + w * duracoes[i];
        return ((1f - w) * velocidades[i - 1] * duracoes[i - 1] + w * velocidades[i] * duracoes[i]) / ciclo;
    }

    /// Mesma resposta a 30 e a 144 FPS, ao contrário de Lerp(a, b, 0.1f) por quadro.
    public static float Suavizar(float atual, float alvo, float meiaVida, float dt) => alvo + (atual - alvo) * (float)Math.Pow(2, -dt / meiaVida);
}
// fim: cadencia
