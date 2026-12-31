# Object pooling na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) até a 6.7 LTS (6000.7), sem pacote extra.

A Unity já traz a piscina: `UnityEngine.Pool.ObjectPool<T>`. Ela guarda e devolve objetos, e só. O que decide se o jogo fica certo está em volta dela:

| `ObjectPool<T>` | O que parece | O que é |
|---|---|---|
| `defaultCapacity: 360` | cria 360 objetos | só reserva a lista. A piscina nasce vazia, e os primeiros 360 tiros instanciam |
| `maxSize: 360` | no máximo 360 em jogo | no máximo 360 **guardados**. `Get` nunca recusa, e o que volta acima disso é destruído |
| `collectionCheck: true` | barra a devolução dupla | barra só no editor. Na build, o mesmo objeto é guardado duas vezes e sai para dois donos |

Por isso são estes arquivos. `Emprestimos.cs` tem as regras, sem nada da Unity: tamanho, política da falta, quem é o mais antigo, devolução dupla e referência velha. Foi testado a 30, 60 e 120 quadros por segundo, e 10 mil empréstimos seguidos não alocaram um byte no .NET 8: [demo/unity/EmprestimosTestes.cs](../demo/unity/EmprestimosTestes.cs) serve também no Edit Mode do seu projeto. Os outros são componentes finos.

## Emprestimos.cs, as regras

```csharp demo/unity/Emprestimos.cs#emprestimos
using System;
using System.Collections.Generic;

public enum Falta { Crescer, Recusar, ReciclarMaisAntigo }

/// Regras da piscina: quem está em uso e há quanto tempo, o que fazer quando acaba, e quanto foi usado de verdade.
public sealed class Emprestimos<T> where T : class
{
    sealed class Ficha { public LinkedListNode<T> lugar; public int vez; }

    readonly Dictionary<T, Ficha> fichas;                 // uma por objeto, feita no carregamento: emprestar não aloca
    readonly LinkedList<T> emUso = new LinkedList<T>();   // na ordem em que saíram: o primeiro é o mais antigo
    readonly Falta quandoFalta;
    readonly Func<T> tirar;                               // do lugar onde ficam os guardados; cria, se está vazio
    readonly Action<T> guardar;

    public int Tamanho { get; }
    public int EmUso => emUso.Count;
    public int Pico { get; private set; }
    public int Faltas { get; private set; }

    /// Vivos ao mesmo tempo = nascimentos por segundo × vida, mais 20% de folga.
    public static int TamanhoPara(float nascemPorSegundo, float vidaEmSegundos) => ComFolga((int)Math.Ceiling(nascemPorSegundo * vidaEmSegundos));
    /// Para acertar o campo depois de jogar com Falta.Crescer. Nas outras duas políticas o pico não passa do tamanho: olhe as faltas.
    public int TamanhoSugerido => ComFolga(Pico);
    static int ComFolga(int vivos) => vivos + (vivos + 4) / 5;

    public Emprestimos(int tamanho, Falta quandoFalta, Func<T> tirar, Action<T> guardar)
    {
        Tamanho = tamanho;
        this.quandoFalta = quandoFalta;
        this.tirar = tirar;
        this.guardar = guardar;
        fichas = new Dictionary<T, Ficha>(tamanho);
    }

    /// Ao criar o objeto.
    public void Registrar(T objeto) => fichas.Add(objeto, new Ficha { lugar = new LinkedListNode<T>(objeto) });

    /// Nulo quando a política é Recusar e acabou.
    public T Pegar()
    {
        if (!Pode(out T antigo)) return null;
        if (antigo != null) Devolver(antigo);
        T objeto;
        do objeto = tirar(); while (!fichas.ContainsKey(objeto)); // destruído enquanto estava guardado: tira outro
        Saiu(objeto);
        return objeto;
    }

    /// Só guarda se estava em uso: a bala que toca dois alvos no mesmo passo de física devolve duas vezes.
    public bool Devolver(T objeto)
    {
        if (!Voltou(objeto)) return false;
        guardar(objeto);
        return true;
    }

    bool Pode(out T devolverAntes)
    {
        devolverAntes = null;
        if (emUso.Count < Tamanho) return true;
        Faltas++;
        if (quandoFalta == Falta.ReciclarMaisAntigo) devolverAntes = emUso.First.Value;
        return quandoFalta != Falta.Recusar;
    }

    void Saiu(T objeto)
    {
        Ficha ficha = fichas[objeto];
        ficha.vez++;
        emUso.AddLast(ficha.lugar);
        Pico = Math.Max(Pico, emUso.Count);
    }

    bool Voltou(T objeto)
    {
        Ficha ficha = fichas[objeto];
        if (ficha.lugar.List == null) return false;
        emUso.Remove(ficha.lugar);
        return true;
    }

    /// Alguém destruiu o objeto em vez de devolver: ele deixa a vaga, e não vira o mais antigo para sempre.
    public void Esquecer(T objeto) { Voltou(objeto); fichas.Remove(objeto); }

    /// Número deste empréstimo. Quem guarda referência a um objeto da piscina guarda este número junto.
    public int Vez(T objeto) => fichas[objeto].vez;
    /// Falso se o objeto voltou para a piscina, mesmo que já tenha saído outra vez como outro inimigo.
    public bool Vale(T objeto, int vez) => fichas[objeto] is var f && f.lugar.List != null && f.vez == vez;
}
```

## Piscina.cs, uma por prefab

```csharp demo/unity/Piscina.cs#piscina
using UnityEngine;
using UnityEngine.Pool;

/// Uma por prefab, em um objeto na origem da cena. Chame Pegar no lugar de Instantiate, e item.Devolver() no lugar de Destroy.
public sealed class Piscina : MonoBehaviour
{
    [SerializeField] ItemDePiscina prefab;
    [SerializeField, Min(1)] int tamanho = 360;         // 600 por segundo que vivem 0,5 s, mais 20%
    [SerializeField] Falta quandoFalta = Falta.ReciclarMaisAntigo;

    ObjectPool<ItemDePiscina> guardados;
    public Emprestimos<ItemDePiscina> Uso { get; private set; }

    void Awake()
    {
        // collectionCheck só existe no editor: na build, quem barra a devolução dupla é Emprestimos.
        Uso = new Emprestimos<ItemDePiscina>(tamanho, quandoFalta, () => guardados.Get(), item => guardados.Release(item));
        // maxSize não limita quantos estão em jogo, só quantos ficam guardados: o que volta acima dele é destruído.
        guardados = new ObjectPool<ItemDePiscina>(Criar, null, item => item.Guardar(), item => Destroy(item.gameObject),
            collectionCheck: true, defaultCapacity: tamanho, maxSize: quandoFalta == Falta.Crescer ? 10000 : tamanho);

        var todos = new ItemDePiscina[tamanho];         // defaultCapacity só reserva a lista: quem cria os objetos é este laço
        for (int i = 0; i < tamanho; i++) todos[i] = guardados.Get();
        foreach (var item in todos) guardados.Release(item);
    }

    ItemDePiscina Criar()
    {
        var item = Instantiate(prefab, transform);
        item.Preparar(this);
        Uso.Registrar(item);
        item.Guardar();                                 // o Awake dos scripts já rodou, e o primeiro tiro não paga por ele
        return item;
    }

    /// Nulo quando a política é Recusar e acabou.
    public ItemDePiscina Pegar(Vector3 onde, Quaternion giro)
    {
        var item = Uso.Pegar();
        if (item) item.Acordar(onde, giro);
        return item;
    }

    public void Devolver(ItemDePiscina item) => Uso.Devolver(item);

    void OnDestroy() // ao sair do jogo ou da cena
    {
        string sugestao = quandoFalta == Falta.Crescer ? $"; tamanho sugerido: {Uso.TamanhoSugerido}" : "";
        Debug.Log($"{name}: pico de {Uso.Pico} em {tamanho}, {Uso.Faltas} faltas{sugestao}");
    }
}
```

## ItemDePiscina.cs, na raiz do prefab

```csharp demo/unity/ItemDePiscina.cs#item
using UnityEngine;

/// O script do jogo que guarda estado (vida, alvo, cor, temporizador) implementa isto e zera tudo.
public interface IReinicia { void Reiniciar(); }

/// Vai na raiz do prefab. Zera o que a Unity guarda de uma vida para a outra.
[DisallowMultipleComponent]
public sealed class ItemDePiscina : MonoBehaviour
{
    Piscina dona;
    Vector3 escala;
    Rigidbody corpo;
    Rigidbody2D corpo2D;
    TrailRenderer[] trilhas;
    ParticleSystem[] particulas;
    IReinicia[] estados;

    public void Devolver() { if (dona) dona.Devolver(this); else Destroy(gameObject); } // sem piscina, o prefab ainda serve
    /// Quem guarda referência a este objeto guarda junto a Vez. Quando Vale(vez) dá falso, ele já é outro.
    public int Vez => dona ? dona.Uso.Vez(this) : 0;
    public bool Vale(int vez) => !dona || dona.Uso.Vale(this, vez);

    internal void Preparar(Piscina piscina) // procura os componentes uma vez só, no carregamento
    {
        dona = piscina;
        escala = transform.localScale;
        TryGetComponent(out corpo);
        TryGetComponent(out corpo2D);
        trilhas = GetComponentsInChildren<TrailRenderer>(true);
        particulas = GetComponentsInChildren<ParticleSystem>(true);
        estados = GetComponentsInChildren<IReinicia>(true);
    }

    internal void Acordar(Vector3 onde, Quaternion giro)
    {
        transform.SetPositionAndRotation(onde, giro);    // ainda desligado: a física não vê o salto
        transform.localScale = escala;
        foreach (var e in estados) e.Reiniciar();
        gameObject.SetActive(true);                      // aqui roda o OnEnable: nada abaixo mexe na velocidade que ele deu
        foreach (var t in trilhas) t.Clear();            // depois de mudar de lugar: senão um risco liga a morte ao nascimento
        foreach (var p in particulas) { p.Clear(false); if (p.main.playOnAwake) p.Play(false); }
    }

    internal void Guardar()
    {
        if (corpo && !corpo.isKinematic) corpo.linearVelocity = corpo.angularVelocity = Vector3.zero;
        if (corpo2D) { corpo2D.linearVelocity = Vector2.zero; corpo2D.angularVelocity = 0f; }
        transform.SetParent(dona.transform, false);      // solta a flecha do inimigo em que ela cravou
        gameObject.SetActive(false);                     // para Update, corrotinas, física e desenho
    }

    void OnDestroy() { if (dona) dona.Uso.Esquecer(this); }
}
```

## Bala.cs, um exemplo

```csharp demo/unity/Bala.cs#bala
using UnityEngine;

/// Exemplo de objeto da piscina: persegue um inimigo e volta sozinha quando acerta ou quando o tempo acaba.
[RequireComponent(typeof(ItemDePiscina))]
public sealed class Bala : MonoBehaviour, IReinicia
{
    [SerializeField] float velocidade = 20f, vida = 0.5f; // m/s, s
    [SerializeField] LayerMask alvos;                     // cenário e inimigo; sem a layer das balas e a de quem atira. Vazio, ela atravessa tudo

    ItemDePiscina item, alvo;
    int vezDoAlvo;
    float resta;

    void Awake() => item = GetComponent<ItemDePiscina>();
    public void Reiniciar() { resta = vida; alvo = null; }
    public void Perseguir(ItemDePiscina inimigo) { alvo = inimigo; vezDoAlvo = inimigo.Vez; }

    void Update()
    {
        if (alvo && !alvo.Vale(vezDoAlvo)) alvo = null;   // ele morreu, e o mesmo objeto já pode ser outro inimigo
        if (alvo) transform.LookAt(alvo.transform.position);
        transform.position += transform.forward * (velocidade * Time.deltaTime);
        resta -= Time.deltaTime;                          // e não uma corrotina na arma: ela devolveria a vida seguinte
        if (resta <= 0f) item.Devolver();
    }

    void OnTriggerEnter(Collider outro)
    {
        if ((alvos & (1 << outro.gameObject.layer)) == 0) return;
        item.Devolver();                                  // aplique o dano antes desta linha; dois alvos no mesmo passo chamam duas vezes
    }
}
```

## EfeitoQueVolta.cs, para partículas

```csharp demo/unity/EfeitoQueVolta.cs#efeito
using UnityEngine;

/// Devolve o efeito quando a última partícula morre. Vai no objeto do ParticleSystem principal, junto do ItemDePiscina.
[RequireComponent(typeof(ParticleSystem), typeof(ItemDePiscina))]
public sealed class EfeitoQueVolta : MonoBehaviour
{
    void Awake()
    {
        var principal = GetComponent<ParticleSystem>().main;
        principal.loop = false;                                   // em laço, ele nunca termina e nunca volta
        principal.playOnAwake = true;
        principal.stopAction = ParticleSystemStopAction.Callback; // Destroy tiraria o objeto da piscina; Disable não a avisaria
    }

    void OnParticleSystemStopped() => GetComponent<ItemDePiscina>().Devolver();
}
```

## O que ligar no editor

1. Crie um objeto vazio na origem, com escala 1, e ponha `Piscina`. Ela é a mãe de todos os objetos guardados.
2. Na raiz do prefab, ponha `ItemDePiscina`. Deixe o prefab **ativo**: é no carregamento que o `Awake` de cada script precisa rodar.
3. Para a `Bala`: *Collider* com *Is Trigger* e *Rigidbody* com *Is Kinematic*. Crie a layer `Bala`, ponha nela o prefab e marque em *Alvos* só as layers do cenário e do inimigo: gatilho cinemático também recebe aviso ao tocar outra bala e quem atirou, e sem isso o tiro de espingarda some no cano. Em *Edit → Project Settings → Physics*, na *Layer Collision Matrix*, desmarque `Bala` com `Bala` e `Bala` com a layer de quem atira, para a física nem fazer essa conta. A 20 m/s, ela anda 40 cm entre dois passos de física. Mais rápida que isso, ela pula parede fina: troque o gatilho por um `Physics.SphereCast` do ponto anterior ao atual.
4. Para um efeito: `EfeitoQueVolta` no objeto do *Particle System* principal, que é a raiz do prefab. Os sistemas filhos também precisam de *Looping* desligado.
5. No script da arma, guarde `[SerializeField] Piscina balas` e troque `Instantiate(prefab, p, r)` por `balas.Pegar(p, r)`. Chame a partir do `Start`: no `Awake` a piscina pode ainda não existir.
6. Procure `Destroy(gameObject)` nos scripts do prefab e troque por `Devolver()` do `ItemDePiscina`.

## O tamanho e a falta

| O quê | *Tamanho* | *Quando Falta* |
|---|---|---|
| faísca, cápsula, marca de tiro | nascimentos por segundo × vida, mais 20% | *Reciclar Mais Antigo* |
| bala do jogador, inimigo, item | o mesmo | *Crescer* |
| número de dano, efeito ao longe | quantos cabem na tela | *Recusar*: `Pegar` devolve nulo, então teste |

`Emprestimos<T>.TamanhoPara(600f, 0.5f)` dá 360. Para achar o número jogando, ponha *Crescer*, jogue 5 minutos na parte mais cheia e saia do modo Play: o Console mostra o pico, as faltas e o tamanho sugerido, que é o pico mais 20%.

## O que sobra de uma vida para a outra

| Estado | Quem zera |
|---|---|
| posição, giro, escala, velocidade, trilha, partículas | `ItemDePiscina` |
| vida, alvo, cor, arma, efeito de veneno | o seu script, em `Reiniciar()` |
| corrotina iniciada no próprio objeto | `SetActive(false)` para todas |
| corrotina iniciada em outro objeto, como a arma | ninguém: ela continua e devolve a vida seguinte. Conte o tempo no objeto, como em `Bala` |
| `Invoke` | ninguém: ele dispara com o objeto desligado. Chame `CancelInvoke()` em `Reiniciar()` |
| `async` com `Awaitable` | ninguém: `destroyCancellationToken` só dispara na destruição |
| evento de outro objeto que este assina | assine no `OnEnable` e solte no `OnDisable`. No `Reiniciar()`, o dano dobra a cada reuso |
| evento deste objeto que outros assinam, como `Morreu` | `Morreu = null` em `Reiniciar()`, antes de o dono novo assinar |
| `Animator` | volta sozinho ao estado inicial, a não ser com `keepAnimatorStateOnDisable` |

O `Start` roda uma vez só, no primeiro empréstimo. O que precisa acontecer a cada vida vai em `Reiniciar()`, com o objeto ainda desligado, ou em `OnEnable`. Velocidade e `AddForce` de um `Rigidbody` vão no `OnEnable`, ou em quem chamou `Pegar`: com o objeto desligado, `AddForce` não faz nada.

## Ver a diferença no Profiler

1. Faça uma build com *Development Build* e ligue o Profiler nela (*Window → Analysis → Profiler*). No editor, a conta tem ruído: `GetComponent` aloca lá, e na build não.
2. Atire sem parar e grave 10 segundos, com e sem a piscina.
3. No módulo *CPU Usage*, escolha a vista *Hierarchy* e olhe a coluna *GC Alloc* em um quadro com tiro. Sem piscina, há uma linha `Instantiate` por tiro, com bytes alocados. Com ela, nenhuma linha `Instantiate`, e a `Piscina` aloca 0 B.
4. Procure `GC.Collect` nos quadros que engasgam. Com o coletor incremental, que é o padrão, o trabalho se espalha por vários quadros. Na web ele não existe: a coleta para o jogo inteiro de uma vez.

Se `Instantiate` já custava menos de 0,2 ms no pior quadro, a piscina não vai mudar nada que se veja (ponto de partida: pouco mais de 1% do quadro a 60 FPS).

## Engasga só no primeiro tiro

É o shader. A Unity só o entrega à placa na primeira vez em que algo é desenhado com ele, e a piscina cria tudo desligado: o custo continua no primeiro tiro.

- **Confirme:** no quadro do engasgo, o Profiler da build mostra `Shader.CreateGPUProgram` ou `CreateGraphicsGraphicsPipelineImpl`.
- **Aqueça:** atrás da tela de carregamento, com a câmera e as luzes da fase, chame `Pegar` uma vez em cada piscina, com o objeto diante da câmera, espere um quadro e chame `Devolver`.
- **Muitos efeitos:** grave uma `GraphicsStateCollection` jogando e chame `WarmUp()` no carregamento. A API ainda é experimental.

## Conferir no editor

- Com o jogo rodando, a `Piscina` tem 360 filhos na *Hierarchy* antes do primeiro tiro, e continua com 360 depois de um minuto atirando.
- Atire em dois inimigos encostados, para a bala tocar os dois no mesmo passo. Nenhum erro no Console, e nenhuma bala some da conta depois.
- Olhe a trilha do segundo tiro em diante: ela começa no cano, sem um risco vindo de onde a bala morreu.
- Atire três balas do mesmo ponto, com o cano dentro do collider do jogador: as três chegam à parede.
- Mate um inimigo com um míssil teleguiado a caminho. O míssil segue reto, e não vira para o inimigo que renasceu do outro lado do mapa.

## Só na Unity

- **Objeto destruído dentro da piscina:** `Destroy` esquecido, *Stop Action* em *Destroy*, *Autodestruct* da trilha, ou o pai que morreu com a flecha dentro. `ItemDePiscina` libera a vaga, e a piscina cria outro em jogo. Se o número de filhos da `Piscina` muda enquanto você joga sem faltas, é isto.
- **A trilha e a fumaça somem no instante em que a bala volta.** Se precisa que terminem, faça delas um efeito à parte, com a própria piscina.
- **`NavMeshAgent` reaproveitado** volta com o custo de área padrão e sem caminho: refaça os dois no `OnEnable` (veja `recast-navigation`).
- **Lista temporária também é lixo.** Para uma busca que enche uma lista por quadro, use `using (ListPool<Collider>.Get(out var lista))`, do mesmo espaço de nomes.
- **Fora da thread principal não funciona:** nem `ObjectPool<T>` nem `Instantiate` podem ser chamados de um job.

Fontes, abertas em 30/12/2026: [ObjectPool](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/pool/objectpool1), [Release e a checagem só no editor](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/pool/objectpool1/release), [reaproveitar objetos](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/performance-memory/managed-memory/optimizing-code-managed-memory/reusable-code), [SetActive e corrotinas](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/gameobject/setactive), [AddForce em objeto desligado](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rigidbody/addforce), [gatilho cinemático](https://docs.unity.com/en-us/engine/6000.3/manual/physics-section/physics-overview/collision-section/collider-interactions/collider-types-interaction), [aquecer shaders](https://docs.unity.com/en-us/engine/6000.3/manual/materials-and-shaders/shaders/shader-troubleshooting/shader-reduce-stalling/shader-prevent-stutter/shader-pso-trace-warming/shader-prewarm), [Stop Action](https://docs.unity.com/en-us/engine/6000.3/manual/visual-effects/particle-systems/particle-system-modules/part-sys-main-module), [ver alocação no Profiler](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/performance-memory/managed-memory/track-garbage-collection), [coleta incremental](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/performance-memory/managed-memory/incremental-garbage-collection) e [Animator](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/animator/keepanimatorstateondisable). A lista do que sobra em `Invoke`, `async` e eventos é prática da área.
