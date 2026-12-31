// trecho: componente
using UnityEngine;
using UnityEngine.AI;
using UnityEngine.Events;

[RequireComponent(typeof(NavMeshAgent))]
public sealed class InimigoNavMesh : MonoBehaviour
{
    [SerializeField] Transform jogador;
    [SerializeField] Transform olhos;            // objeto vazio na altura dos olhos, filho do inimigo
    [SerializeField] Transform[] patrulha;       // vazio: fica de guarda onde nasceu, e volta para lá
    [SerializeField] LayerMask paredes = 1;      // só o cenário; a layer Default é o bit 1
    [SerializeField] float alturaDoPeito = 1.2f; // m, no jogador: é onde os olhos miram
    [SerializeField] float giro = 720f;          // graus/s: meia-volta em 0,25 s, antes do fim do aviso
    [SerializeField] Animator animator;
    [SerializeField] AjusteDoInimigo ajuste = new AjusteDoInimigo();
    [SerializeField] UnityEvent acertou;         // ligue na vida do jogador

    static readonly int Estado = Animator.StringToHash("Estado"), Velocidade = Animator.StringToHash("Velocidade");

    NavMeshAgent agente;
    CerebroDoInimigo cerebro;
    VezDeAtacar vez;
    System.Action aoAcertar;
    Vector3 pedido;
    bool pediu, parede;
    float proximaVista, proximoPedido;

    public float Alerta => cerebro.Alerta;       // 0 a 1, para o ícone em cima da cabeça
    /// Para inimigo criado durante o jogo: o prefab não enxerga o jogador nem a vida dele, que estão na cena.
    public void Vigiar(Transform alvo, System.Action aoAcertar) { jogador = alvo; this.aoAcertar = aoAcertar; }
    public void Ferir(Vector3 deOnde) => cerebro.Ferir(deOnde); // chame em todo dano, com a posição de quem bateu
    public void Morrer() => cerebro.Morrer();    // chame quando a vida dele chegar a 0
    public void Atordoar(float segundos) => cerebro.Atordoar(segundos);

    void Awake()
    {
        agente = GetComponent<NavMeshAgent>();
        agente.acceleration = 40f;   // m/s²: com os 8 de fábrica, ele leva meio segundo para chegar a 4 m/s
        agente.angularSpeed = giro;
    }

    void OnEnable() // e não no Start: um inimigo reaproveitado de uma piscina recomeça do zero
    {
        GrupoDeInimigos grupo = GetComponentInParent<GrupoDeInimigos>();
        vez = grupo != null ? grupo.Vez : new VezDeAtacar();
        var rota = new Vector3[Mathf.Max(1, patrulha.Length)];
        rota[0] = transform.position;
        for (int i = 0; i < patrulha.Length; i++) rota[i] = patrulha[i].position;
        cerebro = new CerebroDoInimigo(ajuste, vez, rota);
        cerebro.Mudou += AoMudar;
        cerebro.Acertou += () => { acertou.Invoke(); aoAcertar?.Invoke(); };
        AoMudar(cerebro.Estado);
        agente.enabled = true;
        parede = true; // até o primeiro raio, ele não vê nada
        pediu = false;
        proximaVista = Time.time + Random.value * 0.1f; // espalha os raios do grupo por quadros diferentes
    }

    void OnDisable() => vez.Soltar(cerebro); // sumiu da cena: a vez volta na hora

    void Update()
    {
        if (cerebro.Estado == EstadoDoInimigo.Morto || !agente.isOnNavMesh) return;
        if (Time.time >= proximaVista) { proximaVista = Time.time + 0.1f; parede = jogador == null || TemParede(); } // 10 vezes por segundo; o resto roda todo quadro

        Vector3 aqui = transform.position;
        bool chegou = pediu && pedido == cerebro.Destino && !agente.pathPending && agente.remainingDistance <= agente.stoppingDistance + 0.1f;
        cerebro.Passo(new Sentidos { posicao = aqui, frente = transform.forward, jogador = jogador != null ? jogador.position : aqui, parede = parede, chegou = chegou }, Time.deltaTime);
        if (cerebro.Estado == EstadoDoInimigo.Morto) return; // o próprio golpe pode matá-lo, com dano de volta
        Andar();
        if (animator != null) animator.SetFloat(Velocidade, agente.velocity.magnitude, 0.1f, Time.deltaTime);
    }

    void Andar()
    {
        bool anda = cerebro.Velocidade > 0f;
        agente.updateRotation = anda;
        agente.isStopped = !anda;
        if (!anda)
        {
            agente.velocity = Vector3.zero; // para na hora; sem isto ele desliza durante o aviso
            if (cerebro.Encara) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(cerebro.Frente), giro * Time.deltaTime);
            return;
        }
        agente.speed = cerebro.Velocidade;
        if (agente.pathPending || Time.time < proximoPedido || (pediu && pedido == cerebro.Destino)) return; // pedir no meio da conta a recomeça, e o caminho nunca sai
        proximoPedido = Time.time + 0.2f; // no máximo 5 caminhos por segundo, mesmo com o jogador correndo
        pedido = cerebro.Destino;
        pediu = agente.SetDestination(pedido);
    }

    bool TemParede()
    {
        Vector3 ate = jogador.position + Vector3.up * alturaDoPeito - olhos.position;
        return Physics.Raycast(olhos.position, ate, ate.magnitude, paredes, QueryTriggerInteraction.Ignore);
    }

    void AoMudar(EstadoDoInimigo novo)
    {
        if (animator != null) animator.SetInteger(Estado, (int)novo);
        if (novo == EstadoDoInimigo.Morto) agente.enabled = false; // o corpo caído não empurra nem bloqueia os outros
    }

    // Selecione o inimigo e ligue os Gizmos: amarelo é a visão, vermelho é o golpe, branco é onde ele percebe de qualquer lado.
    void OnDrawGizmosSelected()
    {
        Gizmos.color = Color.yellow; Leque(ajuste.visao, ajuste.cone);
        Gizmos.color = Color.red; Leque(ajuste.alcance, ajuste.arco);
        Gizmos.color = Color.white; Gizmos.DrawWireSphere(transform.position, ajuste.perto);
        if (cerebro == null || jogador == null) return; // daqui em diante, só com o jogo rodando
        Gizmos.color = parede ? Color.black : Color.green;
        Gizmos.DrawLine(olhos.position, jogador.position + Vector3.up * alturaDoPeito);
    }

    void Leque(float raio, float graus)
    {
        Vector3 centro = transform.position, antes = centro;
        for (int i = 0; i <= 12; i++)
        {
            Vector3 ponta = centro + Quaternion.Euler(0f, graus * (i / 12f - 0.5f), 0f) * transform.forward * raio;
            Gizmos.DrawLine(antes, ponta);
            antes = ponta;
        }
        Gizmos.DrawLine(antes, centro);
    }
}
// fim: componente
