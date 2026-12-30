// trecho: mix
using System.Collections;
using UnityEngine;
using UnityEngine.Audio;

// O estado geral do som: menu abafado e aviso por cima da música. As camadas não passam por aqui.
public sealed class MixDaTrilha : MonoBehaviour
{
    [SerializeField] AudioMixer mixer;
    [SerializeField] AudioMixerSnapshot normal, menu, aviso; // menu: Lowpass na música; aviso: grupo da música em -6 dB
    [SerializeField] AudioSource avisos;                     // outro tocador, em outro grupo
    Coroutine baixando;

    void Start() => mixer.updateMode = AudioMixerUpdateMode.UnscaledTime; // senão a transição não anda com Time.timeScale em 0

    public void AbrirMenu(bool aberto) => (aberto ? menu : normal).TransitionTo(0.3f);

    public void Avisar(AudioClip som)
    {
        avisos.PlayOneShot(som);
        if (baixando != null) StopCoroutine(baixando); // o fim do aviso anterior não pode subir a música no meio deste
        baixando = StartCoroutine(Baixar(som.length));
    }

    IEnumerator Baixar(float segundos)
    {
        aviso.TransitionTo(0.1f);
        yield return new WaitForSecondsRealtime(segundos);
        normal.TransitionTo(0.5f);
    }
}
// fim: mix
