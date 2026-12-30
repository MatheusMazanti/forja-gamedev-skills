// trecho: perseguicao
using System;
using UnityEngine;

/// Câmera atrás de um veículo: a mola fica no ângulo e no recuo, e a posição sai deles. Ângulos em graus.
[Serializable]
public sealed class Perseguicao
{
    public float tempo = 0.25f;                      // s da mola
    public float recuo = 6f, folga = 1.5f;           // m parado, e quanto a mais na velocidade máxima
    public float altura = 2.2f;                      // m
    public float olhar = 0.4f;                       // s à frente
    public float velocidadeMaxima = 64f;             // m/s: 230 km/h
    public float pancada = 0.1f;                     // s que a mira leva para aceitar uma velocidade nova
    public float caminho = 0.5f;                     // na derrapagem, de 0 (atrás do bico) a 1 (atrás de onde o veículo vai)
    public float fovParado = 60f, fovNoMaximo = 78f; // graus na vertical, como em Camera.fieldOfView

    public Vector3 Posicao { get; private set; }
    public Vector3 Mira { get; private set; }
    public float Recuo { get; private set; }
    public float Fov { get; private set; }
    float angulo, vAngulo, vRecuo;
    Vector3 suave, vSuave;
    bool comecou;

    /// Ao começar e ao teleportar: atrás do veículo, sem deslizar até lá.
    public void Iniciar(float graus) { angulo = graus; Recuo = recuo; vAngulo = vRecuo = 0f; vSuave = Vector3.zero; comecou = false; }

    /// Uma vez por quadro. graus: o giro do veículo em Y. velocidade: nos eixos do mundo, em m/s.
    public void Passo(Vector3 alvo, float graus, Vector3 velocidade, float dt)
    {
        velocidade.y = 0f; // salto e buraco não balançam a mira
        float rapidez = Mathf.Clamp01(velocidade.magnitude / velocidadeMaxima);
        float desvio = Mathf.DeltaAngle(graus, Mathf.Atan2(velocidade.x, velocidade.z) * Mathf.Rad2Deg);
        if (Mathf.Abs(desvio) < 86f) graus += desvio * caminho * Mathf.Min(1f, velocidade.magnitude / 14f); // de ré e parado, vale só o bico
        // DeltaAngle vai pelo lado curto: sem ele, a câmera dá a volta quando o giro passa de 360 para 0.
        angulo = Mathf.SmoothDamp(angulo, angulo + Mathf.DeltaAngle(angulo, graus), ref vAngulo, tempo, Mathf.Infinity, dt);
        Recuo = Mathf.SmoothDamp(Recuo, recuo + folga * rapidez, ref vRecuo, tempo, Mathf.Infinity, dt);
        Posicao = alvo + Quaternion.Euler(0f, angulo, 0f) * new Vector3(0f, altura, -Recuo);
        // Na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20 graus de uma vez.
        suave = comecou ? Vector3.SmoothDamp(suave, velocidade, ref vSuave, pancada, Mathf.Infinity, dt) : velocidade;
        comecou = true;
        Mira = alvo + suave * olhar;
        Fov = Mathf.Lerp(fovParado, fovNoMaximo, Mathf.Pow(Mathf.Clamp01(suave.magnitude / velocidadeMaxima), 1.5f));
    }
}
// fim: perseguicao
