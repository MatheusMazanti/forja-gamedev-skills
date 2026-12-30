# Camera systems na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) ou mais nova, até a 6.7, com o pacote Input System. A segunda metade usa a Cinemachine 3.1.

Os testes estão em [CameraTestes.cs](../demo/unity/CameraTestes.cs) e servem também no Edit Mode do seu projeto. Eles chegam aos números da skill a 30, 60 e 144 quadros por segundo. [CinemachineTestes.cs](../demo/unity/CinemachineTestes.cs) só compila com o pacote: não o copie se escolher o código próprio.

## Escolha um dos dois caminhos

| | Código próprio | Cinemachine 3 |
|---|---|---|
| Uma câmera, sempre a mesma | melhor: poucos arquivos, testados sem o editor | funciona, com mais peças |
| Várias câmeras com mistura entre elas, cutscene no Timeline | você escreveria a mistura | melhor: prioridade e mistura prontas |
| Câmera ajustada por quem não programa | campos no Inspector | melhor: guias na *Game view* |
| Altura que só muda ao pousar | pronta em `AlturaDePouso` | não tem: siga um objeto vazio que você move com essa classe |

Não use os dois na mesma `Camera`: o `CinemachineBrain` escreve a posição todo quadro e apaga a sua. Da Unity 6.6 em diante, a Cinemachine já vem com o editor; antes, instale `com.unity.cinemachine` 3.1 ([manual](https://docs.unity3d.com/Packages/com.unity.cinemachine@3.1/manual/index.html), aberto em 30/12/2026).

## A ordem do quadro, que é de onde vem o tremor

```text
FixedUpdate (0, 1 ou mais vezes) → física → Update → LateUpdate dos outros → LateUpdate da câmera
```

- **Corpo com física:** ligue *Interpolate* no `Rigidbody` e leia `transform.position`, que vem interpolado para o quadro. `Rigidbody.position` é a posição do último passo da física, e a 144 quadros com física de 50 por segundo ela repete em dois de cada três quadros.
- **Câmera movida no `FixedUpdate`** treme pelo mesmo motivo, mesmo com o alvo interpolado.
- **`[DefaultExecutionOrder(100)]`** põe a câmera depois de quem ainda move o alvo no `LateUpdate`. É a mesma ordem do `CinemachineBrain`.
- **A velocidade também anda em degraus.** A mira à frente usa a velocidade da física. Crua, a 144 quadros, ela dá trancos de 0,3 grau na mira (5 px em 1080 linhas) em curva de 10 m/s² a 20 m/s. `VelocidadeNoQuadro` a interpola, e o tranco some.

## As contas

Classes comuns, sem componente. O amortecimento é `Mathf.SmoothDamp`, a mesma mola crítica do `SKILL.md`, com o `dt` passado à mão para poder ser testada.

```csharp demo/unity/Perseguicao.cs#perseguicao
using System;
using UnityEngine;

/// Câmera atrás de um veículo: a mola fica no ângulo e no recuo, e a posição sai deles. Ângulos em graus.
[Serializable]
public sealed class Perseguicao
{
    public float tempo = 0.25f;                      // s da mola
    public float recuo = 6f, folga = 1.5f;           // m parado, e quanto a mais na velocidade máxima
    public float altura = 2.2f;                      // m
    public float olhar = 0.4f;                       // s à frente
    public float velocidadeMaxima = 64f;             // m/s: 230 km/h
    public float pancada = 0.1f;                     // s que a mira leva para aceitar uma velocidade nova
    public float caminho = 0.5f;                     // na derrapagem, de 0 (atrás do bico) a 1 (atrás de onde o veículo vai)
    public float fovParado = 60f, fovNoMaximo = 78f; // graus na vertical, como em Camera.fieldOfView

    public Vector3 Posicao { get; private set; }
    public Vector3 Mira { get; private set; }
    public float Recuo { get; private set; }
    public float Fov { get; private set; }
    float angulo, vAngulo, vRecuo;
    Vector3 suave, vSuave;
    bool comecou;

    /// Ao começar e ao teleportar: atrás do veículo, sem deslizar até lá.
    public void Iniciar(float graus) { angulo = graus; Recuo = recuo; vAngulo = vRecuo = 0f; vSuave = Vector3.zero; comecou = false; }

    /// Uma vez por quadro. graus: o giro do veículo em Y. velocidade: nos eixos do mundo, em m/s.
    public void Passo(Vector3 alvo, float graus, Vector3 velocidade, float dt)
    {
        velocidade.y = 0f; // salto e buraco não balançam a mira
        float rapidez = Mathf.Clamp01(velocidade.magnitude / velocidadeMaxima);
        float desvio = Mathf.DeltaAngle(graus, Mathf.Atan2(velocidade.x, velocidade.z) * Mathf.Rad2Deg);
        if (Mathf.Abs(desvio) < 86f) graus += desvio * caminho * Mathf.Min(1f, velocidade.magnitude / 14f); // de ré e parado, vale só o bico
        // DeltaAngle vai pelo lado curto: sem ele, a câmera dá a volta quando o giro passa de 360 para 0.
        angulo = Mathf.SmoothDamp(angulo, angulo + Mathf.DeltaAngle(angulo, graus), ref vAngulo, tempo, Mathf.Infinity, dt);
        Recuo = Mathf.SmoothDamp(Recuo, recuo + folga * rapidez, ref vRecuo, tempo, Mathf.Infinity, dt);
        Posicao = alvo + Quaternion.Euler(0f, angulo, 0f) * new Vector3(0f, altura, -Recuo);
        // Na batida a velocidade muda em um quadro: crua, ela viraria a câmera até 20 graus de uma vez.
        suave = comecou ? Vector3.SmoothDamp(suave, velocidade, ref vSuave, pancada, Mathf.Infinity, dt) : velocidade;
        comecou = true;
        Mira = alvo + suave * olhar;
        Fov = Mathf.Lerp(fovParado, fovNoMaximo, Mathf.Pow(Mathf.Clamp01(suave.magnitude / velocidadeMaxima), 1.5f));
    }
}
```

```csharp demo/unity/VelocidadeNoQuadro.cs#velocidade
using UnityEngine;

/// A velocidade da física interpolada para o quadro, como o transform já vem.
/// Crua, ela muda só a cada passo da física, e a câmera que mira pela velocidade anda em degraus.
public sealed class VelocidadeNoQuadro
{
    Vector3 antes, agora;

    public void Fisica(Vector3 velocidade) { antes = agora; agora = velocidade; } // uma vez por FixedUpdate

    /// tempo, tempoFixo e passo: Time.time, Time.fixedTime e Time.fixedDeltaTime.
    public Vector3 Em(float tempo, float tempoFixo, float passo) => Vector3.Lerp(antes, agora, (tempo - tempoFixo) / passo);
}
```

```csharp demo/unity/Braco.cs#braco
using System;
using UnityEngine;

/// Distância da câmera quando uma parede entra no caminho: encurta na hora, volta devagar.
[Serializable]
public sealed class Braco
{
    public float raio = 0.25f;        // m da esfera: passa do canto do plano de corte próximo, com Near em 0,1
    public float tempoDeVolta = 0.4f; // s
    float encurtado, v;

    public void Iniciar() => encurtado = v = 0f;

    /// desejada: sem parede. livre: até onde a esfera andou sem bater, ou infinito.
    public float Passo(float desejada, float livre, float dt)
    {
        float falta = Mathf.Max(0f, desejada - livre);
        if (falta >= encurtado) { encurtado = falta; v = 0f; } // na hora: um quadro de atraso mostra o lado de dentro da parede
        else encurtado = Mathf.SmoothDamp(encurtado, falta, ref v, tempoDeVolta, Mathf.Infinity, dt);
        return desejada - encurtado;
    }
}
```

```csharp demo/unity/AlturaDePouso.cs#altura
using System;
using UnityEngine;

/// Altura que a câmera segue: espera o pouso para subir, e acompanha a queda.
[Serializable]
public sealed class AlturaDePouso
{
    public float subir = 0.4f;  // s da mola, depois de pousar mais alto
    public float descer = 0.1f; // s da mola na queda: quem cai precisa ver onde vai pousar
    public float folga = 3f;    // m acima do último chão sem mexer a câmera: um pouco mais que o pulo

    public float Valor { get; private set; }
    float chao, v;

    public void Iniciar(float y) { Valor = chao = y; v = 0f; }

    public float Passo(float y, bool noChao, float dt)
    {
        if (noChao || y < chao) chao = y;
        else if (y > chao + folga) chao = y - folga; // elevador, trampolim, voo
        return Valor = Mathf.SmoothDamp(Valor, chao, ref v, chao < Valor ? descer : subir, Mathf.Infinity, dt);
    }
}
```

```csharp demo/unity/Orbita.cs#orbita
using System;
using UnityEngine;

/// Terceira pessoa: o jogador gira a câmera em volta de um ponto que segue o personagem com mola.
[Serializable]
public sealed class Orbita
{
    public float distancia = 4f;               // m
    public float altura = 1.5f;                // m, do pé do personagem até o ponto que fica no centro da tela
    public float tempo = 0.15f;                // s da mola na horizontal: a 6 m/s, a câmera fica 0,9 m para trás
    public float olharMin = -30f, olharMax = 70f; // graus: negativo olha para cima
    public AlturaDePouso vertical = new AlturaDePouso();

    public float Giro { get; private set; }
    public float Inclinacao { get; private set; }
    public Vector3 Centro { get; private set; }
    public Quaternion Rotacao => Quaternion.Euler(Inclinacao, Giro, 0f);
    public Vector3 Posicao => Centro - Rotacao * Vector3.forward * distancia; // sem parede no caminho
    float vx, vz;

    /// Ao começar e ao teleportar.
    public void Iniciar(Vector3 pe, float giro, float inclinacao = 15f)
    {
        Giro = giro; Inclinacao = inclinacao; vx = vz = 0f;
        vertical.Iniciar(pe.y);
        Centro = pe + Vector3.up * altura;
    }

    public void Girar(Vector2 graus)
    {
        Giro = Mathf.Repeat(Giro + graus.x, 360f);
        Inclinacao = Mathf.Clamp(Inclinacao + graus.y, olharMin, olharMax);
    }

    public void Passo(Vector3 pe, bool noChao, float dt) => Centro = new Vector3(
        Mathf.SmoothDamp(Centro.x, pe.x, ref vx, tempo, Mathf.Infinity, dt),
        vertical.Passo(pe.y, noChao, dt) + altura,
        Mathf.SmoothDamp(Centro.z, pe.z, ref vz, tempo, Mathf.Infinity, dt));
}
```

```csharp demo/unity/Olhar.cs#olhar
using System;
using UnityEngine;

/// O que o mouse ou o analógico pedem, em graus de giro (x) e de inclinação (y).
[Serializable]
public sealed class Olhar
{
    public float grausPorPixel = 0.1f;   // mouse
    public float grausPorSegundo = 180f; // analógico no fim do curso
    public float sensibilidade = 1f;     // opção do menu
    public bool inverterX, inverterY;    // opções do menu

    /// O mouse já entrega o quanto andou neste quadro. O analógico entrega velocidade, e só ele usa o dt.
    public Vector2 Graus(Vector2 valor, bool mouse, float dt)
    {
        Vector2 g = valor * ((mouse ? grausPorPixel : grausPorSegundo * dt) * sensibilidade);
        return new Vector2(inverterX ? -g.x : g.x, inverterY ? g.y : -g.y); // para cima, a inclinação diminui
    }
}
```

```csharp demo/unity/SeguirDeLado.cs#de-lado
using System;
using UnityEngine;

/// Câmera 2D: zona morta, antecipação na direção do movimento, mola, e corte quando o alvo teleporta. Tudo em fração da tela: serve a qualquer Size.
[Serializable]
public sealed class SeguirDeLado
{
    public float tela = 17.8f;                  // unidades de largura que a câmera mostra: 2 × Size × Aspect (Size 5 em 16:9)
    public float velocidadeMaxima = 6f;         // a do personagem, em unidades por segundo
    public float frente = 0.15f, morta = 0.02f; // frações da tela: quanto ela olha à frente, e quanto ele anda sem mexê-la
    public float tempo = 0.3f;                  // s da mola na horizontal
    public AlturaDePouso vertical = new AlturaDePouso();

    public Vector2 Posicao { get; private set; }
    float v;

    public void Iniciar(Vector2 alvo) { Posicao = alvo; v = 0f; vertical.Iniciar(alvo.y); }

    public void Passo(Vector2 alvo, float velocidadeX, bool noChao, float dt)
    {
        float corte = 2f * tela, zonaMorta = morta * tela, maisAFrente = frente * tela, antecipar = maisAFrente / velocidadeMaxima;
        if ((alvo - Posicao).magnitude > corte) { Iniciar(alvo); return; } // deslizar por meia fase dá enjoo
        float x = Posicao.x, meta = alvo.x + Mathf.Clamp(velocidadeX * antecipar, -maisAFrente, maisAFrente);
        meta = Mathf.Abs(meta - x) <= zonaMorta ? x : meta - Mathf.Sign(meta - x) * zonaMorta; // só o que passou da zona
        meta += velocidadeX * tempo; // a mola fica velocidade × tempo para trás: isto devolve
        Posicao = new Vector2(Mathf.SmoothDamp(x, meta, ref v, tempo, Mathf.Infinity, dt), vertical.Passo(alvo.y, noChao, dt));
    }
}
```

| Medido na lógica, fora do editor | 30 quadros | 60 | 144 |
|---|---|---|---|
| Veículo, de 0 a 230 km/h com curva e freada: distância | 6,00 a 7,50 m | igual | igual |
| Veículo: maior diferença de posição para 60 quadros | 0,09 m | | 0,12 m |
| Terceira pessoa a 6 m/s: quanto a câmera fica para trás | 0,80 m | 0,85 m | 0,88 m |
| 2D a 6 unidades/s, com 17,8 de largura: quanto a tela mostra a mais à frente | 2,41 (14%) | 2,36 (13%) | 2,33 (13%) |
| Parede sai do caminho: tempo até voltar de 1 a 5,5 m, com 6 pedidos | 0,80 s | 0,78 s | 0,78 s |

## Os componentes

Monte assim: um objeto vazio com o componente e a `Camera` como filha dele, com posição e giro zerados. O tremor de `game-feel` (`CameraQueTreme`) vai na filha, e o seguimento nunca o vê. Na câmera, *Near* em 0,1: o canto do plano próximo fica a 0,19 m do centro, dentro da esfera de 0,25 m. Com *Near* em 0,3, seriam 0,58 m, e a quina da parede apareceria cortada.

**A parede só segura a câmera se a camada dela estiver marcada em `paredes`.** Crie a camada *Personagem* em *Edit → Project Settings → Tags and Layers*, ponha nela o personagem (ou o veículo) com os filhos, e marque em `paredes` só as camadas do cenário. Em *Nothing*, a câmera atravessa tudo, e o componente avisa no console.

Atrás de um veículo com `Rigidbody`:

```csharp demo/unity/CameraDePerseguicao.cs#camera-perseguicao
using UnityEngine;

// No objeto pai da câmera. A câmera é filha dele, com posição e giro zerados: o tremor de game-feel mexe só nela.
[DefaultExecutionOrder(100)] // depois de quem ainda move o veículo no LateUpdate
public sealed class CameraDePerseguicao : MonoBehaviour
{
    [SerializeField] Rigidbody veiculo;  // com Interpolate
    [SerializeField] Camera lente;       // a câmera filha
    [SerializeField] LayerMask paredes = 1; // a camada Default; marque só o cenário
    [SerializeField] float centro = 1f;  // m acima da origem do veículo: daqui sai a esfera que procura parede
    [SerializeField] Perseguicao seguir = new Perseguicao();
    [SerializeField] Braco braco = new Braco();
    readonly VelocidadeNoQuadro velocidade = new VelocidadeNoQuadro();

    void OnEnable()
    {
        if (paredes.value == 0) Debug.LogWarning("Paredes está em Nothing: a câmera vai atravessar tudo.", this);
        Cortar();
    }

    /// Chame depois de teleportar o veículo.
    public void Cortar() { seguir.Iniciar(veiculo.transform.eulerAngles.y); braco.Iniciar(); }

    void FixedUpdate() => velocidade.Fisica(veiculo.linearVelocity);

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        Transform t = veiculo.transform; // o transform vem interpolado para este quadro; veiculo.position é a do último passo da física
        seguir.Passo(t.position, t.eulerAngles.y, velocidade.Em(Time.time, Time.fixedTime, Time.fixedDeltaTime), dt);

        Vector3 origem = t.position + Vector3.up * centro, ate = seguir.Posicao - origem;
        bool bateu = Physics.SphereCast(origem, braco.raio, ate.normalized, out RaycastHit parede, ate.magnitude, paredes, QueryTriggerInteraction.Ignore);
        Vector3 onde = origem + ate.normalized * braco.Passo(ate.magnitude, bateu ? parede.distance : Mathf.Infinity, dt);

        transform.SetPositionAndRotation(onde, Quaternion.LookRotation(seguir.Mira - onde));
        lente.fieldOfView = seguir.Fov;
    }
}
```

Se o seu veículo não usa `Rigidbody`, troque `veiculo.linearVelocity` pela velocidade dele **nos eixos do mundo**. Em eixos do próprio carro, a câmera aponta para o lado errado, sem erro nenhum.

Terceira pessoa, com o `CharacterController` de `character-controller`:

```csharp demo/unity/CameraDeTerceiraPessoa.cs#camera-terceira-pessoa
using UnityEngine;
using UnityEngine.InputSystem;

// No objeto pai da câmera. A câmera é filha dele, com posição e giro zerados.
[DefaultExecutionOrder(100)]
public sealed class CameraDeTerceiraPessoa : MonoBehaviour
{
    [SerializeField] CharacterController personagem; // com a origem no pé
    [SerializeField] InputActionReference olhar;     // Value, Vector2: <Mouse>/delta e <Gamepad>/rightStick
    [SerializeField] LayerMask paredes = 1;          // a camada Default; marque só o cenário
    [SerializeField] Orbita orbita = new Orbita();
    [SerializeField] Olhar opcoes = new Olhar();     // sensibilidade e inversão do menu
    [SerializeField] Braco braco = new Braco();

    void OnEnable()
    {
        if (paredes.value == 0) Debug.LogWarning("Paredes está em Nothing: a câmera vai atravessar tudo.", this);
        olhar.action.Enable();
        Cortar();
    }

    /// Chame depois de teleportar o personagem.
    public void Cortar() { orbita.Iniciar(personagem.transform.position, personagem.transform.eulerAngles.y); braco.Iniciar(); }

    void LateUpdate()
    {
        float dt = Time.deltaTime;
        if (dt == 0f) return; // com o jogo pausado, o mouse não pode girar a câmera
        bool mouse = olhar.action.activeControl?.device is Pointer;
        orbita.Girar(opcoes.Graus(olhar.action.ReadValue<Vector2>(), mouse, dt));
        Vector3 pe = personagem.transform.position;
        orbita.Passo(pe, personagem.isGrounded, dt);

        // A esfera sai do personagem, e não do ponto que a mola atrasa: ao dobrar uma quina, esse ponto entra na parede.
        Vector3 origem = pe + Vector3.up * orbita.altura, ate = orbita.Posicao - origem;
        bool bateu = Physics.SphereCast(origem, braco.raio, ate.normalized, out RaycastHit parede, ate.magnitude, paredes, QueryTriggerInteraction.Ignore);
        transform.SetPositionAndRotation(origem + ate.normalized * braco.Passo(ate.magnitude, bateu ? parede.distance : Mathf.Infinity, dt), orbita.Rotacao);
    }
}
```

- `orbita.distancia` é a opção de zoom. Com a câmera a menos de 0,8 m, esconda a malha do personagem.
- O menu escreve em `opcoes`: sensibilidade e inversão dos dois eixos.
- O mouse precisa estar preso (`Cursor.lockState`): `input-handling` cuida disso ao trocar entre jogo e menu.

2D de lado:

```csharp demo/unity/CameraDeLado.cs#camera-de-lado
using UnityEngine;

// No objeto pai da câmera ortográfica, com o Z negativo (por exemplo, -10). A câmera é filha dele.
[DefaultExecutionOrder(100)]
public sealed class CameraDeLado : MonoBehaviour
{
    [SerializeField] Rigidbody2D personagem; // com Interpolate
    [SerializeField] LayerMask chao = ~0;    // sem a camada do personagem
    [SerializeField] SeguirDeLado seguir = new SeguirDeLado();
    // Até onde vai o centro da tela: a borda da fase menos meia tela (Size na vertical, Size × Aspect na horizontal).
    [SerializeField] Vector2 min = new Vector2(-1000f, -1000f), max = new Vector2(1000f, 1000f);
    ContactFilter2D piso;

    void Awake() { piso.SetLayerMask(chao); piso.SetNormalAngle(50f, 130f); }
    void OnEnable() => seguir.Iniciar(personagem.transform.position);

    void LateUpdate()
    {
        seguir.Passo(personagem.transform.position, personagem.linearVelocityX, personagem.IsTouching(piso), Time.deltaTime);
        Vector2 onde = seguir.Posicao;
        transform.position = new Vector3(Mathf.Clamp(onde.x, min.x, max.x), Mathf.Clamp(onde.y, min.y, max.y), transform.position.z);
    }
}
```

Preencha `seguir.tela` com a largura que a câmera mostra, `2 × Size × Aspect`: 17,8 unidades com *Size* 5 em 16:9. E `velocidadeMaxima` com a do personagem. A antecipação, a zona morta e o corte saem daí, em fração da tela. `vertical.folga` está em unidades: um pouco mais que a altura do pulo.

## Com Cinemachine 3

A Cinemachine separa em peças: a `CinemachineCamera` guarda os números, o `CinemachineBrain` fica na `Camera` e escolhe qual manda, e cada peça de posição, mira e parede é um componente ao lado da `CinemachineCamera`. Este arquivo monta as três câmeras da skill, com os números já convertidos:

```csharp demo/unity/CamerasCinemachine.cs#cinemachine
using Unity.Cinemachine;
using Unity.Cinemachine.TargetTracking;
using UnityEngine;
using UnityEngine.InputSystem;

/// Monta as três câmeras da skill com a Cinemachine 3. Chame uma vez de um script de editor e salve a cena, ou no Start.
/// A cena precisa de uma Camera com a tag MainCamera.
public static class CamerasCinemachine
{
    /// A mola desta skill em Damping. A Cinemachine conta o tempo até sobrar 1% do caminho: ln(100) vezes o tempo da mola.
    public static float Damping(float tempoDaMola) => tempoDaMola * 4.605f;

    public static CinemachineCamera Perseguicao(Rigidbody veiculo, LayerMask paredes)
    {
        CinemachineCamera cam = Nova("Câmera de perseguição", veiculo.transform);
        var seguir = cam.gameObject.AddComponent<CinemachineFollow>();
        seguir.FollowOffset = new Vector3(0f, 2.2f, -6f);
        seguir.TrackerSettings = new TrackerSettings
        {
            BindingMode = BindingMode.LockToTargetWithWorldUp, // atrás do veículo, sem inclinar com ele
            PositionDamping = Vector3.zero,                    // o padrão, 1, deixa a câmera 13 m para trás a 64 m/s
            RotationDamping = new Vector3(0f, Damping(0.25f), 0f),
        };
        var mirar = cam.gameObject.AddComponent<CinemachineRotationComposer>();
        mirar.Damping = Vector2.zero;
        mirar.Lookahead = new LookaheadSettings { Enabled = true, Time = 0.4f, Smoothing = 1f, IgnoreY = true };
        Desviar(cam, paredes, 1f);
        cam.gameObject.AddComponent<CameraPelaVelocidade>().veiculo = veiculo;
        return cam;
    }

    public static CinemachineCamera TerceiraPessoa(Transform personagem, InputActionReference olhar, LayerMask paredes)
    {
        CinemachineCamera cam = Nova("Câmera de terceira pessoa", personagem);
        var orbita = cam.gameObject.AddComponent<CinemachineOrbitalFollow>();
        orbita.Radius = 4f;
        orbita.TargetOffset = new Vector3(0f, 1.5f, 0f); // m acima do pé
        orbita.VerticalAxis.Range = new Vector2(-30f, 70f);
        orbita.HorizontalAxis.Value = orbita.HorizontalAxis.ClampValue(personagem.eulerAngles.y); // começa atrás do personagem
        orbita.TrackerSettings = new TrackerSettings { BindingMode = BindingMode.WorldSpace, PositionDamping = Vector3.one * Damping(0.15f) };
        var mirar = cam.gameObject.AddComponent<CinemachineRotationComposer>();
        mirar.TargetOffset = orbita.TargetOffset;
        mirar.Damping = Vector2.zero;
        Desviar(cam, paredes, 1.5f);
        cam.gameObject.AddComponent<OlharNaCinemachine>().olhar = olhar;
        return cam;
    }

    /// Segundos de Lookahead para a tela mostrar `fracao` dela a mais à frente, com o personagem na velocidade máxima.
    /// O amortecimento come `amortecer` segundos, e a zona morta, metade dela.
    public static float OlharAFrente(float fracao, float tela, float zonaMorta, float velocidade, float amortecer)
        => amortecer + (fracao + zonaMorta / 2f) * tela / velocidade;

    /// fase: um Collider2D com o contorno da fase. A tela não passa dele. velocidade: a máxima do personagem, em unidades por segundo.
    public static CinemachineCamera DeLado(Transform personagem, Collider2D fase, float velocidade = 6f)
    {
        CinemachineCamera cam = Nova("Câmera de lado", personagem);
        cam.Lens.OrthographicSize = 5f;
        var enquadrar = cam.gameObject.AddComponent<CinemachinePositionComposer>();
        enquadrar.CameraDistance = 10f;
        enquadrar.Damping = new Vector3(Damping(0.2f), Damping(0.4f), 0f);
        // Em fração da tela: 1,6 de 17,8 unidades de largura, e 4,5 de 10 de altura, para o pulo não mexer a câmera.
        enquadrar.Composition.DeadZone = new ScreenComposerSettings.DeadZoneSettings { Enabled = true, Size = new Vector2(0.09f, 0.45f) };
        float aFrente = OlharAFrente(0.13f, 17.8f, 0.09f, velocidade, 0.2f); // 0,72 s a 6 unidades/s; o campo vai até 1
        enquadrar.Lookahead = new LookaheadSettings { Enabled = true, Time = Mathf.Min(1f, aFrente), Smoothing = 5f, IgnoreY = true };
        cam.gameObject.AddComponent<CinemachineConfiner2D>().BoundingShape2D = fase;
        return cam;
    }

    static CinemachineCamera Nova(string nome, Transform alvo)
    {
        Camera tela = Camera.main;
        if (!tela.TryGetComponent(out CinemachineBrain cerebro)) cerebro = tela.gameObject.AddComponent<CinemachineBrain>();
        cerebro.DefaultBlend = new CinemachineBlendDefinition(CinemachineBlendDefinition.Styles.EaseInOut, 0.6f); // o padrão são 2 s
        var cam = new GameObject(nome).AddComponent<CinemachineCamera>();
        cam.Follow = alvo; // sem LookAt, ela mira o mesmo alvo
        cam.Lens.FieldOfView = 60f; // o padrão dela é 40
        cam.Priority = 10;
        return cam;
    }

    static void Desviar(CinemachineCamera cam, LayerMask paredes, float alturaDoCentro)
    {
        var desviar = cam.gameObject.AddComponent<CinemachineDeoccluder>();
        desviar.CollideAgainst = paredes; // sem a camada do alvo
        desviar.AvoidObstacles = new CinemachineDeoccluder.ObstacleAvoidance // por código, em jogo, os campos nascem zerados: preencha todos
        {
            Enabled = true, CameraRadius = 0.25f, MaximumEffort = 4,
            Strategy = CinemachineDeoccluder.ObstacleAvoidance.ResolutionStrategy.PullCameraForward,
            DampingWhenOccluded = 0f, Damping = Damping(0.4f), // chega na hora, volta devagar
            // Sem isto, com Lookahead, ele procura parede a partir do ponto à frente do alvo, e não do alvo.
            UseFollowTarget = new CinemachineDeoccluder.ObstacleAvoidance.FollowTargetSettings { Enabled = true, YOffset = alturaDoCentro },
        };
    }
}
```

```csharp demo/unity/CameraPelaVelocidade.cs#pela-velocidade
using Unity.Cinemachine;
using UnityEngine;

// Na CinemachineCamera de perseguição: recua e abre o campo de visão com a velocidade.
[RequireComponent(typeof(CinemachineFollow))]
public sealed class CameraPelaVelocidade : MonoBehaviour
{
    public Rigidbody veiculo;
    [SerializeField] Perseguicao numeros = new Perseguicao(); // daqui saem só a altura, o recuo e o campo de visão
    CinemachineCamera cam;
    CinemachineFollow seguir;

    void Awake()
    {
        cam = GetComponent<CinemachineCamera>();
        seguir = GetComponent<CinemachineFollow>();
        numeros.Iniciar(0f);
    }

    void LateUpdate() // o CinemachineBrain roda depois, na ordem 100 do mesmo LateUpdate
    {
        numeros.Passo(Vector3.zero, 0f, veiculo.linearVelocity, Time.deltaTime);
        seguir.FollowOffset = new Vector3(0f, numeros.altura, -numeros.Recuo);
        cam.Lens.FieldOfView = numeros.Fov;
    }
}
```

```csharp demo/unity/OlharNaCinemachine.cs#olhar-na-cinemachine
using Unity.Cinemachine;
using UnityEngine;
using UnityEngine.InputSystem;

// Na CinemachineCamera com Orbital Follow, no lugar do Cinemachine Input Axis Controller:
// ele tem um ganho só para a ação inteira, e mouse e analógico pedem contas diferentes.
[RequireComponent(typeof(CinemachineOrbitalFollow))]
public sealed class OlharNaCinemachine : MonoBehaviour
{
    public InputActionReference olhar;
    [SerializeField] Olhar opcoes = new Olhar();
    CinemachineOrbitalFollow orbita;

    void Awake() => orbita = GetComponent<CinemachineOrbitalFollow>();
    void Start() => olhar.action.Enable();

    void Update()
    {
        if (Time.deltaTime == 0f) return; // com o jogo pausado, o mouse não pode girar a câmera
        bool mouse = olhar.action.activeControl?.device is Pointer;
        Vector2 graus = opcoes.Graus(olhar.action.ReadValue<Vector2>(), mouse, Time.deltaTime);
        orbita.HorizontalAxis.Value = orbita.HorizontalAxis.ClampValue(orbita.HorizontalAxis.Value + graus.x);
        orbita.VerticalAxis.Value = orbita.VerticalAxis.ClampValue(orbita.VerticalAxis.Value + graus.y);
    }
}
```

- **De lado, o *Lookahead* perde para o amortecimento e a zona morta.** Com os 0,4 s de antes, 0,2 s de amortecimento e 1,6 unidade de zona morta, sobrava 2% da tela à frente. `OlharAFrente` faz a conta ao contrário e devolve 0,72 s a 6 unidades/s, para 13%. O campo vai até 1: em personagem lento, diminua a zona morta. O *Smoothing* atrasa um pouco mais, e só o editor mostra quanto.
- **Damping não é o tempo da mola.** A Cinemachine conta o tempo até sobrar 1% do caminho, então 0,25 s da mola são 1,15 lá. Com essa conversão, o teste chega aos mesmos 11° de abertura na curva de 0,8 rad/s.
- **O padrão deixa o veículo fugir.** *Position Damping* vem em 1 e *Binding Mode* em *World Space*: a 64 m/s, a câmera fica uns 13 m além do que você pediu.
- **Deoccluder com Lookahead:** ele procura parede entre a câmera e o ponto de mira. Com a mira 25 m à frente do carro, um muro depois do carro já puxa a câmera para a frente dele. *Use Follow Target* resolve.
- **Por código, em jogo, os campos do Deoccluder nascem zerados,** inclusive *Avoid Obstacles* desligado. No editor, `Reset` os preenche.
- **Teleporte:** `CinemachineCore.OnTargetObjectWarped(alvo, deslocamento)` leva todas as câmeras junto, sem deslizar. Para cortar de vez, `cam.PreviousStateIsValid = false`.
- **Tremor:** Impulse, que está em `game-feel`.

Prioridade e mistura: manda a câmera ligada de maior *Priority*; no empate, a que foi ligada por último. Quem muda a prioridade nunca move a câmera, só escolhe:

```csharp demo/unity/ZonaDeCamera.cs#zona
using Unity.Cinemachine;
using UnityEngine;

// Em um colisor com Is Trigger: enquanto o jogador estiver dentro, esta câmera manda, e a troca é misturada pelo CinemachineBrain.
public sealed class ZonaDeCamera : MonoBehaviour
{
    [SerializeField] CinemachineCamera cam;
    [SerializeField] int prioridade = 20; // acima da câmera do jogador, que fica em 10

    void OnTriggerEnter(Collider quem) { if (quem.CompareTag("Player")) cam.Priority = prioridade; }
    void OnTriggerExit(Collider quem) { if (quem.CompareTag("Player")) cam.Priority = 0; }
}
```

O jogador precisa da tag *Player*, no mesmo objeto do colisor. Em jogo 2D, troque os dois métodos por `OnTriggerEnter2D` e `OnTriggerExit2D`, que recebem `Collider2D`.

A mistura sai de *Default Blend*, no `CinemachineBrain`: 0,6 s aqui, contra 2 s do padrão. Para um par específico (entrar na sala do chefe com corte seco), crie um asset em *Custom Blends*. **Tela dividida:** cada `Camera` com o seu `CinemachineBrain` e um *Channel Mask* diferente, e cada `CinemachineCamera` com o *Output Channel* do seu jogador.

Defaults e contas de amortecimento, mira e parede foram lidos no [código do pacote, ramo release/3.1](https://github.com/Unity-Technologies/com.unity.cinemachine/tree/release/3.1/com.unity.cinemachine/Runtime), aberto em 30/12/2026.

## Conferir no editor

- Mostre `Vector3.Distance` entre a câmera e o veículo na tela e acelere ao máximo em reta: 6,4 m parado e 7,8 m na máxima. São os 6 a 7,5 m do recuo com os 2,2 m de altura.
- Troque `Application.targetFrameRate` entre 30 e 144, com *VSync Count* em *Don't Sync*: a distância e o tempo de volta não mudam.
- Parado, `transform.position` da câmera não muda nem na quinta casa.
- Desligue *Interpolate* no alvo por um minuto: o tremor que aparece é o que você teria sem ele.
- Encoste as costas do personagem em uma parede e gire a câmera uma volta: nenhum quadro mostra o lado de dentro.

## Só na Unity

- **`SphereCast` ignora o colisor que já toca a esfera na partida** ([documentação](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/physics/spherecast), aberta em 30/12/2026). Por isso ela sai de dentro do personagem, com raio menor que o da cápsula. Saindo de um ponto atrasado pela mola, começaria dentro da parede e a atravessaria.
- **Teleporte com *Interpolate* ligado:** mude a posição, chame `Physics.SyncTransforms()` e só então `Cortar()`. Sem ela, a Unity ignora a mudança ([documentação](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rigidbody/interpolation), aberta em 30/12/2026).
- **Arma, hitbox ou roda na camada de `paredes`** cola a câmera na nuca do alvo: o `SphereCast` só ignora o colisor de onde ele sai.
- **Mouse multiplicado por `Time.deltaTime`:** o mouse já vem com o quanto andou no quadro. Multiplicado, o mesmo movimento da mão gira quase cinco vezes mais a 30 quadros do que a 144. O analógico é o contrário: sem `dt`, gira mais em máquina rápida.
- **`Mathf.SmoothDamp` com a velocidade em variável local** recomeça do zero a cada quadro e se arrasta. Guarde em um campo, um por eixo.
- **`Mathf.Lerp(posicao, alvo, 0.1f)`** é a linha do começo desta skill: em 0,3 s ela anda 61% do caminho a 30 quadros e 99,9% a 240.
- **`Smart Update`, no `CinemachineBrain`,** segue o ritmo do alvo: sem *Interpolate*, a câmera passa a andar no `FixedUpdate`, e o cenário inteiro treme. Ligue *Interpolate* e deixe em *Smart Update*.
