# Physics fundamentals na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS ou mais nova, com a física 3D padrão. Os números medidos no `SKILL.md` são do Godot: aqui valem a conta e a ordem, e não a medida.

Copie de `demo/unity/`. Os testes estão em [FisicaTestes.cs](../demo/unity/FisicaTestes.cs) e servem no Edit Mode do seu projeto.

## Camadas

As de 0 a 5 são da Unity. Use de 6 a 12, em *Project Settings → Tags and Layers*, nesta ordem:

| 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|
| Cenario | Jogador | Inimigo | TiroDoJogador | TiroDoInimigo | Objeto | Gatilho |

```csharp demo/unity/CamadasDoJogo.cs#camadas
using System;

/// Um lugar só decide quem bate em quem. O número é o da camada em Tags and Layers: as de 0 a 5 são da Unity.
public static class CamadasDoJogo
{
    public const int Cenario = 6, Jogador = 7, Inimigo = 8, TiroDoJogador = 9, TiroDoInimigo = 10, Objeto = 11, Gatilho = 12;
    public const int Primeira = Cenario, Ultima = Gatilho;

    static readonly (int a, int b)[] batem =
    {
        (Cenario, Jogador), (Cenario, Inimigo), (Cenario, TiroDoJogador), (Cenario, TiroDoInimigo), (Cenario, Objeto),
        (Jogador, Inimigo), (Jogador, TiroDoInimigo), (Jogador, Objeto), (Jogador, Gatilho),
        (Inimigo, Inimigo), (Inimigo, TiroDoJogador), (Inimigo, Objeto),
        (TiroDoJogador, Objeto), (TiroDoInimigo, Objeto), (Objeto, Objeto),
    };
    public static bool Batem(int a, int b) => Array.Exists(batem, p => (p.a == a && p.b == b) || (p.a == b && p.b == a));
    /// A máscara para Raycast, SphereCast e OverlapSphere: em quem esta camada bate.
    public static int Mascara(int camada)
    {
        int m = 0;
        for (int outra = Primeira; outra <= Ultima; outra++) if (Batem(camada, outra)) m |= 1 << outra;
        return m;
    }
}
```

A matriz da Unity é uma só para os dois lados, em *Project Settings → Physics → Layer Collision Matrix*. Para ela nunca discordar da tabela, aplique por código no começo do jogo ([página da função](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/physics/ignorelayercollision), aberta em 30/12/2026):

```csharp demo/unity/AplicarCamadas.cs#aplicar
using UnityEngine;

/// Copia a tabela de CamadasDoJogo para a matriz da Unity antes da primeira cena.
public static class AplicarCamadas
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void Aplicar()
    {
        for (int a = CamadasDoJogo.Primeira; a <= CamadasDoJogo.Ultima; a++)
            for (int b = a; b <= CamadasDoJogo.Ultima; b++)
                Physics.IgnoreLayerCollision(a, b, !CamadasDoJogo.Batem(a, b));
    }
}
```

O 2D tem a própria matriz: `Physics2D.IgnoreLayerCollision`.

## A conta

A 50 passos por segundo, que é o padrão, a bola de 10 cm contra 10 cm de parede só está segura até 5 m/s.

```csharp demo/unity/ContaDeFisica.cs#conta
using System;

/// As contas que decidem antes de abrir o editor. Metros, segundos e quilos.
public static class ContaDeFisica
{
    /// Abaixo desta velocidade, a parede segura sem CCD. tamanho: o do objeto na direção em que ele anda.
    public static float LimiteDaParede(float tamanho, float parede, float passo) => (tamanho + parede) / (2f * passo);
    /// Abaixo desta, um gatilho da mesma espessura sempre enxerga. CCD não vale para gatilho.
    public static float LimiteDoGatilho(float tamanho, float parede, float passo) => (tamanho + parede) / passo;
    /// De cada 1, quantos passam a esta velocidade.
    public static float Escapa(float velocidade, float limite) => Math.Max(0f, 1f - limite / velocidade);

    /// Impulso (N·s) para o corpo subir tantos metros, já com o desconto do passo: a Unity soma a gravidade antes de andar.
    public static float ImpulsoParaAltura(float massa, float altura, float gravidade, float passo)
    {
        float d = gravidade * passo;
        return massa * (d + (float)Math.Sqrt(d * d + 8f * gravidade * altura)) * 0.5f;
    }
    /// Quanto da explosão chega a esta distância: 1 no centro, 0 na borda.
    public static float QuedaDaExplosao(float distancia, float raio) => raio <= 0f ? 0f : Math.Clamp(1f - distancia / raio, 0f, 1f);
}
```

| `ForceMode` | Conta a massa | Conta o passo | Quando chamar |
|---|---|---|---|
| `Force` | sim | sim | todo `FixedUpdate` |
| `Acceleration` | não | sim | todo `FixedUpdate` |
| `Impulse` | sim | não | uma vez |
| `VelocityChange` | não | não | uma vez |

Conferido em [ForceMode](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/forcemode), aberta em 30/12/2026. O `Rigidbody2D` só tem `Force` e `Impulse`.

## Tiro por varredura

```csharp demo/unity/TiroVarrido.cs#tiro
using System;
using UnityEngine;

/// Tiro sem Rigidbody: a cada passo, varre do ponto de antes ao de agora. Nenhuma velocidade atravessa, e ele enxerga gatilho também.
public sealed class TiroVarrido : MonoBehaviour
{
    [SerializeField] float velocidade = 200f, raio = 0.05f, vida = 2f;
    [SerializeField] QueryTriggerInteraction gatilhos = QueryTriggerInteraction.Ignore; // Collide para hitbox em gatilho
    public event Action<Collider, Vector3, Vector3> Acertou; // quem, onde e a normal
    static readonly Collider[] encostado = new Collider[1];
    int mascara;

    void Awake() => mascara = CamadasDoJogo.Mascara(CamadasDoJogo.TiroDoJogador); // a máscara já deixa de fora quem atirou

    void FixedUpdate()
    {
        float passo = velocidade * Time.fixedDeltaTime;
        // Nasceu encostado: o cano atravessou a parede. O SphereCast não enxerga isso.
        if (Physics.OverlapSphereNonAlloc(transform.position, raio, encostado, mascara, gatilhos) > 0) { Bater(encostado[0], transform.position, -transform.forward); return; }
        if (Physics.SphereCast(transform.position, raio, transform.forward, out RaycastHit toque, passo, mascara, gatilhos)) { Bater(toque.collider, toque.point, toque.normal); return; }
        transform.position += transform.forward * passo;
        vida -= Time.fixedDeltaTime;
        if (vida <= 0f) Destroy(gameObject);
    }
    void Bater(Collider quem, Vector3 onde, Vector3 normal)
    {
        transform.position = onde;
        Acertou?.Invoke(quem, onde, normal);
        enabled = false; // o Destroy só vale no fim do quadro, e pode vir outro FixedUpdate antes
        Destroy(gameObject); // com muitos tiros, devolva à piscina
    }
}
```

Conferido em [Physics.SphereCast](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/physics/spherecast), aberta em 30/12/2026: ele não devolve o colisor que já está encostado na esfera no começo.

Para granada e bola, que quicam, `Rigidbody` com *Collision Detection* em `ContinuousDynamic`. `ContinuousSpeculative` é mais barato e pode bater antes da hora.

## Gatilho que dispara uma vez

`OnTriggerEnter` vem uma vez por colisor: um corpo com três colisores entra três vezes. E `OnTriggerExit` não vem quando o corpo é destruído ou desativado lá dentro ([OnTriggerExit](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/monobehaviour/ontriggerexit), aberta em 30/12/2026).

```csharp demo/unity/Presenca.cs#presenca
using System;
using System.Collections.Generic;

/// Quem está dentro de um gatilho. Conta colisores por corpo, segura quem treme na borda e serve uma vez só, se for o caso.
public sealed class Presenca<T>
{
    readonly Dictionary<T, int> colisores = new Dictionary<T, int>();
    readonly Dictionary<T, float> saindo = new Dictionary<T, float>();
    readonly float folga;       // s do lado de fora até a saída valer
    readonly bool umaVez;       // moeda, porta, conversa
    bool usado;
    public event Action<T> Entrou, Saiu;
    public IReadOnlyCollection<T> Dentro => colisores.Keys;

    public Presenca(float folga = 0.2f, bool umaVez = false) { this.folga = folga; this.umaVez = umaVez; }

    public void Tocar(T corpo)
    {
        bool novo = !colisores.TryGetValue(corpo, out int n);
        colisores[corpo] = n + 1;
        saindo.Remove(corpo);
        if (!novo || usado) return; // o segundo colisor do mesmo corpo, ou o segundo corpo no mesmo passo
        usado = umaVez;
        Entrou?.Invoke(corpo);
    }
    public void Largar(T corpo)
    {
        if (!colisores.TryGetValue(corpo, out int n)) return;
        colisores[corpo] = Math.Max(0, n - 1);
        if (n <= 1) saindo[corpo] = folga;
    }
    /// Uma vez por FixedUpdate. sumiu diz quem foi destruído ou desativado: a Unity não avisa a saída desses.
    public void Passo(float dt, Predicate<T> sumiu)
    {
        foreach (T corpo in new List<T>(colisores.Keys))
        {
            bool foi = sumiu(corpo);
            if (!foi)
            {
                if (!saindo.TryGetValue(corpo, out float falta)) continue;
                saindo[corpo] = falta -= dt;
                if (falta > 0f) continue;
            }
            colisores.Remove(corpo); saindo.Remove(corpo);
            Saiu?.Invoke(corpo);
        }
    }
}
```

```csharp demo/unity/GatilhoDePresenca.cs#gatilho
using UnityEngine;
using UnityEngine.Events;

/// Um Collider com Is Trigger. Os eventos aparecem no Inspector.
public sealed class GatilhoDePresenca : MonoBehaviour
{
    [SerializeField] bool umaVez;
    [SerializeField] float folga = 0.2f;
    public UnityEvent<GameObject> entrou, saiu;
    Presenca<GameObject> presenca;

    void Awake()
    {
        presenca = new Presenca<GameObject>(folga, umaVez);
        presenca.Entrou += x => entrou.Invoke(x);
        presenca.Saiu += x => saiu.Invoke(x); // pode vir destruído: confira com if (x) antes de usar
    }
    static GameObject Corpo(Collider c) => c.attachedRigidbody != null ? c.attachedRigidbody.gameObject : c.gameObject; // dois colisores, um corpo só
    void OnTriggerEnter(Collider c) => presenca.Tocar(Corpo(c));
    void OnTriggerExit(Collider c) => presenca.Largar(Corpo(c));
    void FixedUpdate() => presenca.Passo(Time.fixedDeltaTime, x => !x || !x.activeInHierarchy);
}
```

O gatilho precisa de um `Rigidbody` em um dos dois lados. No que se mexe, ponha-o com *Is Kinematic*.

## Plataforma

```csharp demo/unity/PlataformaMovel.cs#plataforma
using UnityEngine;

/// Rigidbody com Is Kinematic e Interpolate. Leva os corpos com atrito. O CharacterController não vai junto: some Deslocamento ao Move() dele.
[RequireComponent(typeof(Rigidbody))]
public sealed class PlataformaMovel : MonoBehaviour
{
    [SerializeField] Vector3 ate = new Vector3(4f, 0f, 0f);
    [SerializeField] float ida = 2f;
    public Vector3 Deslocamento { get; private set; } // m, neste passo
    Rigidbody corpo;
    Vector3 de;
    float t;

    void Awake() { corpo = GetComponent<Rigidbody>(); de = corpo.position; }

    void FixedUpdate()
    {
        t += Time.fixedDeltaTime;
        Vector3 alvo = de + ate * (0.5f - 0.5f * Mathf.Cos(Mathf.PI * t / ida)); // sai do tempo, e não de somas: não escorrega com as horas
        Deslocamento = alvo - corpo.position;
        corpo.MovePosition(alvo); // transform.position teleporta: a caixa em cima fica no lugar
    }
}
```

## Explosão

```csharp demo/unity/ExplosaoDeFisica.cs#explosao
using System.Collections.Generic;
using UnityEngine;

public static class ExplosaoDeFisica
{
    static readonly Collider[] achados = new Collider[256]; // cheio, o resto fica de fora sem aviso: por isso o LogWarning

    /// impulso em N·s, no centro. Devolve os corpos atingidos, para o dano. Chame no FixedUpdate.
    public static List<Rigidbody> Explodir(Vector3 centro, float raio, float impulso)
    {
        const int alvos = 1 << CamadasDoJogo.Jogador | 1 << CamadasDoJogo.Inimigo | 1 << CamadasDoJogo.Objeto;
        var atingidos = new List<Rigidbody>();
        int n = Physics.OverlapSphereNonAlloc(centro, raio, achados, alvos, QueryTriggerInteraction.Ignore);
        if (n == achados.Length) Debug.LogWarning("explosão com colisores demais: aumente o vetor");
        for (int i = 0; i < n; i++)
        {
            Rigidbody corpo = achados[i].attachedRigidbody;
            if (corpo == null || atingidos.Contains(corpo)) continue; // vem um por colisor: o corpo de três colisores levaria três explosões
            Vector3 para = corpo.position - centro;
            if (Physics.Linecast(centro, corpo.position, 1 << CamadasDoJogo.Cenario)) continue; // atrás da parede
            atingidos.Add(corpo);
            corpo.AddForce((para.normalized + Vector3.up * 0.5f) * (impulso * ContaDeFisica.QuedaDaExplosao(para.magnitude, raio)), ForceMode.Impulse);
        }
        return atingidos;
    }
}
```

## Conferir no editor

- *Window → Analysis → Physics Debugger* desenha os colisores na *Scene* e filtra por camada, por gatilho e por corpo que dorme.
- Atire 40 vezes contra a parede mais fina, com começos diferentes.
- Fique em cima da plataforma com um `Rigidbody` e com o `CharacterController`: os dois andam os mesmos 4 m.
- Rode `FisicaTestes` em *Window → General → Test Runner → Edit Mode*.

## Só na Unity

- **Consulta depois de mover por `transform`** vê o lugar velho. *Auto Sync Transforms* vem desligado; chame `Physics.SyncTransforms()` antes do raio, e uma vez só ([Physics Manager](https://docs.unity3d.com/6000.3/Documentation/Manual/class-PhysicsManager.html), aberta em 30/12/2026).
- **Bola que não quica devagar.** *Bounce Threshold* é 2: abaixo de 2 m/s de encontro, não há quique. É a mesma página.
- **Raio que acerta gatilho.** *Queries Hit Triggers* vale para o projeto todo. Passe `QueryTriggerInteraction` em cada consulta.
- **Mover por `transform.position`** ignora a interpolação e refaz a conta de cada colisor. Para andar, `MovePosition` no `FixedUpdate`; para teleportar, `Rigidbody.position` ([MovePosition](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rigidbody/moveposition), aberta em 30/12/2026).
- **Contato entre cinemático e estático** não gera `OnCollisionEnter` por padrão (*Contact Pairs Mode*, na mesma página).
- **`MeshCollider` em corpo dinâmico** precisa de *Convex*. Prefira duas ou três caixas.
- **Quem dorme** acorda com `AddForce` e com contato. Para o chão que some, chame `WakeUp()` em quem estava em cima.
