# Character animation na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova), sem pacote extra.

| Arquivo | Para quê | Onde vai |
|---|---|---|
| `Cadencia.cs`, `FiltroDePasso.cs` | passada, mistura e um som por passo | classes comuns, testadas |
| `PesPresos.cs`, `DoisOssos.cs` | onde o pé fica, quanto o quadril desce, IK de dois ossos | classes comuns, testadas; `PesPresos` usa a `Cadencia` |
| `Locomocao.cs` | liga velocidade, ataque, root motion e passos ao Animator | objeto do Animator |
| `PesNoChao.cs` | pés presos em rampa e degrau, em Avatar Humanoid | objeto do Animator |
| `PernaIK.cs` | pernas de rig Generic, robô ou aranha | um por perna |

Os testes estão em [CadenciaTestes.cs](../demo/unity/CadenciaTestes.cs) e [PernaTestes.cs](../demo/unity/PernaTestes.cs), e servem também no Edit Mode do seu projeto.

## Monte o Animator Controller

**Clipes**, no Inspector do modelo: *Rig → Humanoid*. Em andar e correr, *Loop Time* e *Loop Pose* ligados, e *Bake Into Pose* ligado só em *Root Transform Position (Y)*. Em *Events*, um evento em cada pé que encosta: *Function* `Passo`, *String* `e` ou `d`.

**Fase dos clipes:** em andar e correr, o pé esquerdo tem de encostar no mesmo ponto do ciclo. A Blend Tree mistura por tempo normalizado, e [o manual pede isso](https://docs.unity.com/en-us/engine/6000.3/manual/animation-section/animation-mecanim/animation-animator-controller/animation-state-machines/animation-blend-trees/class-blend-tree) (aberta em 30/12/2026). Na conta, com um quarto de ciclo de diferença, os clipes de exemplo misturados ao meio patinam mais de 30 cm por passo, com a passada certa. Se não bater, ajuste *Cycle Offset* no Inspector do clipe ou recorte o começo dele.

**Parâmetros:** `Velocidade` (Float), `Passada` (Float) e `NoChao` (Bool).

**Base Layer**, com *IK Pass* ligado na engrenagem da camada:

- **Locomocao:** uma Blend Tree 1D no parâmetro `Velocidade`, com parado, andar e correr em 0, 1,5 e 4. O *Threshold* é a velocidade de cada clipe, em m/s; se os clipes têm root motion, *Compute Thresholds → Speed* preenche sozinho. No estado, ligue *Parameter* ao lado de *Multiplier* e escolha `Passada`. Ligue *Foot IK*.
- **Ataque:** sem transição de ida, porque o código chama o estado. A de volta para Locomocao tem *Has Exit Time* e *Fixed Duration* ligados, 0,2 s de duração e *Exit Time* de `1 − 0,2 ÷ duração do clipe`.
- **Cair:** ida com `NoChao` falso e volta com `NoChao` verdadeiro, em 0,1 s, as duas com *Has Exit Time* **desligado**.

**Camada Tronco**, para golpear andando: *Weight* 1, *Blending* Override e, em *Mask*, um Avatar Mask com as pernas e a raiz desligadas. O estado padrão é vazio (*Create State → Empty*); o outro se chama `Ataque` e volta para o vazio como na camada de baixo.

**Componente Animator:** com `Locomocao` no objeto, *Apply Root Motion* vira *Handled by Script*. É o esperado: o código decide se o corpo anda com a animação.

## Passada e mistura

Preencha `velocidades` e `duracoes` com os valores dos **seus** clipes, na ordem da Blend Tree.

```csharp demo/unity/Cadencia.cs#cadencia
using System;

/// Casa a mistura dos clipes e a velocidade de reprodução com a velocidade real, para o pé não patinar.
[Serializable]
public sealed class Cadencia
{
    // Um valor por clipe, na ordem da Blend Tree: parado, andar, correr. Meça os seus: estes são do boneco de teste.
    public float[] velocidades = { 0f, 1.5f, 4f };   // m/s em que cada clipe foi feito
    public float[] duracoes = { 2f, 0.8f, 0.6f };    // s de cada clipe
    public float minima = 0.6f, maxima = 1.6f;       // fora disto, o clipe é outro
    public float meiaVida = 0.08f;                   // s: metade do caminho até a mistura nova

    public float Mistura { get; private set; }       // parâmetro da Blend Tree, em m/s
    public float Passada { get; private set; } = 1f; // multiplicador de velocidade do estado

    public void Passo(float velocidade, float dt)
    {
        // Abaixo da velocidade do clipe de andar, primeiro ele toca mais devagar. Só depois entra o clipe parado.
        float andar = velocidades[1], alvo = velocidade < andar ? Math.Min(velocidade / minima, andar) : Math.Min(velocidade, velocidades[velocidades.Length - 1]);
        Mistura = Suavizar(Mistura, alvo, meiaVida, dt);
        if (velocidade < 0.01f && Mistura < 0.001f) Mistura = 0f; // a suavização nunca chega: o clipe de andar continuaria tocando com peso mínimo
        float feita = VelocidadeDa(Mistura);
        Passada = feita < 0.01f ? 1f : Math.Min(maxima, Math.Max(minima, velocidade / feita));
    }

    /// Velocidade em que o pé recua com dois clipes misturados. Não é a média das duas: o clipe mais longo pesa mais.
    public float VelocidadeDa(float mistura)
    {
        int i = 1;
        while (i < velocidades.Length - 1 && mistura > velocidades[i]) i++;
        float w = Math.Min(1f, Math.Max(0f, (mistura - velocidades[i - 1]) / (velocidades[i] - velocidades[i - 1])));
        float ciclo = (1f - w) * duracoes[i - 1] + w * duracoes[i];
        return ((1f - w) * velocidades[i - 1] * duracoes[i - 1] + w * velocidades[i] * duracoes[i]) / ciclo;
    }

    /// Mesma resposta a 30 e a 144 FPS, ao contrário de Lerp(a, b, 0.1f) por quadro.
    public static float Suavizar(float atual, float alvo, float meiaVida, float dt) => alvo + (atual - alvo) * (float)Math.Pow(2, -dt / meiaVida);
}
```

Dois clipes misturados não andam na média das velocidades. Com andar (1,5 m/s, 0,8 s) e correr (4 m/s, 0,6 s) em partes iguais, o pé recua a 2,57 m/s, e não a 2,75. Sem descontar isso, ele patina 7% do caminho.

```csharp demo/unity/FiltroDePasso.cs#filtro
using System.Collections.Generic;

/// Na mistura de andar com correr, os dois clipes chamam o evento de passo. Aqui passa um só por apoio do pé.
public sealed class FiltroDePasso
{
    const float Intervalo = 0.15f; // s: maior que a diferença entre os dois clipes, menor que a volta do mesmo pé
    const float PesoMinimo = 0.1f; // abaixo disto, o clipe não aparece na pose. Acima de 0,5, o passo sumiria no meio da mistura
    readonly Dictionary<string, float> ultimo = new Dictionary<string, float>();

    /// peso: AnimationEvent.animatorClipInfo.weight, o do clipe que disparou.
    public bool Deixa(string pe, float peso, float agora)
    {
        if (peso < PesoMinimo) return false;
        if (ultimo.TryGetValue(pe, out float antes) && agora - antes < Intervalo) return false;
        ultimo[pe] = agora;
        return true;
    }
}
```

O evento traz o peso do clipe que disparou, em `animatorClipInfo.weight`. O filtro descarta o clipe com menos de 10%, que quase não aparece na pose.

```csharp demo/unity/Locomocao.cs#locomocao
using System;
using UnityEngine;

// No objeto do Animator. Roda depois de quem move o corpo, para usar a velocidade deste quadro.
[RequireComponent(typeof(Animator)), DefaultExecutionOrder(100)]
public sealed class Locomocao : MonoBehaviour
{
    // Hash uma vez só. O nome do estado leva o da camada.
    static readonly int Velocidade = Animator.StringToHash("Velocidade"), Passada = Animator.StringToHash("Passada"), NoChao = Animator.StringToHash("NoChao");
    static readonly int Ataque = Animator.StringToHash("Base Layer.Ataque"), AtaqueDoTronco = Animator.StringToHash("Tronco.Ataque");

    [SerializeField] CharacterController corpo;
    [SerializeField] Cadencia cadencia = new Cadencia();

    public event Action<string> Pisou; // "e" ou "d"
    public bool AnimacaoMoveOCorpo { get; set; } // ligue em agarrão e escalada, e desligue antes o script que move o corpo

    readonly FiltroDePasso filtro = new FiltroDePasso();
    Animator animator;
    int tronco;

    void Awake()
    {
        animator = GetComponent<Animator>();
        animator.applyRootMotion = true; // sem isto, deltaPosition vem zerado; quem usa ou descarta é o OnAnimatorMove
        tronco = animator.GetLayerIndex("Tronco");
    }

    void Update()
    {
        Vector3 v = corpo.velocity; // a do corpo, e não a da tecla: contra a parede, ela é zero
        v.y = 0f;
        cadencia.Passo(v.magnitude, Time.deltaTime);
        animator.SetFloat(Velocidade, cadencia.Mistura);
        animator.SetFloat(Passada, cadencia.Passada);
        animator.SetBool(NoChao, corpo.isGrounded);
    }

    /// Corta a corrida na hora, sem esperar o passo terminar. Com andando = true, só o tronco golpeia e as pernas continuam.
    public void Atacar(bool andando = false)
    {
        if (andando) animator.CrossFadeInFixedTime(AtaqueDoTronco, 0.12f, tronco);
        else animator.CrossFadeInFixedTime(Ataque, 0.12f, 0);
    }

    void OnAnimatorMove() // só por existir, este método tira do Animator o movimento da raiz
    {
        if (!AnimacaoMoveOCorpo) return;
        corpo.Move(animator.deltaPosition);
        corpo.transform.rotation *= animator.deltaRotation;
    }

    public void Passo(AnimationEvent evento) // o nome da função no evento do clipe
    {
        if (filtro.Deixa(evento.stringParameter, evento.animatorClipInfo.weight, Time.time)) Pisou?.Invoke(evento.stringParameter);
    }
}
```

No golpe, chame `locomocao.Atacar()`. No som, `locomocao.Pisou += pe => fonte.PlayOneShot(som);`.

**Root motion** (agarrão, escalada, cinemática): desligue o script que move o corpo, faça `locomocao.AnimacaoMoveOCorpo = true` e toque o estado. No fim, desfaça na ordem inversa. O resto do jogo anda por código, como a tabela da skill recomenda.

## Pés no chão, com Avatar Humanoid

A decisão fica em uma classe comum:

```csharp demo/unity/PesPresos.cs#pes-presos
using System;
using UnityEngine;

/// Prende cada pé no ponto em que ele encostou e diz quanto o quadril desce para a perna alcançar.
/// Só faz a conta: recebe pontos do mundo e devolve pontos do mundo.
[Serializable]
public sealed class PesPresos
{
    public float folga = 0.02f;            // m: abaixo disto, no clipe, o pé está apoiado
    public float correcaoMaxima = 0.3f;    // m
    public float velocidadeNoAr = 2f;      // m/s com que o pé no ar acompanha a altura do terreno
    public float meiaVidaQuadril = 0.015f; // s: mais lento, o quadril chega tarde e o joelho estala; sem ela, o corpo salta

    struct Pe { public bool preso, solto; public Vector3 ponto, desvio; }
    readonly Pe[] pes = new Pe[2];
    float descida;

    /// Quanto o pé está longe do clipe. Some isto antes de procurar o chão.
    public Vector3 Desvio(int i) => pes[i].desvio;

    /// clipe: tornozelo que a animação pede. chao: ponto embaixo do pé. origemY: altura da origem do personagem.
    /// tornozelo: altura dele com a sola no chão. levou: quanto o piso andou desde o último quadro. Devolve onde o tornozelo deve ficar.
    public Vector3 Passo(int i, Vector3 clipe, Vector3 chao, float origemY, float tornozelo, bool noChao, float dt, Vector3 levou = default)
    {
        ref Pe p = ref pes[i];
        p.ponto += levou; // plataforma que se move leva o pé preso junto
        float altura = clipe.y - origemY - tornozelo; // da sola, no clipe
        bool apoiado = noChao && altura <= folga;
        chao.y = Mathf.Clamp(chao.y, origemY - correcaoMaxima, origemY + correcaoMaxima); // na beira de um buraco, a perna não estica até o fundo
        // O pé preso ainda sobe com o clipe enquanto a sola descola: quando solta, não há salto.
        Vector3 doChaoAoClipe = Vector3.up * (tornozelo + Mathf.Max(0f, altura)) - clipe;
        if (!apoiado) p.preso = p.solto = false;
        else if (p.preso && (p.ponto + doChaoAoClipe).magnitude > correcaoMaxima + 0.001f) { p.preso = false; p.solto = true; } // girou no lugar: só prende depois de levantar de novo

        if (apoiado && !p.solto)
        {
            if (!p.preso) { p.preso = true; p.ponto = chao; } // prende onde o pé já está
            p.desvio = p.ponto + doChaoAoClipe;
        }
        else // no pulo, o alvo volta a ser o clipe: senão a perna estica atrás do chão
            p.desvio = Vector3.MoveTowards(p.desvio, noChao ? Vector3.up * (chao.y - origemY) : Vector3.zero, velocidadeNoAr * dt);
        return clipe + p.desvio;
    }

    /// Chame depois dos dois pés. O mais baixo manda: sem isto, a perna de baixo não chega ao chão na rampa.
    public float Quadril(float dt)
    {
        float baixo = Mathf.Clamp(Mathf.Min(pes[0].desvio.y, pes[1].desvio.y), -correcaoMaxima, 0f);
        return descida = Cadencia.Suavizar(descida, baixo, meiaVidaQuadril, dt);
    }
}
```

O componente lê o pé que o clipe pede, procura o chão e entrega o alvo ao IK da própria Unity:

```csharp demo/unity/PesNoChao.cs#pes-no-chao
using UnityEngine;

// No objeto do Animator, com Avatar Humanoid e IK Pass ligado na camada 0.
[RequireComponent(typeof(Animator))]
public sealed class PesNoChao : MonoBehaviour
{
    static readonly AvatarIKGoal[] Pe = { AvatarIKGoal.LeftFoot, AvatarIKGoal.RightFoot };

    [SerializeField] CharacterController corpo;
    [SerializeField] LayerMask chao = 1; // só o cenário: se pegar o personagem, o pé sobe no próprio colisor
    [SerializeField] PesPresos pes = new PesPresos();

    readonly Quaternion[] giro = { Quaternion.identity, Quaternion.identity };
    readonly Transform[] piso = new Transform[2];                              // o que está embaixo de cada pé
    readonly Vector3[] marca = new Vector3[2], lugar = new Vector3[2];         // o ponto dele, nos eixos do piso e no mundo
    Animator animator;

    void Awake() => animator = GetComponent<Animator>();

    void OnAnimatorIK(int camada)
    {
        if (camada != 0) return; // é chamado uma vez por camada com IK Pass
        float dt = Time.deltaTime, y = transform.position.y;
        for (int i = 0; i < 2; i++)
        {
            Vector3 levou = piso[i] ? piso[i].TransformPoint(marca[i]) - lugar[i] : Vector3.zero;
            Vector3 clipe = animator.GetIKPosition(Pe[i]), olhar = clipe + pes.Desvio(i), normal = Vector3.up;
            piso[i] = null; lugar[i] = new Vector3(olhar.x, y, olhar.z);
            if (Physics.Raycast(olhar + Vector3.up * 0.5f, Vector3.down, out RaycastHit toque, 1f, chao, QueryTriggerInteraction.Ignore))
            {
                piso[i] = toque.transform; lugar[i] = toque.point; normal = toque.normal;
                marca[i] = piso[i].InverseTransformPoint(lugar[i]);
            }
            float tornozelo = i == 0 ? animator.leftFeetBottomHeight : animator.rightFeetBottomHeight;
            animator.SetIKPositionWeight(Pe[i], 1f);
            animator.SetIKPosition(Pe[i], pes.Passo(i, clipe, lugar[i], y, tornozelo, corpo.isGrounded, dt, levou));

            Quaternion rampa = corpo.isGrounded ? Quaternion.FromToRotation(Vector3.up, normal) : Quaternion.identity;
            giro[i] = Quaternion.RotateTowards(giro[i], rampa, 360f * dt); // na quina da rampa, o normal muda de uma vez
            animator.SetIKRotationWeight(Pe[i], 1f);
            animator.SetIKRotation(Pe[i], giro[i] * animator.GetIKRotation(Pe[i]));
        }
        animator.bodyPosition += Vector3.up * pes.Quadril(dt);
    }
}
```

Ponha o cenário em uma camada e o personagem em outra, e deixe só a do cenário em `chao`.

O mesmo boneco do teste de Godot, na conta da Unity a 60 FPS:

| Situação | Pé apoiado desliza | Pé longe do chão | Giro do joelho por quadro |
|---|---|---|---|
| Plano a 1 m/s, passada em 1 | 13,3 cm por passo | 0,0 cm | 7° |
| Plano a 1 m/s, passada certa | 0,0 cm | 0,0 cm | 5° |
| Rampa de 25°, só com a passada | 0,0 cm | 12 cm | 5° |
| Descida de 25°, de 1 a 2 m/s, pés presos | 0,0 cm | 0,0 cm | 8° |
| Subida de 25°, de 1 a 2 m/s, pés presos | 0,0 cm | 0,0 cm | 20° |

Na rampa só com a passada, o teste de Godot desliza 7,4 cm: lá ela segue a velocidade pedida, e o corpo sobe mais devagar que isso. Aqui segue a real, como `corpo.velocity` em `Locomocao`.

O quadril se move até 2,2 cm por quadro. Os 20° da subida aparecem a 2 m/s, no instante em que o pé de trás descola com a perna quase reta.

## Rig Generic, robô ou aranha

`OnAnimatorIK` só existe em Humanoid. Para o resto, esta é a conta de `scripts/ik.mjs` em 3D:

```csharp demo/unity/DoisOssos.cs#dois-ossos
using UnityEngine;

/// IK de dois ossos em 3D (perna ou braço): onde ficam a junta do meio e a ponta.
public static class DoisOssos
{
    /// dica: um ponto na frente do joelho. a, b: comprimento da coxa e da canela, em metros.
    public static (Vector3 meio, Vector3 ponta) Resolver(Vector3 raiz, Vector3 alvo, Vector3 dica, float a, float b)
    {
        Vector3 reta = alvo - raiz, eixo = reta.normalized;
        // Nunca estica 100%: com a perna quase reta, 1 mm no pé gira o joelho mais de 5 graus, e ele estala.
        float d = Mathf.Clamp(reta.magnitude, Mathf.Abs(a - b) + 1e-4f, (a + b) * 0.9995f);
        Vector3 lado = Vector3.ProjectOnPlane(dica - raiz, eixo).normalized;
        float cos = Mathf.Clamp((a * a + d * d - b * b) / (2f * a * d), -1f, 1f);
        return (raiz + a * (cos * eixo + Mathf.Sqrt(1f - cos * cos) * lado), raiz + d * eixo);
    }
}
```

```csharp demo/unity/PernaIK.cs#perna-ik
using UnityEngine;

// Para rig Generic ou sem clipe nenhum (robô, aranha): um por perna. Roda depois do Animator, no LateUpdate.
public sealed class PernaIK : MonoBehaviour
{
    [SerializeField] Transform coxa, canela, pe;  // cada um filho do anterior
    [SerializeField] Transform alvo, dica;        // onde o pé vai, e um ponto na frente do joelho
    [SerializeField] bool semClipe = true;        // nenhum clipe mexe nestes ossos

    Quaternion repousoCoxa, repousoCanela;

    void Awake() { repousoCoxa = coxa.localRotation; repousoCanela = canela.localRotation; }

    void LateUpdate()
    {
        if (semClipe) { coxa.localRotation = repousoCoxa; canela.localRotation = repousoCanela; } // senão a perna torce um pouco a cada quadro
        Dobrar(coxa, canela, pe, alvo.position, dica.position);
    }

    public static void Dobrar(Transform coxa, Transform canela, Transform pe, Vector3 alvo, Vector3 dica)
    {
        Quaternion sola = pe.rotation; // girar a perna não pode girar o pé
        var (joelho, ponta) = DoisOssos.Resolver(coxa.position, alvo, dica, Vector3.Distance(coxa.position, canela.position), Vector3.Distance(canela.position, pe.position));
        coxa.rotation = Quaternion.FromToRotation(canela.position - coxa.position, joelho - coxa.position) * coxa.rotation;
        canela.rotation = Quaternion.FromToRotation(pe.position - canela.position, ponta - canela.position) * canela.rotation; // já leu a canela depois do giro da coxa
        pe.rotation = sola;
    }
}
```

- **Sem clipe:** mova `alvo` quando ele ficar a mais de um passo de onde o corpo quer o pé, em arco de 0,15 a 0,25 s, e nunca as duas pernas vizinhas ao mesmo tempo.
- **Com clipe:** desligue `semClipe`. Para prender os pés, faça no `LateUpdate` o que `PesNoChao` faz: leia `pe.position` das duas pernas, passe por `PesPresos`, desça o osso do quadril e só então chame `PernaIK.Dobrar` em cada uma.
- **Mão na arma, olhar, corrimão:** o pacote Animation Rigging resolve sem código, com *Two Bone IK Constraint* e *Multi-Aim Constraint*.

## Conferir no editor

- **Patinação:** em um script de teste, guarde no `LateUpdate` a posição de `animator.GetBoneTransform(HumanBodyBones.LeftFoot)` enquanto o pé está apoiado. Mais de 1 cm por passo é pé patinando.
- **Fase dos clipes:** trave `Velocidade` em 2,75 e veja em câmera lenta, a 0,2×. O pé apoiado encosta de uma vez e fica parado. Se ele encosta aos poucos ou desliza, os clipes estão fora de fase.
- **A suposição da mistura:** o manual não diz como a duração dos clipes se mistura. O código supõe a média pelo peso. Trave `Passada` em 1, ponha `Velocidade` em 2,75 e leia `animator.GetCurrentAnimatorStateInfo(0).length`: com os clipes de exemplo, deve dar 0,7 s.
- **Resposta:** da tecla à primeira pose do golpe, até 2 quadros. Se demorar mais, sobrou uma transição com *Has Exit Time*.
- **Camada Tronco:** correndo, com o estado vazio, os braços precisam seguir a corrida.
- **Rampa de 25° e escada:** pare com um pé em cada altura. O quadril baixa, e os dois pés encostam.
- **Plataforma que anda:** pare em cima dela. Os pés vão junto, sem ficar para trás.

## Só na Unity

- **`OnAnimatorIK` que nunca é chamado:** falta o Avatar Humanoid, o *IK Pass* da camada, ou o script está em outro objeto que não o do Animator. São [os três requisitos](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/monobehaviour/onanimatorik) (aberta em 30/12/2026).
- **Transição nova já vem com *Has Exit Time* ligado.** É a causa mais comum de "o ataque demora".
- **`SetTrigger` fica armado** até uma transição gastar. Apertar ataque no ar pode golpear só ao pousar. Por isso o código chama o estado com `CrossFadeInFixedTime`.
- **`CrossFade` mede em tempo normalizado,** e `CrossFadeInFixedTime`, em segundos. Com 0,12 no primeiro, a transição muda de tamanho com o clipe.
- **Alvo do Animation Rigging atrasado um quadro:** o pacote resolve junto com o Animator, antes do `LateUpdate`. Alvo que depende da pose deste quadro, como o pé, pede `OnAnimatorIK` ou `PernaIK`.
- **Corpo no `FixedUpdate` sem interpolação:** o Animator anda na tela e o corpo, na física, e o pé volta a patinar. Ligue *Interpolate* no `Rigidbody`, ou ponha o Animator em *Update Mode → Fixed*.
- **O mesmo clipe em um corpo de outro tamanho** anda em outra velocidade. Meça `velocidades` de novo para o gigante e para o anão.
- **Fora da tela, os ossos param,** e a caixa de golpe presa na mão para junto. Em quem luta, use *Culling Mode → Always Animate*.
