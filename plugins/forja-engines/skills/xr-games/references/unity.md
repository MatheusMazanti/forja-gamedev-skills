# VR e AR na Unity, com o XR Interaction Toolkit 3

**Prova:** compila e a lógica foi testada; não rodou no editor nem em headset (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova) e o XR Interaction Toolkit (XRI) 3.7. Os valores de fábrica e as contas do XRI foram lidos no código da 3.7.0, em 30/12/2026.

O XRI já faz locomoção, pegar, raio e vinheta. O seu trabalho é ligar, trocar os valores de fábrica e escrever o que ele não tem.

## Monte o projeto

1. *Package Manager*: `com.unity.xr.interaction.toolkit` 3.7, `com.unity.xr.openxr` 1.18 e, para dedos, `com.unity.xr.hands`. Em AR, `com.unity.xr.arfoundation` 6.
2. *Project Settings > XR Plug-in Management*: marque **OpenXR** na aba de cada plataforma. Em *OpenXR*, acrescente os *Interaction Profiles* dos controles que você aceita: sem o perfil, o botão não chega. Resolva tudo o que o *Project Validation* acusar.
3. No XRI, importe os *Samples*: **Starter Assets** (o prefab **XR Origin (XR Rig)** e as ações) e **XR Interaction Simulator**.
4. Troque a câmera da cena pelo **XR Origin (XR Rig)**. *Tracking Origin Mode* em **Floor**: o prefab vem em *Not Specified*, e em *Device* a altura é um número fixo (1,36 m), e não a da pessoa.
5. O prefab não traz a vinheta: ponha o **TunnelingVignette**, dos Starter Assets, como filho da *Main Camera*, e acrescente à lista dele cada *provider* que move ou gira.
6. **O teleporte do rig só pousa onde você deixar.** Ponha **Teleportation Area** no chão, um objeto com `Collider` (*GameObject > XR > Teleportation Area* cria um), ou **Teleportation Anchor** em um ponto fixo. Nos dois, *Interaction Layer Mask* em **Teleport**, a camada 31, que o *Project Validation* cria: é a única que o *Teleport Interactor* do rig enxerga, e o componente nasce em *Default*. Sem isso, o arco aparece e soltar não faz nada.
7. *Render Mode* em **Single Pass Instanced / Multi-view**, ou a cena inteira é desenhada duas vezes. Shader seu precisa das macros `UNITY_VERTEX_INPUT_INSTANCE_ID` e `UNITY_VERTEX_OUTPUT_STEREO`: sem elas, aparece em um olho só.

## Troque os valores de fábrica

| Componente | De fábrica | Use | Por quê |
|---|---|---|---|
| `XRGrabInteractable`, *Throw Smoothing Duration* | 0,25 s | 0,05 | a média de 0,25 s pega a mão ainda parada |
| `XRGrabInteractable`, *Throw Velocity Scale* | 1,5 | 1 | os dois juntos fazem o arremesso mudar com a taxa: 3,2 m/s a 72 Hz e 5,4 a 120 Hz, para a mesma mão a 6 m/s |
| `SnapTurnProvider`, *Turn Amount* | 45° | 30° | número desta skill; 45° também é usual |
| `SnapTurnProvider`, *Enable Turn Around* | ligado | desligado, se o analógico para trás fizer outra coisa | puxar para trás vira 180° |
| `ContinuousMoveProvider`, *Move Speed* | 2,5 m/s no prefab | 1,5 | passo de gente |
| `TunnelingVignette`, *Aperture Size* | 0,7 | 0,5 | pela conta do shader, a abertura é o seno da metade do ângulo: 0,7 dá 44°, e 0,5 dá 30° |
| *Project Settings > Time > Fixed Timestep* | 0,02 | 1 / taxa do aparelho | a 50 Hz, o que a mão empurra treme; o `ConfortoXR` faz isso |

As velocidades da segunda linha saem de `node scripts/xr.mjs --arremesso`, que repete a conta do XRI na mesma trajetória. Com 0,05 e 1, ela dá de 5,5 a 5,6 m/s nas três taxas. Para um jogo em que arremessar é o assunto, use o `PegavelXR`.

## Arremesso certo

`ArremessoXR.cs` é a conta. `PegavelXR.cs` entra no lugar do *XR Grab Interactable*. Para não perder os valores, troque o campo *Script* com o Inspector em modo Debug.

```csharp demo/unity/ArremessoXR.cs#arremesso
using System.Collections.Generic;
using UnityEngine;

/// A velocidade do que a mão larga. Guarde a pose do objeto no espaço do XR Origin: teleporte e giro não entram na conta.
public sealed class ArremessoXR
{
    struct Amostra { public double t; public Vector3 p; public Quaternion q; }

    readonly float memoria, janela; // s de amostras guardadas, e s do trecho em que a velocidade é medida
    readonly List<Amostra> amostras = new List<Amostra>();

    public ArremessoXR(float memoria = 0.12f, float janela = 0.04f) { this.memoria = memoria; this.janela = janela; }

    public void Esquecer() => amostras.Clear();

    /// Uma vez por quadro, com o objeto na mão. t em segundos.
    public void Guardar(double t, Vector3 p, Quaternion q)
    {
        amostras.Add(new Amostra { t = t, p = p, q = q });
        while (t - amostras[0].t > memoria) amostras.RemoveAt(0);
    }

    /// O trecho mais rápido da memória: quando o dedo abre, a mão já está freando. Em m/s e rad/s.
    public void Soltar(out Vector3 velocidade, out Vector3 giro)
    {
        velocidade = giro = Vector3.zero;
        for (int i = 0; i < amostras.Count; i++)
        {
            int j = i + 1;
            while (j < amostras.Count && amostras[j].t - amostras[i].t < janela - 1e-6) j++;
            if (j >= amostras.Count) return;
            float dt = (float)(amostras[j].t - amostras[i].t);
            Vector3 v = (amostras[j].p - amostras[i].p) / dt;
            if (v.magnitude < velocidade.magnitude) continue;
            velocidade = v;
            giro = GiroEntre(amostras[i].q, amostras[j].q, dt);
        }
    }

    static Vector3 GiroEntre(Quaternion a, Quaternion b, float dt)
    {
        Quaternion d = b * Quaternion.Inverse(a);
        var eixo = new Vector3(d.x, d.y, d.z);
        float s = eixo.magnitude;
        if (s < 1e-5f) return Vector3.zero;
        return eixo * ((d.w < 0f ? -1f : 1f) * 2f * Mathf.Atan2(s, Mathf.Abs(d.w)) / s / dt); // q e -q são a mesma rotação: vá pelo lado curto
    }
}
```

```csharp demo/unity/PegavelXR.cs#pegavel
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR.Interaction.Toolkit;
using UnityEngine.XR.Interaction.Toolkit.Interactables;

/// XR Grab Interactable que sai da mão com a velocidade certa em qualquer taxa de quadros. Troque o componente e deixe Throw On Detach ligado.
/// Os outros campos de Throw deixam de valer.
public class PegavelXR : XRGrabInteractable
{
    [SerializeField] Transform centro; // filho vazio no centro de massa; sem ele, vale o pivô. Em uma espada, a diferença dobra a velocidade

    readonly ArremessoXR memoria = new ArremessoXR();
    Rigidbody corpo;
    XROrigin origem;

    protected override void Awake()
    {
        base.Awake();
        corpo = GetComponent<Rigidbody>();
        if (centro == null) centro = transform;
    }

    protected override void OnSelectEntered(SelectEnterEventArgs args)
    {
        base.OnSelectEntered(args);
        memoria.Esquecer();
        origem = args.interactorObject.transform.GetComponentInParent<XROrigin>(); // nulo em encaixe de parede (socket)
    }

    public override void ProcessInteractable(XRInteractionUpdateOrder.UpdatePhase updatePhase)
    {
        base.ProcessInteractable(updatePhase);
        if (updatePhase != XRInteractionUpdateOrder.UpdatePhase.Dynamic || !isSelected || origem == null) return;
        // Onde o objeto estaria se fosse soldado na mão. O Rigidbody chega lá um passo de física depois, e com a força limitada.
        Transform mao = interactorsSelecting[0].GetAttachTransform(this), cabo = GetAttachTransform(interactorsSelecting[0]), sala = origem.Origin.transform;
        Quaternion giro = mao.rotation * Quaternion.Inverse(cabo.rotation);
        memoria.Guardar(Time.timeAsDouble, sala.InverseTransformPoint(mao.position + giro * (centro.position - cabo.position)), Quaternion.Inverse(sala.rotation) * giro * transform.rotation);
    }

    protected override void Detach()
    {
        base.Detach();
        if (!throwOnDetach || corpo.isKinematic || origem == null) return;
        memoria.Soltar(out Vector3 v, out Vector3 w);
        Transform sala = origem.Origin.transform;
        Vector3 andando = sala.TryGetComponent(out CharacterController pernas) ? pernas.velocity : Vector3.zero; // quem corre e larga, larga correndo
        corpo.linearVelocity = sala.TransformDirection(v) + andando;
        corpo.angularVelocity = sala.TransformDirection(w);
    }
}
```

Com duas mãos no mesmo objeto, vale a primeira. O teleporte não entra na conta, e o passo do `CharacterController`, sim.

## Painel no mundo

```csharp demo/unity/MedidaXR.cs#medida
using System.Collections.Generic;
using UnityEngine;

/// Tamanho em graus, lugar do painel, altura de quem joga sentado e taxa do aparelho: a conta, sem a cena.
public static class MedidaXR
{
    /// Quanto um objeto de `tamanho` metros ocupa da vista, e o contrário.
    public static float EmGraus(float tamanho, float distancia) => 2f * Mathf.Atan(tamanho / 2f / distancia) * Mathf.Rad2Deg;
    public static float EmMetros(float graus, float distancia) => 2f * distancia * Mathf.Tan(graus / 2f * Mathf.Deg2Rad);

    /// Na direção em que a pessoa está virada, e um pouco abaixo dos olhos. A inclinação da cabeça não conta: quem abre o menu olhando para o chão não quer o menu no chão.
    public static Vector3 NaFrente(Vector3 olhos, Vector3 frente, float distancia, float abaixo)
    {
        var plano = new Vector3(frente.x, 0f, frente.z).normalized;
        return olhos + plano * (distancia * Mathf.Cos(abaixo * Mathf.Deg2Rad)) + Vector3.down * (distancia * Mathf.Sin(abaixo * Mathf.Deg2Rad));
    }

    /// m para subir quem joga sentado até a altura em que o jogo foi desenhado. Quem já é mais alto fica como está.
    public static float SubirSentado(float olhos, float alturaDoJogo) => Mathf.Max(0f, alturaDoJogo - olhos);
}
```

```csharp demo/unity/PainelXR.cs#painel
using UnityEngine;

/// Canvas em World Space que abre na frente de quem joga e fica parado no mundo. Ligue o objeto para abrir.
public sealed class PainelXR : MonoBehaviour
{
    [SerializeField] Transform cabeca;               // a Main Camera do XR Origin
    [SerializeField] float larguraDoCanvas = 1000f;  // o Width do RectTransform
    [SerializeField] float graus = 40f;              // quanto o painel ocupa da vista
    [SerializeField] float distancia = 1.5f, abaixo = 10f; // m, e graus abaixo dos olhos

    void OnEnable() => Abrir();

    /// Chame também quando a pessoa recentrar.
    public void Abrir()
    {
        Vector3 lugar = MedidaXR.NaFrente(cabeca.position, cabeca.forward, distancia, abaixo);
        transform.SetPositionAndRotation(lugar, Quaternion.LookRotation(lugar - cabeca.position)); // a frente do Canvas aponta para longe de quem lê
        transform.localScale = Vector3.one * (MedidaXR.EmMetros(graus, distancia) / larguraDoCanvas);
    }
}
```

No Canvas: *Render Mode* em **World Space** e **Tracked Device Graphic Raycaster** no lugar do *Graphic Raycaster*. No *EventSystem*, **XR UI Input Module**. Sem os dois, o raio atravessa o menu. Em um Canvas de 1000 de largura aberto em 40°, a letra de leitura (1,5°) tem 36 de altura, e o menor botão (2,4°), 57.

## Conforto

No rig, cada mão tem um **Controller Input Action Manager**, e é ele que liga e desliga as ações do analógico. De fábrica, a mão esquerda vem com *Smooth Motion Enabled*: anda contínuo e não teleporta. A direita teleporta e gira em passos. Ligar o `ContinuousTurnProvider` sem mudar *Smooth Turn Enabled* deixa a pessoa sem giro nenhum. O `ConfortoXR` mexe nesse componente. Se o seu código tem `.asmdef`, acrescente a referência a `Unity.XR.Interaction.Toolkit.Samples.StarterAssets`.

```csharp demo/unity/ConfortoXR.cs#conforto
using System.Collections;
using System.Collections.Generic;
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Comfort;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Turning;
using UnityEngine.XR.Interaction.Toolkit.Samples.StarterAssets;

/// As opções de conforto do menu, com o mais confortável como padrão. Fica no XR Origin (XR Rig).
public sealed class ConfortoXR : MonoBehaviour
{
    [SerializeField] XROrigin origem;
    [SerializeField] ControllerInputActionManager maoEsquerda, maoDireita; // no Left Controller e no Right Controller
    [SerializeField] SnapTurnProvider giroEmPassos;
    [SerializeField] TunnelingVignetteController vinheta;
    [SerializeField] float alturaDoJogo = 1.65f;         // m dos olhos

    void Awake() => Aplicar(false, false, true, 30f); // de fábrica, o analógico esquerdo do rig já anda contínuo

    /// O passo da física segue o aparelho. A 50 Hz, que é o padrão, o que a mão empurra treme em um aparelho de 72 ou 90.
    IEnumerator Start()
    {
        var telas = new List<XRDisplaySubsystem>();
        float limite = Time.realtimeSinceStartup + 5f, hz = 0f; // o aparelho liga alguns quadros depois da cena
        while (hz <= 0f && Time.realtimeSinceStartup < limite)
        {
            yield return null;
            SubsystemManager.GetSubsystems(telas);
            if (telas.Count > 0 && telas[0].running) telas[0].TryGetDisplayRefreshRate(out hz);
        }
        if (hz > 0f) Time.fixedDeltaTime = 1f / hz;
        else Debug.LogWarning("Nenhum headset em 5 s: o jogo segue na tela comum.");
    }

    /// Quem escolhe as ações de cada analógico é o ControllerInputActionManager. Desligar o provider de um giro não liga a ação do outro.
    /// Com o andar contínuo, o analógico esquerdo só anda: o direito gira e teleporta.
    public void Aplicar(bool girarContinuo, bool andarContinuo, bool comVinheta, float grausPorPasso)
    {
        maoEsquerda.smoothMotionEnabled = andarContinuo;
        maoDireita.smoothMotionEnabled = false;
        maoEsquerda.smoothTurnEnabled = maoDireita.smoothTurnEnabled = girarContinuo;
        giroEmPassos.turnAmount = grausPorPasso;
        vinheta.gameObject.SetActive(comVinheta);
    }

    /// Chame com a pessoa olhando para a frente. Sentado, os olhos sobem até a altura do jogo; em pé, valem os dela.
    public void Sentar(bool sentado)
    {
        float olhos = origem.CameraInOriginSpaceHeight - origem.CameraFloorOffsetObject.transform.localPosition.y;
        origem.CameraFloorOffsetObject.transform.localPosition = Vector3.up * (sentado ? MedidaXR.SubirSentado(olhos, alturaDoJogo) : 0f);
    }
}
```

Os testes, em [XRTestes.cs](../demo/unity/XRTestes.cs), servem no Edit Mode do seu projeto.

## Desempenho

- **Foveated rendering:** em *OpenXR*, ligue *Foveated Rendering* com a API **SRP Foveation**, e ponha `foveatedRenderingLevel = 1f` no `XRDisplaySubsystem` quando o jogo começa: marcar a opção no projeto não basta ([guia do Android XR](https://developer.android.com/develop/xr/unity/performance/openxr-feature-settings), aberto em 30/12/2026).
- **URP em headset com Android,** como ponto de partida: Vulkan, MSAA 4x, sem HDR e sem pós-processo.
- **Meça no aparelho.** O Play do editor, pelo cabo, usa a placa do PC.

## AR

Com o AR Foundation, o **XR Origin** ganha `ARPlaneManager`, `ARRaycastManager` e `ARAnchorManager`, e a câmera, `ARCameraManager`, com *Light Estimation* ligado. Prenda com `await ancoras.TryAddAnchorAsync(pose)` e ponha o objeto **como filho da âncora**: guardar só a posição escorrega quando o aparelho corrige o mapa. A opção **XR Simulation**, em *XR Plug-in Management*, põe uma sala de mentira no Play do editor. Conferido na [documentação do AR Foundation 6.7](https://docs.unity3d.com/Packages/com.unity.xr.arfoundation@6.7/manual/features/anchors/aranchormanager.html), aberta em 30/12/2026.

## Conferir no editor

- *Project Settings > XR Plug-in Management > XR Interaction Toolkit*: ligue **Use XR Interaction Simulator in scenes**. No Play, Tab troca entre andar e mexer nos aparelhos, `[` e `]` escolhem o controle, e a mesma tecla duas vezes troca controle por mão.
- No simulador, teleporte com as duas mãos. Depois ligue as opções do menu, uma por vez: com giro contínuo, o analógico direito gira sem passos; com andar contínuo, o esquerdo anda, e o direito ainda teleporta.
- Largue com a mão parada: o objeto cai reto. Teleporte segurando e solte na hora: ele não sai voando.
- `Time.fixedDeltaTime` mostra 0,0139 em um aparelho de 72 Hz, e 0,0111 em um de 90.
- Abra o painel olhando para o chão: ele aparece na altura dos olhos, 26 cm abaixo, a 1,5 m.

## Só na Unity

- **Código de XRI 2 não compila ou avisa.** Os tipos mudaram de espaço de nomes (`XRGrabInteractable` está em `...Toolkit.Interactables`). `ActionBasedController`, `LocomotionSystem` e `ActionBasedSnapTurnProvider` ficaram obsoletos: a entrada vai em cada interactor, e o lugar deles é de `LocomotionMediator` e `SnapTurnProvider` ([guia de atualização](https://docs.unity3d.com/Packages/com.unity.xr.interaction.toolkit@3.7/manual/upgrade-guide-3.0.html), aberto em 30/12/2026).
- **Variante do rig da 2.x quebra:** o prefab da 3 tem outro GUID e o *Near-Far Interactor*. Refaça a variante.
- **`Screen Space - Overlay` não aparece no headset.** Todo HUD é World Space.
- **Rigidbody cinemático não é arremessado.** O XRI só avisa no Console.
- **O simulador vai junto no build** se você puser o prefab na cena. Pela opção do projeto, ele só existe no editor.
