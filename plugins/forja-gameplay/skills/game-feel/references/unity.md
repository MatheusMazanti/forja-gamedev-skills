# Game feel na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova). Só `TremorPorImpulso.cs` precisa do pacote Cinemachine 3: sem ele, não copie esse arquivo.

| Arquivo | Para quê | Onde vai |
|---|---|---|
| `NivelDeImpacto.cs`, `EscalaDoTempo.cs`, `Tremor.cs`, `Mola.cs` | os números e as contas | classes comuns, testadas |
| `Relogio.cs` | o único dono de `Time.timeScale` | um por cena |
| `CameraQueTreme.cs` | tremor por trauma | na câmera, filha do objeto que segue |
| `AlvoDeImpacto.cs` | esmagar e esticar | em quem apanha |
| `Impacto.cs` | o evento único | um por cena |
| `TremorPorImpulso.cs` | tremor com Cinemachine, no lugar de `CameraQueTreme` | em qualquer objeto da cena |

O teste, em [ImpactoTestes.cs](../demo/unity/ImpactoTestes.cs), imita a ordem dos quadros da Unity e chega à tabela da skill: 0,06 s de pausa no nível médio e 0,13 s no forte, com o alvo em 85% e 73% da altura.

## O que roda em cada tempo

A pausa do golpe é `Time.timeScale` em 0,05 por alguns quadros reais. Quem conta a pausa não pode usar o tempo que ela segura.

| Segura junto com o jogo | Continua em tempo real |
|---|---|
| `Time.deltaTime`, `FixedUpdate` e física | `Time.unscaledDeltaTime`: contagem da pausa, tremor, mola, menu |
| Animator em *Normal* ou *Fixed* | Animator em *Unscaled Time* |
| partículas | partículas com *Delta Time → Unscaled* (`main.useUnscaledTime`) |
| `WaitForSeconds` | `WaitForSecondsRealtime` |
| transição de snapshot do AudioMixer em *Normal* | som: o `AudioSource` não segue `timeScale` |

**Quem não pode mexer em `Time.timeScale`:** todo script que não seja `Relogio`, inclusive o menu de pausa, a câmera lenta e o próprio golpe. Eles pedem ao `Relogio`. Procure por `timeScale =` no projeto antes de colar, porque um segundo dono deixa o jogo congelado.

**Multiplayer:** não use `timeScale`, que segura a simulação de um jogador só. Ponha `animator.speed = 0.05f` nos dois personagens do golpe, conte o tempo com `Time.unscaledDeltaTime` e volte a 1.

## As contas

```csharp demo/unity/NivelDeImpacto.cs#nivel
/// Os três níveis: leve, médio e forte.
public readonly struct NivelDeImpacto
{
    public static readonly NivelDeImpacto[] Todos = { new NivelDeImpacto(0.1f, 0f, -2f), new NivelDeImpacto(0.3f, 0.06f, -5f), new NivelDeImpacto(0.7f, 0.12f, -9f) };

    public readonly float trauma, pausa, chute; // pausa em segundos; chute da mola do alvo
    public NivelDeImpacto(float trauma, float pausa, float chute) { this.trauma = trauma; this.pausa = pausa; this.chute = chute; }
}
```

```csharp demo/unity/EscalaDoTempo.cs#escala
using System;

/// Um dono só para a escala do tempo: pausa do golpe, câmera lenta e menu. Devolve o valor para Time.timeScale.
[Serializable]
public sealed class EscalaDoTempo
{
    public float noGolpe = 0.05f; // o jogo anda a 5% do tempo: quase para, e ainda se mexe
    public float limite = 0.2f;   // s: nenhuma pausa passa disto
    [NonSerialized] public float cameraLenta = 1f;
    [NonSerialized] public bool menu;

    float resta;
    int quadroDoGolpe = -1;

    /// Golpes seguidos usam o maior prazo, e não a soma. quadro: Time.frameCount.
    public void Golpear(float segundos, int quadro)
    {
        resta = Math.Max(resta, Math.Min(segundos, limite));
        quadroDoGolpe = quadro;
    }

    /// Uma vez por quadro, com o tempo real.
    public float Passo(float dtReal, int quadro)
    {
        if (menu) return 0f; // a pausa do golpe espera o menu fechar
        if (quadro != quadroDoGolpe) resta = Math.Max(0f, resta - dtReal); // o quadro do golpe já tinha andado antes dele
        return resta > 0f ? cameraLenta * noGolpe : cameraLenta;
    }
}
```

```csharp demo/unity/Tremor.cs#tremor
using System;

/// Tremor por trauma: cada golpe soma, e o deslocamento usa o quadrado, então batida pequena quase não treme.
[Serializable]
public sealed class Tremor
{
    public float decai = 1.6f;   // trauma por segundo
    public float maximo = 0.35f; // unidades, com trauma 1
    public float giro = 2.3f;    // graus, com trauma 1
    [NonSerialized] public float forca = 1f; // opção do menu: 0 desliga, 1 é o normal

    float trauma, t;

    public void Bater(float quanto) => trauma = Math.Min(1f, trauma + quanto);

    /// Com o tempo real, e não o da pausa do golpe.
    public (float x, float y, float giro) Passo(float dtReal)
    {
        t += dtReal;
        trauma = Math.Max(0f, trauma - decai * dtReal);
        float s = trauma * trauma * forca;
        return (maximo * s * Onda(1f), maximo * s * Onda(1.31f), giro * s * Onda(0.77f));
    }

    // Contínuo: Random.insideUnitCircle a cada quadro parece defeito, e muda com o FPS.
    float Onda(float k) => (float)(Math.Sin(t * 37f * k) + Math.Sin(t * 61f * k + k)) * 0.5f;
}
```

```csharp demo/unity/Mola.cs#mola
using System;

/// Esmagar e esticar por mola: responde a golpes seguidos e dá o mesmo resultado a 30 e a 144 FPS.
[Serializable]
public sealed class Mola
{
    public float rigidez = 320f, amortece = 16f;
    float x = 1f, v;

    /// Negativo achata, positivo estica.
    public void Chutar(float quanto) => v += quanto;

    /// Devolve a escala em Y e a dos lados, que conserva o volume.
    public (float y, float lados) Passo(float dt)
    {
        int n = Math.Max(1, (int)Math.Ceiling(dt * 240f)); // passos curtos: em um quadro longo, a mola explodiria
        float h = dt / n;
        for (int i = 0; i < n; i++) { v += (-rigidez * (x - 1f) - amortece * v) * h; x += v * h; }
        float y = Math.Min(1.6f, Math.Max(0.5f, x));
        return (y, 1f / (float)Math.Sqrt(y));
    }
}
```

## Os componentes

```csharp demo/unity/Relogio.cs#relogio
using UnityEngine;

// Um por cena. É o único script do projeto que escreve em Time.timeScale.
[DefaultExecutionOrder(-1000)]
public sealed class Relogio : MonoBehaviour
{
    public static Relogio Atual { get; private set; }

    /// Tempo real do quadro. Sem o limite, voltar de um quadro travado apagaria o tremor e a pausa de uma vez.
    public static float DtReal => Mathf.Min(Time.unscaledDeltaTime, 0.1f);

    [SerializeField] EscalaDoTempo escala = new EscalaDoTempo();

    public bool Menu { get => escala.menu; set { escala.menu = value; Aplicar(0f); } }
    public float CameraLenta { get => escala.cameraLenta; set { escala.cameraLenta = value; Aplicar(0f); } }

    public void Segurar(float segundos)
    {
        escala.Golpear(segundos, Time.frameCount);
        Aplicar(0f); // já neste quadro: a mudança só vale a partir do próximo
    }

    void Awake() => Atual = this;
    void Update() => Aplicar(DtReal);
    void OnDisable() => Time.timeScale = 1f; // senão a próxima cena começa em câmera lenta
    void Aplicar(float dtReal) => Time.timeScale = escala.Passo(dtReal, Time.frameCount);
}
```

```csharp demo/unity/CameraQueTreme.cs#camera
using UnityEngine;

// Na câmera, filha do objeto que segue e aponta. O pai fica com a posição; aqui só entra o tremor.
public sealed class CameraQueTreme : MonoBehaviour
{
    [SerializeField] Tremor tremor = new Tremor();
    Vector3 posicao;
    Quaternion rotacao;

    /// Opção do menu, de 0 a 1.
    public float Forca { get => tremor.forca; set => tremor.forca = Mathf.Clamp01(value); }
    public void Bater(float trauma) => tremor.Bater(trauma);

    void Awake() { posicao = transform.localPosition; rotacao = transform.localRotation; }

    void LateUpdate()
    {
        var (x, y, giro) = tremor.Passo(Relogio.DtReal);
        // Atribui, nunca +=: somado sobre si mesmo, o tremor empurra a câmera a cada golpe.
        transform.localPosition = posicao + rotacao * new Vector3(x, y, 0f);
        transform.localRotation = rotacao * Quaternion.Euler(0f, 0f, giro);
    }
}
```

```csharp demo/unity/AlvoDeImpacto.cs#alvo
using UnityEngine;

public sealed class AlvoDeImpacto : MonoBehaviour
{
    [SerializeField] Transform visual; // só o desenho, com o pivô no pé: escalar o colisor muda o jogo
    [SerializeField] Mola mola = new Mola();
    Vector3 escala;

    public void Achatar(float chute) => mola.Chutar(chute);

    void Awake() => escala = visual.localScale;

    void LateUpdate()
    {
        var (y, lados) = mola.Passo(Relogio.DtReal);
        visual.localScale = Vector3.Scale(escala, new Vector3(lados, y, lados));
    }
}
```

```csharp demo/unity/Impacto.cs#impacto
using UnityEngine;

// O evento único. Quem acerta chama impacto.Bater(1, alvo), e nada mais.
public sealed class Impacto : MonoBehaviour
{
    [SerializeField] CameraQueTreme cameraQueTreme;

    /// nivel: 0 leve, 1 médio, 2 forte.
    public void Bater(int nivel, AlvoDeImpacto alvo)
    {
        NivelDeImpacto n = NivelDeImpacto.Todos[nivel];
        alvo.Achatar(n.chute);
        if (n.pausa > 0f) Relogio.Atual.Segurar(n.pausa);
        cameraQueTreme.Bater(n.trauma);
        // Aqui entram o som (AudioSource.PlayOneShot) e as partículas (Emit, com Use Unscaled Time).
    }
}
```

No acerto: `impacto.Bater(1, alvo)`. No menu: `Relogio.Atual.Menu = true`. Na opção de tremor: `cameraQueTreme.Forca = 0.5f`, ou o `Forca` de `TremorPorImpulso`.

- **Hierarquia da câmera:** o pai segue o jogador e aponta; a câmera é filha dele, com este componente. O tremor fica nela, e o pai nunca o vê.
- **Unidades:** `maximo` é 0,35 unidade com trauma 1. Em jogo 3D com a câmera perto do personagem, comece com `maximo` em 0,1 e deixe o giro.
- **Alvo:** `visual` é o filho que tem a malha ou o sprite, com o pivô no pé. O colisor fica no pai e não muda de tamanho.

## Com Cinemachine

O `CinemachineBrain` escreve a posição da câmera todo quadro, então `CameraQueTreme` no mesmo objeto briga com ele. Use Impulse:

```csharp demo/unity/TremorPorImpulso.cs#impulso
using Unity.Cinemachine;
using UnityEngine;

// Com Cinemachine, no lugar de CameraQueTreme. A CinemachineCamera precisa da extensão Cinemachine Impulse Listener.
[RequireComponent(typeof(CinemachineImpulseSource))]
public sealed class TremorPorImpulso : MonoBehaviour
{
    [SerializeField] float maximo = 0.35f;            // unidades, com trauma 1
    [SerializeField, Range(0f, 1f)] float forca = 1f;
    CinemachineImpulseSource fonte;

    /// Opção do menu, de 0 a 1.
    public float Forca { get => forca; set => forca = Mathf.Clamp01(value); }

    void Awake() => fonte = GetComponent<CinemachineImpulseSource>();

    // No Start, e não no Awake: no editor, o pacote recria o gerente depois dos Awake da primeira cena, e o ajuste se perde.
    void Start() => CinemachineImpulseManager.Instance.IgnoreTimeScale = true;

    /// direcao: para onde o golpe empurra.
    public void Bater(float trauma, Vector3 direcao) =>
        fonte.GenerateImpulseWithVelocity(direcao.normalized * (maximo * trauma * trauma * forca)); // o tamanho deste vetor é o deslocamento da câmera
}
```

Em `Impacto.cs`, troque o campo por `TremorPorImpulso` e chame `Bater(n.trauma, direcaoDoGolpe)`.

- **No `CinemachineImpulseSource`:** *Impulse Type* em *Uniform*, *Impulse Shape* em *Rumble* e duração de 0,3 s. *Rumble* pulsa várias vezes; *Recoil* e *Bump* dão um empurrão só, bons para tiro.
- **Na `CinemachineCamera`:** *Add Extension → Cinemachine Impulse Listener*, com *Signal Combination Mode* em *Use Largest*. O padrão soma os golpes seguidos, sem o limite que o trauma tem.
- **O tamanho do vetor é o deslocamento, em unidades,** com *Uniform*. `GenerateImpulseWithForce(1f)`, com a velocidade padrão, desloca a câmera uma unidade inteira.
- **O segundo tremor do Listener** (*Reaction Settings*) só começa com impulso acima de 0,032 unidade. O nível médio dá 0,0315 e não chega lá; o forte dá 0,17.

Os dois últimos foram lidos no código do pacote, versão 3.1: [CinemachineImpulseDefinition.cs](https://github.com/Unity-Technologies/com.unity.cinemachine/blob/release/3.1/com.unity.cinemachine/Runtime/Impulse/CinemachineImpulseDefinition.cs) e `CinemachineImpulseListener.cs`, abertos em 30/12/2026. Da Unity 6.6 em diante, o Cinemachine [já vem com o editor](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/CinemachineImpulse.html).

## Conferir no editor

- Com `Debug.Log(Time.timeScale)` por quadro, a 60 FPS, o golpe médio mostra 4 quadros em 0,05 e o forte, 8.
- Bata 20 vezes seguidas e espere 1 s: a posição local da câmera volta ao valor de antes, exata.
- Abra o menu no meio de um golpe forte e feche: o jogo termina a pausa e volta a 1.
- Ponha `Forca` em 0: a câmera não se mexe, e o alvo ainda achata.

## Só na Unity

- **`WaitForSeconds` para medir a pausa:** ele conta o tempo do jogo. Com a escala em 0,05, esperar 0,06 s demora 1,2 s.
- **A mudança de `timeScale` só vale no quadro seguinte** ([documentação](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/time/timescale), aberta em 30/12/2026). Por isso `Relogio` escreve na hora do golpe e não desconta esse quadro da pausa.
- **`Time.unscaledDeltaTime` dentro do `FixedUpdate`** devolve o passo fixo, e não o tempo do quadro. Tremor e mola ficam no `LateUpdate`.
- **`timeScale` em 0 no lugar de 0,05:** `FixedUpdate` e `WaitForSeconds` param de vez, e uma corrotina que desligaria a pausa nunca acorda.
- **Câmera lenta longa** deixa a física aos trancos, porque o `FixedUpdate` roda menos vezes por segundo real. Ligue *Interpolate* nos corpos, ou multiplique `Time.fixedDeltaTime` pela escala. Na pausa do golpe, não precisa.
- **`IgnoreTimeScale` do Impulse ligado no `Awake`** se perde no editor, na primeira cena, e o tremor congela junto com o jogo. Ligue no `Start`.
