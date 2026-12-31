# Character controller na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova) e o pacote Input System.

São quatro arquivos. `Pulo.cs` faz a conta do pulo e `Corrida.cs` a de arrancar, parar e virar: as duas foram testadas de 30 a 240 Hz. Os testes, [PuloTestes.cs](../demo/unity/PuloTestes.cs) e [CorridaTestes.cs](../demo/unity/CorridaTestes.cs), servem também no Edit Mode do seu projeto. Os outros dois são finos: um para 2D, outro para 3D.

## Pulo.cs e Corrida.cs, para os dois casos

```csharp demo/unity/Pulo.cs#pulo
using System;

/// Pulo por altura e tempo, com tolerância de borda, memória do botão e altura variável. Para cima é positivo.
[Serializable]
public sealed class Pulo
{
    public float altura = 2.2f;         // m
    public float ateTopo = 0.36f;       // s
    public float queda = 0.28f;         // s: menor que a subida
    public float alturaMinima = 0.7f;   // m, soltando o botão cedo
    public float borda = 0.10f;         // s em que ainda dá para pular depois de sair do chão
    public float memoria = 0.12f;       // s em que o botão apertado cedo continua valendo
    public float quedaMaxima = 22f;     // m/s

    public float Velocidade { get; private set; }
    public bool Pulando { get; private set; }
    float tBorda, tBotao;

    public void Apertar() => tBotao = memoria;
    public void BaterNoTeto() => Velocidade = Math.Min(Velocidade, 0f);

    /// Avança um passo e devolve quanto subir (ou descer) em metros.
    public float Passo(bool noChao, bool segurando, float dt)
    {
        float gSobe = 2f * altura / (ateTopo * ateTopo), gDesce = 2f * altura / (queda * queda);
        noChao &= Velocidade <= 0f;     // subindo, o "no chão" é do passo anterior: em 2D, a Unity ainda responde que sim logo depois do pulo
        tBorda = noChao ? borda : tBorda - dt;
        if (noChao) { Velocidade = 0f; Pulando = false; }
        if (tBotao > 0f && tBorda > 0f)
        {
            Velocidade = gSobe * ateTopo;
            tBotao = tBorda = 0f;       // sem zerar os dois, um aperto vira dois pulos
            Pulando = true;
        }
        tBotao -= dt;
        if (Pulando && !segurando) Velocidade = Math.Min(Velocidade, (float)Math.Sqrt(2f * gSobe * alturaMinima));
        float antes = Velocidade;
        Velocidade = Math.Max(antes - (antes > 0f ? gSobe : gDesce) * dt, -quedaMaxima);
        return (antes + Velocidade) * 0.5f * dt; // média das duas velocidades: a altura sai igual em qualquer taxa
    }
}
```

```csharp demo/unity/Corrida.cs#corrida
using System;
using UnityEngine;

/// Velocidade no chão, em m/s: arrancar, parar e virar, cada um no seu tempo. Em 2D, use só o x.
[Serializable]
public sealed class Corrida
{
    public float maxima = 7f;                                          // m/s
    public float ateMaxima = 0.10f, ateParar = 0.08f, paraVirar = 0.08f; // s
    bool virando;

    public Vector3 Passo(Vector3 atual, Vector3 alvo, float dt)
    {
        if (atual.sqrMagnitude > 0.01f && Vector3.Angle(atual, alvo) > 45f) virando = true; // e continua até o alvo: a segunda metade também é virada
        else if (alvo == Vector3.zero || atual == alvo) virando = false;
        float tempo = alvo == Vector3.zero ? ateParar : virando ? paraVirar * 0.5f : ateMaxima; // virar muda o dobro da velocidade
        return Vector3.MoveTowards(atual, alvo, maxima / tempo * dt);
    }

    /// Só em 2D: para a direita, ao longo do chão. No ar, a normal é Vector2.up.
    public static Vector2 Rumo(Vector2 normal) => new Vector2(normal.y, -normal.x);
    /// Só em 2D: segue a rampa e encosta nela. Com a velocidade só na horizontal, ele desce quicando e, parado, escorrega.
    public static Vector2 NoChao(Vector2 normal, float v) => Rumo(normal) * v - normal * 0.5f;
}
```

## As ações, para os dois casos

Os campos `mover` e `pular` são `InputActionReference`. Vazios, eles dão erro no `OnEnable`. Arraste para eles duas ações de um asset `.inputactions`:

- **mover:** *Value*, *Vector2*, com WASD e `<Gamepad>/leftStick`.
- **pular:** *Button*, com espaço e `<Gamepad>/buttonSouth`.

O asset `InputSystem_Actions`, que o pacote [cria pronto](https://docs.unity3d.com/Packages/com.unity.inputsystem@1.14/manual/ProjectWideActions.html) (aberta em 30/12/2026), tem as duas como *Move* e *Jump*. O `Controles.inputactions` da skill `input-handling` também, como *Jogo/Mover* e *Jogo/Pular*.

## 2D: Rigidbody2D

No objeto: `Rigidbody2D` *Dynamic* com *Gravity Scale* 0, *Freeze Rotation Z* e *Interpolate*; `CapsuleCollider2D` com um `PhysicsMaterial2D` de atrito 0, senão ele gruda na parede.

```csharp demo/unity/Personagem2D.cs#personagem2d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(Rigidbody2D))]
public sealed class Personagem2D : MonoBehaviour
{
    [SerializeField] Corrida corrida = new Corrida();
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] LayerMask chao = ~0;
    [SerializeField] InputActionReference mover, pular;

    Rigidbody2D corpo;
    ContactFilter2D piso, teto;
    readonly ContactPoint2D[] contato = new ContactPoint2D[1];

    void Awake()
    {
        corpo = GetComponent<Rigidbody2D>();
        piso.SetLayerMask(chao); piso.SetNormalAngle(50f, 130f);   // contato embaixo, com rampa de até 40 graus
        teto.SetLayerMask(chao); teto.SetNormalAngle(230f, 310f);
    }

    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }
    void Update() { if (pular.action.WasPressedThisFrame()) pulo.Apertar(); } // no Update: o FixedUpdate perde toque curto

    void FixedUpdate()
    {
        float dt = Time.fixedDeltaTime;
        bool noChao = corpo.GetContacts(piso, contato) > 0;
        Vector2 normal = noChao && !pulo.Pulando ? contato[0].normal : Vector2.up;
        float v = Vector2.Dot(corpo.linearVelocity, Corrida.Rumo(normal)), alvo = mover.action.ReadValue<Vector2>().x * corrida.maxima;
        v = corrida.Passo(Vector3.right * v, Vector3.right * alvo, dt).x;

        if (corpo.IsTouching(teto)) pulo.BaterNoTeto();
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        corpo.linearVelocity = noChao && !pulo.Pulando ? Corrida.NoChao(normal, v) : new Vector2(v, sobe / dt); // com gravidade 0, a física anda exatamente isto
    }
}
```

## 3D: CharacterController

No objeto: `CharacterController` com *Slope Limit* 45 e *Step Offset* 0,3. Não ponha `Rigidbody` junto. Arraste a câmera do jogo para `visao`.

```csharp demo/unity/Personagem3D.cs#personagem3d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(CharacterController))]
public sealed class Personagem3D : MonoBehaviour
{
    [SerializeField] Corrida corrida = new Corrida { maxima = 5f };
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] float giro = 720f; // graus por segundo
    [SerializeField] Transform visao;   // a câmera que segue o personagem
    [SerializeField] InputActionReference mover, pular;

    CharacterController corpo;
    Vector3 plano; // velocidade no chão, em m/s

    void Awake() => corpo = GetComponent<CharacterController>();
    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }

    void Update()
    {
        float dt = Time.deltaTime;
        if (dt == 0f) return; // jogo pausado
        Vector2 e = Vector2.ClampMagnitude(mover.action.ReadValue<Vector2>(), 1f); // senão a diagonal é 41% mais rápida
        Vector3 frente = Vector3.ProjectOnPlane(visao.forward, Vector3.up).normalized;
        Vector3 alvo = (frente * e.y + Vector3.Cross(Vector3.up, frente) * e.x) * corrida.maxima;
        plano = corrida.Passo(plano, alvo, dt);
        if (e != Vector2.zero) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(alvo), giro * dt);

        if (pular.action.WasPressedThisFrame()) pulo.Apertar();
        bool noChao = corpo.isGrounded;
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        if (noChao && !pulo.Pulando) sobe = -Mathf.Max(0.05f, plano.magnitude * dt); // cola na rampa; sem isto ele desce quicando
        CollisionFlags bateu = corpo.Move(plano * dt + Vector3.up * sobe);
        if ((bateu & CollisionFlags.Above) != 0) pulo.BaterNoTeto();
        if ((bateu & CollisionFlags.Sides) != 0) plano = Vector3.ClampMagnitude(Vector3.ProjectOnPlane(corpo.velocity, Vector3.up), plano.magnitude); // na parede, fica só o que andou: sair dela não espera
    }
}
```

## Conferir no editor

- Crie um script de teste que guarde `transform.position.y` ao sair do chão e o maior valor até pousar. A diferença é `altura`, com 2% de margem.
- Mude *Edit → Project Settings → Time → Fixed Timestep* para 1/30 e 1/120: em 2D, a altura não muda.
- Em 2D, desça uma rampa de 30 graus correndo e depois pare no meio dela. O personagem não alterna entre chão e ar, e não escorrega.
- Em 3D, corra contra uma parede e volte: ele sai dela no quadro seguinte.
- No *Profiler*, `Update` e `FixedUpdate` do personagem não alocam memória.

## Só na Unity

- **`Rigidbody2D.velocity` virou `linearVelocity` na Unity 6.** Em versão anterior, troque o nome.
- **Em 2D, "no chão" chega um passo atrasado.** `IsTouching` e `GetContacts` respondem pelo [último passo da física](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Rigidbody2D.IsTouching.html) (aberta em 30/12/2026). No `FixedUpdate` seguinte ao pulo ainda dizem que sim, e a borda recarregada vira pulo duplo. Por isso `Pulo` só aceita o chão quando não está subindo.
- **Campo chamado `camera`, `light` ou `collider`** em um `MonoBehaviour` esconde um resto da Unity antiga e dá o aviso CS0108 até a 6000.4. Use outro nome.
- **`isGrounded` fala do último `Move`.** Parado, sem empurrar para baixo, ele alterna entre verdadeiro e falso. É por isso que o código desce um pouco no chão.
- **Entrada lida no `FixedUpdate`** perde toque curto quando a tela é mais rápida que a física.
- **Dois motores brigando:** `Rigidbody` com `CharacterController`, ou `Animator` com *Apply Root Motion*, movem o mesmo objeto. Escolha um.
