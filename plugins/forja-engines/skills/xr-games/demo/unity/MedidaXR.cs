// trecho: medida
using System.Collections.Generic;
using UnityEngine;

/// Tamanho em graus, lugar do painel, altura de quem joga sentado e taxa do aparelho: a conta, sem a cena.
public static class MedidaXR
{
    /// Quanto um objeto de `tamanho` metros ocupa da vista, e o contrário.
    public static float EmGraus(float tamanho, float distancia) => 2f * Mathf.Atan(tamanho / 2f / distancia) * Mathf.Rad2Deg;
    public static float EmMetros(float graus, float distancia) => 2f * distancia * Mathf.Tan(graus / 2f * Mathf.Deg2Rad);

    /// Na direção em que a pessoa está virada, e um pouco abaixo dos olhos. A inclinação da cabeça não conta: quem abre o menu olhando para o chão não quer o menu no chão.
    public static Vector3 NaFrente(Vector3 olhos, Vector3 frente, float distancia, float abaixo)
    {
        var plano = new Vector3(frente.x, 0f, frente.z).normalized;
        return olhos + plano * (distancia * Mathf.Cos(abaixo * Mathf.Deg2Rad)) + Vector3.down * (distancia * Mathf.Sin(abaixo * Mathf.Deg2Rad));
    }

    /// m para subir quem joga sentado até a altura em que o jogo foi desenhado. Quem já é mais alto fica como está.
    public static float SubirSentado(float olhos, float alturaDoJogo) => Mathf.Max(0f, alturaDoJogo - olhos);
}
// fim: medida
