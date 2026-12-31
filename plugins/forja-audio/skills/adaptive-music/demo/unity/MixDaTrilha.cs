// trecho: mix
using UnityEngine;
using UnityEngine.Audio;

// O estado geral do som: menu abafado e aviso por cima da música. As camadas não passam por aqui.
public sealed class MixDaTrilha : MonoBehaviour
{
    [SerializeField] AudioMixer mixer;
    [SerializeField] AudioMixerSnapshot normal, menu, aviso; // menu: Lowpass na música; aviso: grupo da música em -6 dB
    [SerializeField] AudioSource avisos;                     // outro tocador, em outro grupo
    readonly EstadoDoMix estado = new EstadoDoMix();
    Mix atual;

    void Start() => mixer.updateMode = AudioMixerUpdateMode.UnscaledTime; // senão a transição não anda com Time.timeScale em 0

    public void AbrirMenu(bool aberto) => estado.menu = aberto;

    public void Avisar(AudioClip som)
    {
        avisos.PlayOneShot(som);
        estado.Avisar(Time.unscaledTime, som.length);
    }

    void Update()
    {
        Mix novo = estado.Em(Time.unscaledTime);
        if (novo == atual) return;
        if (novo == Mix.Aviso) aviso.TransitionTo(0.1f);
        else if (novo == Mix.Menu) menu.TransitionTo(0.3f);
        else normal.TransitionTo(atual == Mix.Aviso ? 0.5f : 0.3f);
        atual = novo;
    }
}
// fim: mix
