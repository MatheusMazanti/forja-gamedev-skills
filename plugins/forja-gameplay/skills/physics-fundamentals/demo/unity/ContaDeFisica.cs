// trecho: conta
using System;

/// As contas que decidem antes de abrir o editor. Metros, segundos e quilos.
public static class ContaDeFisica
{
    /// Abaixo desta velocidade, a parede segura sem CCD. tamanho: o do objeto na direção em que ele anda.
    public static float LimiteDaParede(float tamanho, float parede, float passo) => (tamanho + parede) / (2f * passo);
    /// Abaixo desta, um gatilho da mesma espessura sempre enxerga. CCD não vale para gatilho.
    public static float LimiteDoGatilho(float tamanho, float parede, float passo) => (tamanho + parede) / passo;
    /// De cada 1, quantos passam a esta velocidade.
    public static float Escapa(float velocidade, float limite) => Math.Max(0f, 1f - limite / velocidade);

    /// Impulso (N·s) para o corpo subir tantos metros, já com o desconto do passo: a Unity soma a gravidade antes de andar.
    public static float ImpulsoParaAltura(float massa, float altura, float gravidade, float passo)
    {
        float d = gravidade * passo;
        return massa * (d + (float)Math.Sqrt(d * d + 8f * gravidade * altura)) * 0.5f;
    }
    /// Quanto da explosão chega a esta distância: 1 no centro, 0 na borda.
    public static float QuedaDaExplosao(float distancia, float raio) => raio <= 0f ? 0f : Math.Clamp(1f - distancia / raio, 0f, 1f);
}
// fim: conta
