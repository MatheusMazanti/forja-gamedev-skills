// trecho: escala
using System;
using UnityEngine;

/// Quantos pixels vale uma unidade da interface, e quanto a área segura tira de cada lado.
public static class Escala
{
    /// densidade: pixels por dp no celular (Screen.dpi / 160); 1 no computador.
    public static float Unidade(float largura, float altura, float densidade = 1f, float opcao = 1f)
    {
        float maior = Math.Max(largura, altura), menor = Math.Min(largura, altura);
        float cabe = Math.Min(maior / 1280f, menor / 720f);                  // no monitor, o desenho de 1280x720 cresce até encostar
        return Math.Min(Math.Max(cabe, densidade) * opcao, menor / 360f);     // nunca menos de 360 unidades no lado curto
    }

    /// Margens em unidades. Screen.safeArea mede de baixo para cima; a interface, de cima para baixo.
    public static (float esquerda, float cima, float direita, float baixo) Margens(Rect segura, float largura, float altura, float unidade, float minima = 24f)
    {
        float Lado(float pixels) => Math.Max(minima, pixels / unidade);
        return (Lado(segura.x), Lado(altura - (segura.y + segura.height)), Lado(largura - (segura.x + segura.width)), Lado(segura.y));
    }

    /// Escala de um Canvas no mundo para ele ocupar sempre a mesma fração da altura da tela, a qualquer distância.
    public static float NoMundo(float distancia, float campoDeVisao, float alturaDoCanvas, float fracaoDaTela) =>
        2f * distancia * (float)Math.Tan(campoDeVisao * Math.PI / 360.0) * fracaoDaTela / alturaDoCanvas;
}
// fim: escala
