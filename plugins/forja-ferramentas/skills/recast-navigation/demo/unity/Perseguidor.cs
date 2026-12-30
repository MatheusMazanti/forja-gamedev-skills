// trecho: perseguidor
using UnityEngine;
using UnityEngine.AI;

/// Leva o NavMeshAgent até o alvo. Leia Situacao para escolher o que o inimigo faz.
[RequireComponent(typeof(NavMeshAgent))]
public sealed class Perseguidor : MonoBehaviour
{
    [SerializeField] Transform alvo;
    [SerializeField] Percurso percurso = new Percurso();
    [SerializeField] float desvioAte = 20f; // m do alvo até onde vale desviar dos outros
    [SerializeField] Situacao agora;        // para acompanhar no Inspector

    static int criados;
    NavMeshAgent agente;
    int indice;
    bool aceito;

    public Situacao Situacao => agora;
    /// Falso assim que se sabe que o caminho para antes do alvo, muito antes de o inimigo chegar lá.
    public bool Alcanca => agente.pathStatus == NavMeshPathStatus.PathComplete;
    public void Seguir(Transform novo) => alvo = novo;

    void Awake()
    {
        agente = GetComponent<NavMeshAgent>();
        agente.stoppingDistance = percurso.chegada - 0.1f; // para um pouco antes da borda, e não em cima dela
        indice = criados++;
        agente.avoidancePriority = 30 + indice % 40;       // todos com a mesma prioridade empacam na porta
    }

    void OnEnable() // e não no Awake: quem volta de uma piscina começa do zero
    {
        percurso.Comecar(indice);
        aceito = true;
    }

    void Update()
    {
        if (!alvo || !agente.isOnNavMesh) return; // fora do navmesh, ler ou mudar o caminho dá erro no Console
        var leitura = new Leitura
        {
            posicao = transform.position,
            alvo = alvo.position,
            resta = agente.remainingDistance,
            pendente = agente.pathPending,
            parcial = agente.pathStatus == NavMeshPathStatus.PathPartial,
            semCaminho = !aceito || agente.pathStatus == NavMeshPathStatus.PathInvalid,
        };
        if (percurso.Passo(leitura, Time.deltaTime)) aceito = agente.SetDestination(leitura.alvo);
        agora = percurso.Agora;
        agente.isStopped = agora == Situacao.Chegou || agora == Situacao.SemAcesso; // parado de verdade: o empurrão dos vizinhos não o faz andar
        bool perto = Vector3.Distance(leitura.posicao, leitura.alvo) < desvioAte;
        agente.obstacleAvoidanceType = perto ? ObstacleAvoidanceType.GoodQualityObstacleAvoidance : ObstacleAvoidanceType.NoObstacleAvoidance;
    }
}
// fim: perseguidor
