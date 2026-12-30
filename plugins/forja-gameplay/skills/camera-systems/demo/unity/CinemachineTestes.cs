using NUnit.Framework;
using UnityEngine;

// Só para projeto com a Cinemachine: CamerasCinemachine não compila sem o pacote. Os outros testes estão em CameraTestes.cs.
public class CinemachineTestes
{
    // A conta de amortecimento da Cinemachine 3.1, lida no pacote: a cada quadro, sobra 0,01 elevado a (dt ÷ Damping).
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void ODampingDaCinemachineEquivaleAMola(int fps)
    {
        float dt = 1f / fps, anda = 1f - Mathf.Pow(0.01f, dt / CamerasCinemachine.Damping(0.25f)), alvo = 0f, cam = 0f, x = 0f;
        for (int i = 0; i < fps * 5; i++) { alvo += 0.8f * Mathf.Rad2Deg * dt; cam += (alvo - cam) * anda; }
        Assert.That(alvo - cam, Is.EqualTo(11.1f).Within(0.5f), "graus que a Cinemachine abre em curva de 0,8 rad/s");
        for (int i = 0; i < Mathf.RoundToInt(fps * 0.3f); i++) x += (10f - x) * anda;
        Assert.That(x, Is.EqualTo(6.92f).Within(0.1f), "metros de 10 que a Cinemachine anda em 0,3 s");
    }

    // A ordem do CinemachinePositionComposer 3.1: soma a antecipação, tira a zona morta e amortece o resto.
    [TestCase(30)] [TestCase(60)] [TestCase(144)]
    public void DeLadoATelaMostraMaisAFrente(int fps)
    {
        const float tela = 17.8f, zona = 0.09f, v = 6f;
        float dt = 1f / fps, anda = 1f - Mathf.Pow(0.01f, dt / CamerasCinemachine.Damping(0.2f)), alvo = 0f, cam = 0f;
        for (int i = 0; i < fps * 5; i++)
        {
            alvo += v * dt;
            cam += Mathf.Max(0f, alvo + v * CamerasCinemachine.OlharAFrente(0.13f, tela, zona, v, 0.2f) - zona * tela / 2f - cam) * anda;
        }
        Assert.That((cam - alvo) / tela, Is.InRange(0.12f, 0.15f), "fração da tela que a Cinemachine mostra a mais à frente");
    }
}
