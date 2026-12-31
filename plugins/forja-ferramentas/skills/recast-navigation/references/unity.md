# Recast Navigation na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) até a 6.7 LTS (6000.7), com o pacote AI Navigation 2.0 (2.0.17 em 30/12/2026).

O navmesh, o caminho e o desvio já são da Unity. O que falta é decidir quando pedir outro caminho e saber se o agente chegou, travou ou não tem como chegar. Essa decisão fica em `Percurso.cs`, sem componente nenhum, testada a 30, 60 e 144 quadros por segundo com um agente de mentira: [demo/unity/PercursoTestes.cs](../demo/unity/PercursoTestes.cs) serve também no Edit Mode do seu projeto.

## O que ligar no editor

Instale *AI Navigation* em *Window → Package Management → Package Manager*. Depois:

| Onde | Campo | Valor |
|---|---|---|
| *Window → AI → Navigation*, aba *Agents* | *Radius*, *Height*, *Step Height*, *Max Slope* | 0,5; 1,75; 0,25; 45 |
| *NavMesh Surface*, em um objeto vazio na origem | *Use Geometry* | *Physics Colliders* |
| | *Include Layers* | só o cenário |
| | *Voxel Size* | não mexa: o padrão é 1/3 do raio |
| | *Tile Size* | 128, se for assar em jogo ou usar muito *Carve*; senão, o padrão de 256 |
| *NavMesh Agent*, no inimigo | *Radius*, *Height* | 0,5 e 1,75, de novo |
| | *Speed*, *Angular Speed* | 4; 720 |
| | *Acceleration* | 40: no padrão 8, a 4 m/s, ele precisa de 1 m para parar |

Aperte *Bake*. O azul precisa parar a 0,5 m das paredes e cobrir as rampas de até 45°.

Quem é muito maior ou menor pede outro tipo em *Agent Types* e outro *NavMesh Surface*, um por tipo.

## Percurso.cs, a decisão

```csharp demo/unity/Percurso.cs#percurso
using System;
using UnityEngine;

public enum Situacao { Calculando, Andando, Chegou, SemAcesso, SemCaminho, Travou }

/// O que se lê do NavMeshAgent em um quadro.
public struct Leitura
{
    public Vector3 posicao, alvo;
    public float resta;                          // remainingDistance: metros que faltam pelo caminho
    public bool pendente, parcial, semCaminho;
}

/// Decide quando pedir outro caminho e diz se o agente chegou, travou ou não tem como chegar.
[Serializable]
public sealed class Percurso
{
    public float raio = 0.5f;           // m, o do agente
    public float chegada = 0.6f;        // m que ainda podem faltar
    public float folga = 0.3f;          // m a mais para voltar a andar: sem ela, ele treme na borda da chegada
    public float intervalo = 0.25f;     // s entre dois caminhos
    public float semAcesso = 1f;        // s entre dois caminhos quando não há como chegar: essa busca percorre o mapa inteiro
    public float alvoAndou = 0.5f;      // m que o alvo anda até valer um caminho novo
    public float paciencia = 1f;        // s sem sair do lugar até contar como travado
    public int grupo = 10;              // quantos vão para o mesmo alvo

    public Situacao Agora { get; private set; }
    /// Raio do círculo que o grupo parado ocupa em volta do alvo, com 30% de chão vazio: 4,2 m para 50 agentes.
    public float EmVolta => Mathf.Max(chegada, raio * Mathf.Sqrt(grupo / 0.7f));

    Vector3 pedido, ancora;
    float relogio, desdePedido, parado, parouCom;
    bool pediu, esperando;

    /// Espalha os pedidos no tempo: cem agentes criados juntos não calculam no mesmo quadro.
    public void Comecar(int indice)
    {
        relogio = (float)(indice * 0.618034 % 1.0) * intervalo;
        parado = 0f;
        pediu = esperando = false;
        Agora = Situacao.Calculando;
    }

    /// Chame uma vez por quadro. Devolve true quando é hora de SetDestination(l.alvo).
    public bool Passo(in Leitura l, float dt)
    {
        Agora = Avaliar(l, dt);
        desdePedido += dt;
        relogio += dt;
        if (relogio < intervalo) return false;
        relogio %= intervalo;
        if (l.pendente || !Precisa(l)) return false; // pedir de novo no meio da conta a recomeça, e o caminho nunca sai
        if (!pediu) ancora = l.posicao;
        if (!pediu || Mudou(l)) parouCom = chegada; // alvo em outro lugar: quem estava na fila tenta chegar mais perto
        pedido = l.alvo;
        desdePedido = 0f;
        return pediu = esperando = true;
    }

    bool Precisa(in Leitura l)
    {
        if (!pediu) return true;
        if (l.parcial || l.semCaminho || Agora == Situacao.Travou) return desdePedido >= semAcesso;
        return Mudou(l) || (Agora == Situacao.Chegou && Saiu(l)); // o alvo andou, ou empurraram quem já tinha chegado
    }

    Situacao Avaliar(in Leitura l, float dt)
    {
        if (!pediu) return Situacao.Calculando;
        if (l.pendente) return Agora;            // durante a conta, resta vale 0 ou é do caminho velho
        bool resposta = esperando, estava = Agora == Situacao.Chegou || Agora == Situacao.SemAcesso;
        esperando = false;
        if (l.semCaminho && (resposta || !estava)) return Situacao.SemCaminho;
        if (l.resta > (estava ? parouCom + folga : chegada))
        {
            if (Saiu(l)) { ancora = l.posicao; parado = 0f; return Situacao.Andando; }
            parado += dt;
            if (parado < paciencia) return Agora == Situacao.Travou ? Situacao.Travou : Situacao.Andando;
            if (l.resta > EmVolta) return Situacao.Travou;
            parouCom = l.resta;                  // parou na fila de quem já chegou: vale como chegada
        }
        if (!estava || resposta) ancora = l.posicao;
        parado = 0f;
        return l.parcial ? Situacao.SemAcesso : Situacao.Chegou;
    }

    bool Mudou(in Leitura l) => Vector3.Distance(l.alvo, pedido) > alvoAndou;
    bool Saiu(in Leitura l) => Vector3.ProjectOnPlane(l.posicao - ancora, Vector3.up).magnitude > raio;
}
```

## Perseguidor.cs, no inimigo

```csharp demo/unity/Perseguidor.cs#perseguidor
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
```

`Perseguidor` serve para quem só persegue, como um zumbi ou um bicho de estimação. **Não o ponha junto com o `InimigoNavMesh` de `enemy-ai`:** aquele já leva o agente, com patrulha e despiste, e os dois brigariam pelo mesmo `NavMeshAgent`.

Leia `Situacao` no script que decide o que o inimigo faz:

| Situação | Quando | O que o inimigo faz |
|---|---|---|
| `Calculando` | o primeiro caminho ainda não saiu | espera |
| `Andando` | | anda; passe `agente.velocity` para a animação |
| `Chegou` | faltam 0,6 m ou menos, ou ele parou na fila de quem já chegou | ataca |
| `SemAcesso` | parou no ponto mais próximo de um alvo que não dá para alcançar | atira, provoca ou desiste |
| `SemCaminho` | não há navmesh perto do alvo | volta para a ronda |
| `Travou` | passou 1 s sem sair do lugar | nada: ele já pede outro caminho por segundo. Se durar 3 s, desista do alvo |

`Alcanca` dá falso assim que o caminho parcial sai, antes de o inimigo andar até o fim dele.

Em `grupo`, ponha quantos vão para o mesmo alvo. Com 50, quem parar a até 4,2 m conta como chegado; com 1, só vale a chegada.

Em `chegada`, os 0,6 m servem para um ponto no chão. Se o alvo tem corpo, os dois se encostam antes disso, e o inimigo empurra sem nunca chegar: use a soma dos dois raios mais 0,2, como 1,2 m para dois corpos de 0,5.

## Quem manda na posição

Só um componente pode mover o objeto. Escolha a linha:

| O inimigo | Faça |
|---|---|
| só anda | nada: o agente move o `transform` |
| dispara gatilho ou empurra caixa | `Rigidbody` com *Is Kinematic* ligado e *Interpolate* em *None*; com interpolação, ele anda mais devagar que *Speed* |
| tem gravidade, leva empurrão, esbarra em parede móvel | `CharacterController` e o script abaixo, sem `Rigidbody` |
| vira ragdoll ou é arremessado | desligue o agente e o *Is Kinematic*. Ao levantar, ligue os dois, ache o chão com `NavMesh.SamplePosition` (distância de 3,5 m, duas vezes a altura) e chame `Warp` |

```csharp demo/unity/CorpoDoAgente.cs#corpo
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
```

No `CharacterController`: *Radius* 0,4, *Height* 1,75, *Slope Limit* 45 e *Step Offset* 0,3, que precisa ser maior que o *Step Height* do navmesh. A origem do objeto fica nos pés.

## Mapa que muda

| O que muda | Use |
|---|---|
| porta que fecha, caixa que cai | *NavMesh Obstacle* com *Carve* e *Carve Only Stationary*: fura o navmesh quando para, sem assar de novo |
| carro, jogador | *NavMesh Obstacle* sem *Carve*: os agentes só desviam |
| vão, escada de mão, pulo | *NavMesh Link* do começo ao fim, com *Width* de uns 2 raios |
| muro que cai, mapa gerado | `MapaNavegavel`, no objeto do *NavMesh Surface* |
| lama, água, fogo | *NavMesh Modifier* com *Override Area* no piso, e o custo na aba *Areas*. Custo 3 vale um caminho três vezes mais longo |

```csharp demo/unity/MapaNavegavel.cs#mapa
using Unity.AI.Navigation;
using UnityEngine;

/// Navmesh de mapa montado durante o jogo. Chame Assar depois de criar o mapa e Mudou quando uma parte dele mudar.
[RequireComponent(typeof(NavMeshSurface))]
public sealed class MapaNavegavel : MonoBehaviour
{
    NavMeshSurface superficie;
    AsyncOperation conta;
    int mudouNo = -1; // quadro

    void Awake() => superficie = GetComponent<NavMeshSurface>();

    /// Trava o jogo até terminar: só atrás da tela de carregamento.
    public void Assar() => superficie.BuildNavMesh();

    /// Pode chamar dez vezes no mesmo quadro, uma por parede que caiu: a conta é uma só.
    public void Mudou() => mudouNo = Time.frameCount;

    void Update()
    {
        if (mudouNo < 0 || Time.frameCount == mudouNo || (conta != null && !conta.isDone)) return; // Destroy só some com a parede no fim do quadro: espera o seguinte
        mudouNo = -1;
        conta = superficie.UpdateNavMesh(superficie.navMeshData); // refaz só os pedaços que mudaram, fora do quadro
    }
}
```

Crie os inimigos depois de `Assar()`: o agente que nasce sem navmesh embaixo fica solto (`isOnNavMesh` dá falso) até você chamar `Warp`. Se o mapa novo entra no lugar de um antigo, espere um quadro entre destruir o antigo e assar. `UpdateNavMesh` compara a geometria com a da última vez e refaz só os pedaços diferentes.

O agente cruza o link em linha reta, na velocidade dele. Para um pulo de verdade, desligue *Auto Traverse Off Mesh Link*, espere `isOnOffMeshLink`, mova o `transform` em arco e chame `CompleteOffMeshLink()`.

Para um inimigo só evitar o fogo, chame no `OnEnable` dele `agente.SetAreaCost(NavMesh.GetAreaFromName("Fogo"), 10f)`. O custo volta ao da aba *Areas* quando o agente é desligado, como acontece em `object-pooling`. Nenhum custo pode ser menor que 1.

## Multidão

- `Perseguidor` já espalha os caminhos no tempo: com 100 agentes atrás do mesmo jogador, no máximo 7 no mesmo quadro a 60 FPS, contra 100 sem a defasagem (medido no teste). Também dá prioridades diferentes, e desliga o desvio de quem está a mais de 20 m.
- Se `pathPending` demora, a fila está cheia: a engine visita 100 polígonos por quadro. Suba `NavMesh.pathfindingIterationsPerFrame` para 300; a documentação sugere de 50 a 500.
- Quem para e vira barreira (torre, morto no chão) troca o agente por um *NavMesh Obstacle*. Nunca os dois ligados: o agente tenta desviar de si mesmo.

## Conferir no editor

- Selecione o inimigo com o jogo rodando e olhe *Agora* no `Perseguidor`: `Calculando`, `Andando` e `Chegou`, sem voltar. O corpo para a uns 0,6 m do alvo.
- Mande 50 inimigos para o mesmo ponto, com `grupo` em 50. Em alguns segundos, todos estão em `Chegou`, em um círculo de uns 4 m, e ninguém anda.
- Ponha o alvo em um telhado sem acesso: `SemAcesso`, e um caminho por segundo.
- Feche uma porta com *Carve* na frente de um deles: em cerca de 1 s, ele dá a volta.
- Com `CorpoDoAgente`, empurre o inimigo para o lado: ele segue dali, sem voltar de um salto.

## Só na Unity

- **"Chegou" no primeiro quadro.** Logo depois de `SetDestination`, `pathPending` é verdadeiro e `remainingDistance` ainda não vale: costuma dar 0. Comparar com `stoppingDistance` sem olhar `pathPending` dá chegada na hora.
- **`SetDestination` em todo `Update`** recomeça a conta antes de ela terminar. Com muitos agentes, o caminho nunca sai, e todos ficam parados. É prática da área: não achamos página que diga isso.
- **Caminho parcial parece chegada.** `remainingDistance` mede até o fim do caminho, e não até o alvo. Olhe `pathStatus`.
- **O raio fica em dois lugares.** O da janela *Navigation* afasta o navmesh das paredes. O do componente afasta os agentes uns dos outros. Mudar só o segundo não tira o ombro da parede.
- **Funciona no editor e não na build:** ao assar em jogo, malha sem *Read/Write* fica de fora do navmesh. Com caixas e cápsulas de colisão isso não acontece.
- **Pés acima ou abaixo do piso:** o navmesh é uma aproximação. Ligue *Build Height Mesh* na superfície, ou use `CorpoDoAgente`.
- **Árvores do terreno** passaram a entrar no navmesh no pacote 2.0.16. Quem assa de novo um terreno antigo pode perder caminhos.

Fontes, abertas em 30/12/2026: [NavMeshSurface](https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/manual/NavMeshSurface.html), [usar com outros componentes](https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/manual/MixingComponents.html), [obstáculos](https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/manual/AboutObstacles.html), [áreas e custos](https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/manual/AreasAndCosts.html), [mudanças do pacote](https://docs.unity3d.com/Packages/com.unity.ai.navigation@2.0/changelog/CHANGELOG.html), [NavMeshAgent](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/ai/navmeshagent), [NavMesh](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/ai/navmesh) e [NavMeshBuildSource](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/ai/navmeshbuildsource).
