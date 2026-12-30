// trecho: zona
using Unity.Cinemachine;
using UnityEngine;

// Em um colisor com Is Trigger: enquanto o jogador estiver dentro, esta câmera manda, e a troca é misturada pelo CinemachineBrain.
public sealed class ZonaDeCamera : MonoBehaviour
{
    [SerializeField] CinemachineCamera cam;
    [SerializeField] int prioridade = 20; // acima da câmera do jogador, que fica em 10

    void OnTriggerEnter(Collider quem) { if (quem.CompareTag("Player")) cam.Priority = prioridade; }
    void OnTriggerExit(Collider quem) { if (quem.CompareTag("Player")) cam.Priority = 0; }
}
// fim: zona
