// trecho: corpo
using UnityEngine;
using UnityEngine.AI;

/// Quem anda é o CharacterController, com gravidade e colisão. O agente só diz para onde ir no plano.
[RequireComponent(typeof(NavMeshAgent), typeof(CharacterController))]
public sealed class CorpoDoAgente : MonoBehaviour
{
    NavMeshAgent agente;
    CharacterController corpo;
    float queda; // m/s, para baixo é negativo

    void Awake()
    {
        agente = GetComponent<NavMeshAgent>();
        corpo = GetComponent<CharacterController>();
        agente.updatePosition = false; // sem isto, os dois escrevem no mesmo transform e o corpo treme
    }

    void Update()
    {
        float dt = Time.deltaTime;
        Vector3 rumo = agente.isOnNavMesh && !agente.isStopped ? agente.desiredVelocity : Vector3.zero;
        rumo.y = 0f;                                 // a altura é da gravidade e do piso, não do navmesh
        queda = corpo.isGrounded ? -Mathf.Max(2f, rumo.magnitude) : queda + Physics.gravity.y * dt; // empurra para o chão: ele desce a rampa sem quicar
        corpo.Move((rumo + Vector3.up * queda) * dt);
        agente.nextPosition = transform.position;    // a parede ou um empurrão segurou o corpo: o caminho continua de onde ele está
    }
}
// fim: corpo
