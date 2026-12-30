# Character controller na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova) e o pacote Input System.

São três arquivos. `Pulo.cs` faz a conta e não usa nada da Unity: a altura, os tempos, a borda e a memória do botão foram testados a 30, 60, 144 e 240 Hz. Os testes estão em [demo/unity/PuloTestes.cs](../demo/unity/PuloTestes.cs), e servem também no Edit Mode do seu projeto. Os outros dois são finos: um para 2D, outro para 3D.

## Pulo.cs, para os dois casos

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
        tBorda = noChao ? borda : tBorda - dt;
        if (noChao && Velocidade <= 0f) { Velocidade = 0f; Pulando = false; }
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

## 2D: Rigidbody2D

No objeto: `Rigidbody2D` *Dynamic* com *Gravity Scale* 0, *Freeze Rotation Z* e *Interpolate*; `CapsuleCollider2D` com um `PhysicsMaterial2D` de atrito 0, senão ele gruda na parede.

```csharp demo/unity/Personagem2D.cs#personagem2d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(Rigidbody2D))]
public sealed class Personagem2D : MonoBehaviour
{
    [SerializeField] float velocidade = 7f, ateMaxima = 0.10f, ateParar = 0.08f, paraVirar = 0.08f;
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] LayerMask chao = ~0;
    [SerializeField] InputActionReference mover, pular;

    Rigidbody2D corpo;
    ContactFilter2D piso, teto;
    bool virando;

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
        float dt = Time.fixedDeltaTime, vx = corpo.linearVelocity.x, alvo = mover.action.ReadValue<Vector2>().x * velocidade;
        if (alvo * vx < 0f) virando = true;
        else if (alvo == 0f || Mathf.Approximately(vx, alvo)) virando = false;
        float tempo = alvo == 0f ? ateParar : virando ? paraVirar * 0.5f : ateMaxima;
        vx = Mathf.MoveTowards(vx, alvo, velocidade / tempo * dt);

        if (corpo.IsTouching(teto)) pulo.BaterNoTeto();
        float sobe = pulo.Passo(corpo.IsTouching(piso), pular.action.IsPressed(), dt);
        corpo.linearVelocity = new Vector2(vx, sobe / dt); // com gravidade 0, a física anda exatamente isto
    }
}
```

## 3D: CharacterController

No objeto: `CharacterController` com *Slope Limit* 45 e *Step Offset* 0,3. Não ponha `Rigidbody` junto. `camera` é a câmera que segue o personagem.

```csharp demo/unity/Personagem3D.cs#personagem3d
using UnityEngine;
using UnityEngine.InputSystem;

[RequireComponent(typeof(CharacterController))]
public sealed class Personagem3D : MonoBehaviour
{
    [SerializeField] float velocidade = 5f, ateMaxima = 0.10f, ateParar = 0.08f, giro = 720f;
    [SerializeField] Pulo pulo = new Pulo();
    [SerializeField] Transform camera;
    [SerializeField] InputActionReference mover, pular;

    CharacterController corpo;
    Vector3 plano; // velocidade no chão, em m/s

    void Awake() => corpo = GetComponent<CharacterController>();
    void OnEnable() { mover.action.Enable(); pular.action.Enable(); }

    void Update()
    {
        float dt = Time.deltaTime;
        Vector2 e = Vector2.ClampMagnitude(mover.action.ReadValue<Vector2>(), 1f); // senão a diagonal é 41% mais rápida
        Vector3 frente = Vector3.ProjectOnPlane(camera.forward, Vector3.up).normalized;
        Vector3 alvo = (frente * e.y + Vector3.Cross(Vector3.up, frente) * e.x) * velocidade;
        plano = Vector3.MoveTowards(plano, alvo, velocidade / (e == Vector2.zero ? ateParar : ateMaxima) * dt);
        if (e != Vector2.zero) transform.rotation = Quaternion.RotateTowards(transform.rotation, Quaternion.LookRotation(alvo), giro * dt);

        if (pular.action.WasPressedThisFrame()) pulo.Apertar();
        bool noChao = corpo.isGrounded;
        float sobe = pulo.Passo(noChao, pular.action.IsPressed(), dt);
        if (noChao && !pulo.Pulando) sobe = -Mathf.Max(0.05f, plano.magnitude * dt); // cola na rampa; sem isto ele desce quicando
        if ((corpo.Move(plano * dt + Vector3.up * sobe) & CollisionFlags.Above) != 0) pulo.BaterNoTeto();
    }
}
```

## Conferir no editor

- Crie um script de teste que guarde `transform.position.y` ao sair do chão e o maior valor até pousar. A diferença é `altura`, com 2% de margem.
- Mude *Edit → Project Settings → Time → Fixed Timestep* para 1/30 e 1/120: em 2D, a altura não muda.
- No *Profiler*, `Update` e `FixedUpdate` do personagem não alocam memória.

## Só na Unity

- **`Rigidbody2D.velocity` virou `linearVelocity` na Unity 6.** Em versão anterior, troque o nome.
- **`isGrounded` fala do último `Move`.** Parado, sem empurrar para baixo, ele alterna entre verdadeiro e falso. É por isso que o código desce um pouco no chão.
- **Entrada lida no `FixedUpdate`** perde toque curto quando a tela é mais rápida que a física.
- **Dois motores brigando:** `Rigidbody` com `CharacterController`, ou `Animator` com *Apply Root Motion*, movem o mesmo objeto. Escolha um.
