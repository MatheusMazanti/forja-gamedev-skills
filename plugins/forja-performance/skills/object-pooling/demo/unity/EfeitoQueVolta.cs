// trecho: efeito
using UnityEngine;

/// Devolve o efeito quando a última partícula morre. Vai no objeto do ParticleSystem principal, junto do ItemDePiscina.
[RequireComponent(typeof(ParticleSystem), typeof(ItemDePiscina))]
public sealed class EfeitoQueVolta : MonoBehaviour
{
    void Awake()
    {
        var principal = GetComponent<ParticleSystem>().main;
        principal.loop = false;                                   // em laço, ele nunca termina e nunca volta
        principal.playOnAwake = true;
        principal.stopAction = ParticleSystemStopAction.Callback; // Destroy tiraria o objeto da piscina; Disable não a avisaria
    }

    void OnParticleSystemStopped() => GetComponent<ItemDePiscina>().Devolver();
}
// fim: efeito
