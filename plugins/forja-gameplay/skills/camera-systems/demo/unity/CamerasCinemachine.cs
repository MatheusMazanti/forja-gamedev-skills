// trecho: cinemachine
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
// fim: cinemachine
