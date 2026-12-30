# Enemy AI na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) ou mais nova, com o pacote *AI Navigation* 2.0 para assar o navmesh.

| Arquivo | O que faz |
|---|---|
| `VezDeAtacar.cs` | limita quantos do grupo atacam juntos |
| `CerebroDoInimigo.cs` | percepção e estados: patrulha, persegue, avisa, bate, procura e volta ao posto |
| `GrupoDeInimigos.cs` | no objeto pai: dá a mesma vez para todos os filhos |
| `InimigoNavMesh.cs` | o componente: raio de visão, `NavMeshAgent`, `Animator` e desenho do cone |

A regra e os números são os de `scripts/inimigo.mjs`. Os testes em [demo/unity/InimigoTestes.cs](../demo/unity/InimigoTestes.cs) repetem os dele, servem no Edit Mode do seu projeto e cobrem o que este arquivo tem a mais: a patrulha, a volta ao posto e o ponto sem acesso. Notar, avisar, bater e descansar foram medidos a 30, 60 e 144 quadros por segundo.

## A vez de atacar

```csharp demo/unity/VezDeAtacar.cs#vez
using System.Collections.Generic;

/// Limita quantos do grupo atacam juntos. Uma só para o grupo inteiro.
public sealed class VezDeAtacar
{
    sealed class Dono { public object quem; public readonly Dictionary<object, float> espera = new Dictionary<object, float>(); }

    readonly int maximo;
    readonly float validade; // s sem agir até a vez passar adiante, quando há alguém esperando
    readonly List<Dono> donos = new List<Dono>();

    public VezDeAtacar(int maximo = 2, float validade = 0.5f) { this.maximo = maximo; this.validade = validade; }

    public int Ocupadas => donos.Count;

    /// Chame em todo passo em que o inimigo quer atacar. Devolve true quando a vez é dele.
    public bool Pedir(object quem, float dt)
    {
        if (Achar(quem) >= 0) return true;
        for (int i = donos.Count - 1; i >= 0; i--)
        {
            // Um dono destruído não avisa ninguém. Se ele parou de agir enquanto outro espera, a vez volta para a fila.
            donos[i].espera.TryGetValue(quem, out float parado);
            donos[i].espera[quem] = parado += dt;
            if (parado > validade) donos.RemoveAt(i);
        }
        if (donos.Count >= maximo) return false;
        donos.Add(new Dono { quem = quem });
        return true;
    }

    /// O dono avisa que segue agindo. Devolve false se a vez já não é dele.
    public bool Renovar(object quem)
    {
        int i = Achar(quem);
        if (i >= 0) donos[i].espera.Clear();
        return i >= 0;
    }

    public void Soltar(object quem)
    {
        int i = Achar(quem);
        if (i >= 0) donos.RemoveAt(i);
    }

    int Achar(object quem)
    {
        for (int i = 0; i < donos.Count; i++) if (donos[i].quem == quem) return i;
        return -1;
    }
}
```

## O cérebro

Não move nada: recebe o que a cena vê e diz para onde ir, a que velocidade e para onde olhar. Serve também para inimigo que voa ou que anda sem navmesh. Em jogo 2D visto de cima, passe as posições como `(x, 0, y)` e faça o raio com `Physics2D.Raycast`.

```csharp demo/unity/CerebroDoInimigo.cs#cerebro
using System;
using UnityEngine;

public enum EstadoDoInimigo { Patrulha, Perseguir, Procurar, Aviso, Golpe, Descanso, Atordoado, Morto }

[Serializable]
public sealed class AjusteDoInimigo
{
    public float visao = 12f;        // m
    public float cone = 110f;        // graus, de ponta a ponta
    public float perto = 2.5f;       // m: daqui para dentro ele percebe de qualquer lado
    public float tempoNotar = 0.6f;  // s, e menos quando o jogador está na metade mais próxima
    public float memoria = 3f;       // s sem ver até parar de perseguir
    public float procura = 4f;       // s
    public float alcance = 1.8f;     // m
    public float arco = 120f;        // graus, de ponta a ponta, em que o golpe acerta
    public float aviso = 0.45f, golpe = 0.15f, descanso = 0.9f; // s
    public float andar = 1.5f, correr = 4f; // m/s
    public float pausa = 2f;         // s parado em cada ponto da patrulha
    public float paciencia = 30f;    // s tentando chegar a um ponto antes de desistir dele
}

/// O que a cena conta ao cérebro em cada passo.
public struct Sentidos
{
    public Vector3 posicao, frente;  // do inimigo
    public Vector3 jogador;
    public bool parede;              // há parede entre os olhos e o jogador
    public bool chegou;              // o caminho até Destino acabou
}

/// Decide o que o inimigo faz. Não move nada: diz para onde ir, a que velocidade e para onde olhar.
public sealed class CerebroDoInimigo
{
    readonly AjusteDoInimigo a;
    readonly VezDeAtacar vez;
    readonly Vector3[] rota;
    int ponto;
    float t, semVer, tonto, parado, viagem;
    bool viuAlguem, encarando;
    Vector3 ultimo; // onde viu o jogador pela última vez
    Vector3 posto;  // para onde olhava quando nasceu

    public EstadoDoInimigo Estado { get; private set; } = EstadoDoInimigo.Patrulha;
    public float Alerta { get; private set; }     // 0 a 1: mostre com som ou ícone
    public Vector3 Frente { get; private set; } = Vector3.forward;
    public Vector3 Destino { get; private set; }
    public event Action<EstadoDoInimigo> Mudou;   // troque a animação aqui
    public event Action Acertou;                  // tire a vida do jogador aqui

    public bool Atacando => Estado == EstadoDoInimigo.Aviso || Estado == EstadoDoInimigo.Golpe || Estado == EstadoDoInimigo.Descanso;
    /// true: o corpo fica parado e vira para Frente. false: ele olha para onde anda.
    public bool Encara => encarando || Atacando;
    public float Velocidade => Encara ? 0f : Estado == EstadoDoInimigo.Perseguir ? a.correr : Estado == EstadoDoInimigo.Patrulha || Estado == EstadoDoInimigo.Procurar ? a.andar : 0f;

    /// rota: os pontos da patrulha, com pelo menos um, que é o posto para onde ele volta.
    public CerebroDoInimigo(AjusteDoInimigo ajuste, VezDeAtacar vez, params Vector3[] rota) { a = ajuste; this.vez = vez; this.rota = rota; Destino = rota[0]; }

    public void Morrer() { if (Estado != EstadoDoInimigo.Morto) Mudar(EstadoDoInimigo.Morto); }
    /// Levou dano: conta como ver quem bateu, a qualquer distância. Não interrompe o golpe dele.
    public void Ferir(Vector3 deOnde)
    {
        if (Estado == EstadoDoInimigo.Morto) return;
        ultimo = deOnde; semVer = 0f; viuAlguem = true; Alerta = 1f;
        if (Estado == EstadoDoInimigo.Patrulha || Estado == EstadoDoInimigo.Procurar) Mudar(EstadoDoInimigo.Perseguir);
    }
    public void Atordoar(float segundos) { if (Estado != EstadoDoInimigo.Morto) { tonto = segundos; Mudar(EstadoDoInimigo.Atordoado); } } // interrompe o golpe

    public void Passo(in Sentidos s, float dt)
    {
        if (Estado == EstadoDoInimigo.Morto) return;
        t += dt;
        if (!Atacando) Frente = NoPlano(s.frente); // do aviso ao fim do descanso, a direção fica travada
        if (posto == Vector3.zero) posto = Frente;
        bool ve = Ve(s);
        if (!vez.Renovar(this) && (Estado == EstadoDoInimigo.Aviso || Estado == EstadoDoInimigo.Golpe)) Mudar(EstadoDoInimigo.Perseguir); // ficou parado e a vez foi para outro: volta para a fila
        float d = Vector3.Distance(s.jogador, s.posicao);
        // Notar leva tempo, e menos quando está perto: dá ao jogador a chance de recuar.
        Alerta = Mathf.Clamp01(Alerta + (ve ? dt / a.tempoNotar * (d < a.visao / 2f ? 1.6f : 1f) : -dt / 2f));
        if (ve) { ultimo = s.jogador; semVer = 0f; viuAlguem = true; } else semVer += dt;
        encarando = false;

        switch (Estado)
        {
            case EstadoDoInimigo.Patrulha:
                if (Alerta >= 1f) Mudar(EstadoDoInimigo.Perseguir); else Patrulhar(s.chegou, dt);
                break;
            case EstadoDoInimigo.Perseguir:
                if (semVer > a.memoria) { Mudar(EstadoDoInimigo.Procurar); break; }
                Destino = ultimo; // onde viu por último, e não onde o jogador está: é o que permite despistar
                if (d > a.alcance || !ve) break;
                encarando = true;
                Vector3 rumo = NoPlano(s.jogador - s.posicao);
                if (rumo != Vector3.zero) Frente = rumo; // vira antes do aviso; daqui até o fim do golpe a direção não muda
                if (vez.Pedir(this, dt)) Mudar(EstadoDoInimigo.Aviso);
                break;
            case EstadoDoInimigo.Procurar:
                Destino = ultimo; // de novo: depois de um atordoamento longo, ele chega aqui sem ter perseguido
                if (Alerta >= 1f && ve) Mudar(EstadoDoInimigo.Perseguir);
                else if (t > a.procura && (s.chegou || t > a.paciencia)) Mudar(EstadoDoInimigo.Patrulha);
                break;
            case EstadoDoInimigo.Aviso: // animação de preparo: o jogador lê e reage
                if (t >= a.aviso) Mudar(EstadoDoInimigo.Golpe);
                break;
            case EstadoDoInimigo.Golpe:
                if (t < a.golpe) break;
                bool pegou = !s.parede && d <= a.alcance * 1.1f && NaFrente(s, a.arco); // distância não basta: rolar para as costas salva
                Mudar(EstadoDoInimigo.Descanso);
                if (pegou) Acertou?.Invoke();
                break;
            case EstadoDoInimigo.Descanso: // janela para o jogador revidar
                if (t >= a.descanso) Mudar(EstadoDoInimigo.Perseguir);
                break;
            case EstadoDoInimigo.Atordoado:
                if (t >= tonto) Mudar(viuAlguem ? EstadoDoInimigo.Perseguir : EstadoDoInimigo.Patrulha);
                break;
        }
    }

    public bool Ve(in Sentidos s)
    {
        float d = Vector3.Distance(s.jogador, s.posicao);
        return !s.parede && d <= a.visao && (d < a.perto || NaFrente(s, a.cone));
    }

    void Patrulhar(bool chegou, float dt)
    {
        Destino = rota[ponto];
        if (chegou) parado += dt; else viagem += dt;
        if (chegou && rota.Length == 1 && parado > 0.3f) { encarando = true; Frente = posto; return; } // guarda: de volta ao posto, vigia o mesmo lado de antes
        if (parado < a.pausa && viagem < a.paciencia) return;
        parado = viagem = 0f;
        ponto = (ponto + 1) % rota.Length;
        Destino = rota[ponto];
    }

    /// Toda troca de estado passa por aqui: sair do ataque, por qualquer motivo, devolve a vez.
    void Mudar(EstadoDoInimigo novo)
    {
        Estado = novo;
        t = parado = viagem = 0f;
        if (!Atacando) vez.Soltar(this);
        Mudou?.Invoke(novo);
    }

    bool NaFrente(in Sentidos s, float graus) => Vector3.Angle(Frente, NoPlano(s.jogador - s.posicao)) <= graus / 2f;
    static Vector3 NoPlano(Vector3 v) => Vector3.ProjectOnPlane(v, Vector3.up).normalized;
}
```

## Os componentes

```csharp demo/unity/GrupoDeInimigos.cs#grupo
using UnityEngine;

/// No objeto pai dos inimigos que lutam juntos. Quem está dentro dele divide a vez de atacar.
public sealed class GrupoDeInimigos : MonoBehaviour
{
    [SerializeField] int maximo = 2; // quantos atacam ao mesmo tempo
    VezDeAtacar vez;
    public VezDeAtacar Vez => vez ??= new VezDeAtacar(maximo); // criada no primeiro uso: o OnEnable do filho pode rodar antes do Awake do pai
}
```

```csharp demo/unity/InimigoNavMesh.cs#componente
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
```

## O que ligar

1. **Navmesh:** objeto vazio com *NavMesh Surface* e *Bake*. Os valores para assar estão em `recast-navigation`.
2. **Inimigo:** `NavMesh Agent` e `InimigoNavMesh`. *Stopping Distance* fica em 0, porque quem manda parar é o cérebro. Um filho vazio na altura dos olhos vai em *Olhos*.
3. **Origem nos pés**, no inimigo e no jogador. A distância do golpe é medida entre as duas origens: com 1 m de diferença na altura, o alcance no chão cai de 1,8 m para 1,5 m.
4. **Paredes:** só as layers do cenário. Jogador e inimigos ficam em outras, senão um inimigo tapa a visão do outro.
5. **Patrulha:** objetos vazios na cena, fora da hierarquia do inimigo. Ele para 2 s em cada um. Sem nenhum, guarda o lugar onde nasceu.
6. **Grupo:** ponha os que lutam juntos dentro de um objeto com `GrupoDeInimigos`. Sem ele, cada um tem a própria vez, e todos batem juntos.
7. **Vida:** ligue *Acertou* no dano do jogador. Em todo dano que o inimigo levar, chame `Ferir(posicaoDeQuemBateu)`: sem isso, quem é atingido pelas costas a mais de 2,5 m continua a patrulha. Em um golpe forte, chame também `Atordoar(segundos)`, depois. Quando a vida chegar a 0, `Morrer()`.
8. **Animator** (opcional), com *Apply Root Motion* desligado e dois parâmetros:
   - `Velocidade`, float em m/s, para misturar parado, andar e correr.
   - `Estado`, int: 0 patrulha, 1 perseguir, 2 procurar, 3 aviso, 4 golpe, 5 descanso, 6 atordoado, 7 morto. Uma transição de *Any State* para cada um, com `Estado` *Equals* o número, *Has Exit Time* e *Can Transition To Self* desligados. Ajuste a velocidade dos clipes para durarem 0,45 s, 0,15 s e 0,9 s: quem decide o tempo é o cérebro, e não o clipe.

**Inimigo criado durante o jogo.** O grupo vai dentro do `Instantiate`, porque a vez é lida no `OnEnable`, que roda ali dentro. Pôr o pai depois não adianta: cada um fica com a própria vez, e todos batem juntos. O dano vai em `Vigiar`, porque o prefab não alcança a vida do jogador, que está na cena:

```csharp
InimigoNavMesh novo = Instantiate(prefab, posicao, giro, grupo.transform); // o objeto com GrupoDeInimigos
novo.Vigiar(jogador, () => vidaDoJogador.Tirar(10));                       // a sua função de dano
```

Com piscina de objetos, ponha `GrupoDeInimigos` no objeto da `Piscina`, que é o pai de todos, e chame `Vigiar` a cada vez que pegar um. A posição vem antes de ativar: o posto é lido no `OnEnable`.

## Quantos inimigos

- O raio de visão roda 10 vezes por segundo, em quadros diferentes para cada um. O resto roda todo quadro e é conta simples.
- Cada um pede no máximo 5 caminhos por segundo, e só quando o destino muda. Se com muitos deles `pathPending` demora, veja `pathfindingIterationsPerFrame` em `recast-navigation`.

## Quando usar o pacote Behavior

O *Behavior* (`com.unity.behavior`, 1.0.17 para a 6000.3 e a 6000.7) é um editor de árvore de comportamento com nós prontos, como patrulhar e esperar ([nós](https://docs.unity3d.com/Packages/com.unity.behavior@1.0/manual/predefined-node.html) e [versões](https://docs.unity.com/en-us/engine/6000.3/manual/packages-list/packages-all/pack-safe/com-unity-behavior), abertos em 30/12/2026).

| Situação | Use |
|---|---|
| Até uns 8 estados, como aqui | este código: cabe em teste sem abrir a cena |
| Um designer monta o comportamento, ou há muitos inimigos com partes em comum | *Behavior*, com o grafo por cima |
| Chefe com fases | *Behavior* para escolher a fase e o golpe |

Mesmo com o *Behavior*, mantenha `VezDeAtacar` e o aviso de 0,45 s em código, e chame de um nó seu. A vez é do grupo, e não de um inimigo: um lugar só manda nela.

## Conferir no editor

- Selecione o inimigo com os *Gizmos* ligados. O amarelo abre 110° e vai a 12 m, o vermelho abre 120° e vai a 1,8 m. Com o jogo rodando, a linha até o jogador é verde quando a visão está livre e preta quando há parede.
- Fique a 10 m, na frente dele: ele parte em 0,6 s. Volte atrás de uma parede: ele corre até onde viu você, espera, procura por 4 s, volta ao posto andando e olha de novo para o lado que vigiava.
- De costas, a 8 m, cause um dano nele: ele corre até o lugar do tiro.
- No aviso, passe para as costas dele: não leva o golpe, e ele não gira para acompanhar.
- Ponha 6 dentro do mesmo grupo: nunca mais de 2 em aviso ou golpe. Mate os que estão no aviso, um atrás do outro: o último ainda ataca.
- Desligue um deles no Inspector no meio do aviso: outro ataca em seguida.
- No *Profiler*, `InimigoNavMesh.Update` não aloca memória enquanto patrulha e persegue.

## Só na Unity

- **Desliza durante o aviso.** `isStopped` sozinho desacelera aos poucos: com a aceleração de fábrica, 8 m/s², ele anda mais 1 m a partir de 4 m/s. O código zera `velocity`.
- **`SetDestination` com o destino do jogador a cada quadro** recomeça a conta, e o inimigo fica parado. É por isso que `Andar` espera 0,2 s e olha `pathPending`.
- **"Fora do navmesh".** Inimigo criado longe do azul, ou antes de assar: `isOnNavMesh` é falso e este componente não faz nada. Chame `Warp` para um ponto de `NavMesh.SamplePosition`.
- **Raio que bate no próprio inimigo.** Um raio que nasce dentro de um collider não acerta esse, mas acerta a arma na mão. Por isso *Paredes* é só cenário.
- **Dois donos do movimento:** `Rigidbody` sem *Is Kinematic* junto com `NavMeshAgent` treme. O `Perseguidor` de `recast-navigation` junto com este componente também briga: ele segue o jogador de qualquer distância e apaga a patrulha e o despiste. Deixe um só.
- **Trigger do Animator que sobra.** Com `SetTrigger`, um aviso cancelado toca mais tarde. O int `Estado` não guarda pedido velho.
