# Sprite animation 2D na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova), sem pacote extra.

## Primeiro, escolha o caminho

| Situação | Caminho |
|---|---|
| Arte no Aseprite, personagem comum | pacote *2D Aseprite Importer* (`com.unity.2d.aseprite`): lê o `.aseprite` direto e cria os clipes |
| Folha PNG comprada, muitos inimigos simples, ou golpe que decide partida | o código abaixo, sem Animator |

O importador, conforme a documentação do pacote 3.0 ([recursos](https://docs.unity3d.com/Packages/com.unity.2d.aseprite@3.0/manual/ImporterFeatures.html), [Aseprite](https://docs.unity3d.com/Packages/com.unity.2d.aseprite@3.0/manual/AsepriteFeatures.html) e [perguntas](https://docs.unity3d.com/Packages/com.unity.2d.aseprite@3.0/manual/ImporterFAQ.html), abertas em 30/12/2026):

- *Pivot Space* em **Canvas**, que é o padrão, dá o mesmo pivô a todos os quadros. Em *Local*, o corpo treme.
- Só lê tag com direção *Forward*. Vaivém e ao contrário precisam ser desenhados na ordem. Slices não são lidas: o pivô se escolhe no Inspector.
- *Repeat* 1 na tag desliga o laço do clipe.
- O evento vai no *User Data* do cel, no formato `event:Golpe`, e chama o método `Golpe()` no objeto do Animator.
- O Animator Controller gerado é só de leitura. Para editar, *Export Animation Assets*.

## Relógio e estados

Classe comum, sem nada da Unity. Os testes estão em [demo/unity/AnimadorDeQuadrosTestes.cs](../demo/unity/AnimadorDeQuadrosTestes.cs) e servem no Edit Mode do seu projeto.

```csharp demo/unity/AnimadorDeQuadros.cs#animador
using System;
using System.Collections.Generic;

/// Uma animação: a duração de cada quadro e o que acontece ao entrar nele.
[Serializable]
public class Clipe
{
    public string nome = "parado";
    public int[] ms = { 200, 200 };   // duração de cada quadro
    public bool repete = true;        // vale para a base; ação sempre toca uma vez
    public int prioridade;            // golpe 1, dano 2, morte 3
    public bool fica;                 // morte: segura o último quadro
    public string[] eventos = { };    // um por quadro, ou vazio

    public string EventoDe(int i) => i < eventos.Length ? eventos[i] : null;
}

/// Relógio e estados da animação quadro a quadro. Não usa nada da Unity.
public sealed class AnimadorDeQuadros
{
    readonly Dictionary<string, Clipe> clipes = new Dictionary<string, Clipe>();
    readonly List<string> avisos = new List<string>();
    string fundo;
    float ritmo = 1f, tempo;
    bool emAcao, semAviso;

    public Clipe Atual { get; private set; }
    public int Quadro { get; private set; }

    public AnimadorDeQuadros(IEnumerable<Clipe> todos, string inicial)
    {
        foreach (Clipe c in todos)
        {
            // Elemento novo no Inspector pode nascer com 0, e um laço só de zeros congelaria o editor
            if (c.ms.Length == 0 || Array.Exists(c.ms, m => m <= 0)) throw new ArgumentException($"{c.nome}: quadro sem duração");
            clipes.Add(c.nome, c);
        }
        fundo = inicial;
        Tocar(inicial);
    }

    /// O que o corpo está fazendo. Chame todo passo: o mesmo nome não recomeça.
    public void Base(string nome, float novoRitmo = 1f)
    {
        fundo = nome;
        ritmo = novoRitmo;
        if (!emAcao && Atual.nome != nome) Tocar(nome);
    }

    /// Golpe, dano, morte: toca uma vez por cima da base e volta sozinho.
    public bool Agir(string nome)
    {
        if (emAcao && clipes[nome].prioridade <= Atual.prioridade) return false;
        if (emAcao && !semAviso) avisos.Add("fim:" + Atual.nome); // o dano cortou o golpe: é aqui que a hitbox desliga
        emAcao = true;
        Tocar(nome);
        return true;
    }

    /// Avança dt segundos. saida recebe os eventos de TODOS os quadros por que passou, na ordem, e "fim:nome" de cada ação.
    public void Avancar(float dt, List<string> saida)
    {
        tempo += dt * 1000f * (emAcao ? 1f : ritmo);
        SemRajada();
        while (tempo >= Atual.ms[Quadro] - 1e-3f) // a folga absorve o arredondamento de 6 × 1/60 s
        {
            float sobra = tempo - Atual.ms[Quadro];
            if (Quadro < Atual.ms.Length - 1) Quadro++;
            else if (!emAcao && Atual.repete) Quadro = 0;
            else if (emAcao && !Atual.fica)
            {
                emAcao = false;
                avisos.Add("fim:" + Atual.nome);
                Tocar(fundo);
                tempo = sobra;
                SemRajada();
                continue;
            }
            else // pulo, queda e morte seguram o último quadro
            {
                if (emAcao && !semAviso) avisos.Add("fim:" + Atual.nome);
                semAviso = true;
                tempo = 0f;
                break;
            }
            tempo = sobra; // guardar a sobra mantém a velocidade igual em qualquer FPS
            Avisar();
        }
        saida.Clear();
        saida.AddRange(avisos);
        avisos.Clear();
    }

    /// Aplicativo que voltou do fundo: a base dá no máximo uma volta de passos. Vale também para o que sobra de um golpe.
    void SemRajada()
    {
        int volta = 0;
        foreach (int m in Atual.ms) volta += m;
        if (!emAcao && tempo > 2 * volta) tempo = volta + tempo % volta;
    }

    void Tocar(string nome)
    {
        Atual = clipes[nome];
        Quadro = 0;
        tempo = 0f;
        semAviso = false;
        Avisar();
    }

    void Avisar()
    {
        string e = Atual.EventoDe(Quadro);
        if (!string.IsNullOrEmpty(e)) avisos.Add(e);
    }
}
```

## Componente

Vai em um filho do personagem, com o `SpriteRenderer`, na altura do chão. O `Rigidbody2D` e a colisão ficam no pai, que nunca é escalado.

```csharp demo/unity/SpriteAnimado.cs#componente
using System;
using System.Collections.Generic;
using UnityEngine;

/// Vai em um filho do personagem, com o SpriteRenderer. A origem deste filho é o pé.
[RequireComponent(typeof(SpriteRenderer))]
public sealed class SpriteAnimado : MonoBehaviour
{
    [Serializable] public sealed class ClipeComSprites : Clipe { public Sprite[] quadros; }

    [SerializeField] ClipeComSprites[] clipes;
    [SerializeField] string inicial = "parado";

    public event Action<string> Evento; // o nome escrito no clipe, ou "fim:golpe" quando a ação acaba ou é cortada

    readonly List<string> avisos = new List<string>();
    AnimadorDeQuadros animador;
    SpriteRenderer desenho;

    void Awake()
    {
        desenho = GetComponent<SpriteRenderer>();
        foreach (ClipeComSprites c in clipes)
            if (c.quadros.Length != c.ms.Length) Debug.LogError($"{c.nome}: {c.quadros.Length} sprites para {c.ms.Length} durações", this);
        animador = new AnimadorDeQuadros(clipes, inicial);
    }

    public void Base(string nome, float ritmo = 1f) => animador.Base(nome, ritmo);
    public bool Agir(string nome) => animador.Agir(nome);

    /// Vira e achata em torno do pé, que é o pivô dos sprites. Colisor filho deste objeto vira junto.
    public void Postura(bool esquerda, float largura = 1f, float altura = 1f) => transform.localScale = new Vector3(esquerda ? -largura : largura, altura, 1f);

    void FixedUpdate() // no passo da física: o golpe acerta no mesmo passo em qualquer máquina
    {
        animador.Avancar(Time.fixedDeltaTime, avisos);
        foreach (string e in avisos) Evento?.Invoke(e);
    }

    void LateUpdate() => desenho.sprite = ((ClipeComSprites)animador.Atual).quadros[animador.Quadro];
}
```

Preencha *Clipes* no Inspector: arraste os sprites já cortados, escreva a duração de cada um e, em *Eventos*, um nome por quadro (vazio onde não há nada). No golpe, `Prioridade` 1; na morte, 3 e *Fica*.

No personagem, a cada `FixedUpdate`: `sprite.Base("correr", Mathf.Abs(vx) / 3f)`, em que 3 m/s é a velocidade em que o pé da sua corrida não desliza.

## Acertar no quadro do golpe

Pergunte na hora, em vez de ligar um colisor. Use a versão que preenche uma lista: a que devolve um `Collider2D` só entrega o de menor Z ([documentação](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/physics2d/overlapcircle), aberta em 30/12/2026), e com dois inimigos no alcance um deles não apanha.

```csharp demo/unity/GolpeDoSprite.cs#golpe
using System.Collections.Generic;
using UnityEngine;

public interface IApanha { void Apanhar(int dano); }

/// Vai no personagem, com o Rigidbody2D. Acerta quem está no alcance no instante em que a animação avisa.
[RequireComponent(typeof(Rigidbody2D))]
public sealed class GolpeDoSprite : MonoBehaviour
{
    [SerializeField] SpriteAnimado sprite;                    // o filho que anima e vira
    [SerializeField] Vector2 centro = new Vector2(1f, 0.6f);  // em metros a partir do pé, com o personagem virado para a direita
    [SerializeField] float raio = 0.6f;
    [SerializeField] LayerMask inimigos;                      // só a camada deles: começa vazia, e vazia não acerta ninguém
    [SerializeField] int dano = 1;

    readonly List<Collider2D> achados = new List<Collider2D>();
    readonly HashSet<IApanha> feridos = new HashSet<IApanha>();
    Rigidbody2D corpo;

    void Awake() => corpo = GetComponent<Rigidbody2D>();
    void OnEnable() => sprite.Evento += AoEvento;
    void OnDisable() => sprite.Evento -= AoEvento; // sem isto, o personagem que voltou do pool bate duas vezes

    void AoEvento(string nome)
    {
        if (nome != "golpe") return;
        var filtro = new ContactFilter2D { useTriggers = true }; // o corpo que apanha pode ser um trigger
        filtro.SetLayerMask(inimigos);
        Vector2 ponto = sprite.transform.TransformPoint(centro); // segue a escala -1 do filho: o alcance vira junto
        Physics2D.OverlapCircle(ponto, raio, filtro, achados);
        feridos.Clear();
        foreach (Collider2D c in achados)
        {
            if (c.attachedRigidbody == corpo) continue;
            var alvo = c.GetComponentInParent<IApanha>();
            if (alvo != null && feridos.Add(alvo)) alvo.Apanhar(dano); // inimigo com dois colisores apanha uma vez
        }
    }
}
```

Ponha os inimigos em uma camada própria e marque só ela em *Inimigos*. O inimigo implementa `IApanha`.

## Cortar a folha por código

No editor, *Sprite Mode: Multiple* e *Sprite Editor → Slice → Grid By Cell Size* fazem o mesmo, com *Offset*, *Padding* e *Pivot: Custom*. Por código, para folha baixada em tempo de execução ou criada pelo jogo:

```csharp demo/unity/CorteDeFolha.cs#corte
using System;
using UnityEngine;

public static class CorteDeFolha
{
    /// Retângulos da grade, na ordem de leitura. Na textura da Unity, y conta de baixo para cima: a primeira linha é a mais alta.
    public static Rect[] Grade(int largura, int altura, Vector2Int quadro, int margem = 0, int espaco = 0)
    {
        int colunas = Quantos(largura, quadro.x, margem, espaco), linhas = Quantos(altura, quadro.y, margem, espaco);
        var r = new Rect[colunas * linhas];
        for (int i = 0; i < r.Length; i++)
            r[i] = new Rect(margem + i % colunas * (quadro.x + espaco), altura - margem - quadro.y - i / colunas * (quadro.y + espaco), quadro.x, quadro.y);
        return r;
    }

    static int Quantos(int total, int lado, int margem, int espaco)
    {
        int util = total - 2 * margem, n = (util + espaco) / (lado + espaco), sobra = util - n * (lado + espaco) + espaco;
        if (n < 1 || (sobra != 0 && sobra != espaco)) throw new ArgumentException($"a grade não fecha: em {total} px cabem {n} quadros de {lado} e sobram {sobra}. Confira tamanho, margem e espaço");
        return n;
    }

    /// O pivô do sprite, de 0 a 1 e com y para cima. ancora é o pé, em pixels, contado do canto de cima à esquerda do quadro.
    public static Vector2 Pivo(Vector2Int quadro, Vector2 ancora) => new Vector2(ancora.x / quadro.x, 1f - ancora.y / quadro.y);

    public static Sprite[] Cortar(Texture2D folha, Vector2Int quadro, Vector2 ancora, float pixelsPorUnidade, int margem = 0, int espaco = 0)
    {
        Rect[] cortes = Grade(folha.width, folha.height, quadro, margem, espaco);
        Vector2 pivo = Pivo(quadro, ancora);
        return Array.ConvertAll(cortes, c => Sprite.Create(folha, c, pivo, pixelsPorUnidade, 0, SpriteMeshType.FullRect));
    }
}
```

## Conferir no editor

- Ponha um objeto fino na posição do filho com o sprite. Ao virar, golpear e achatar, o pé fica em cima dele.
- *Edit → Project Settings → Time → Fixed Timestep* em 1/30 e em 1/120: a corrida dá o mesmo número de passos em 10 s.
- Ponha dois inimigos no alcance, um deles com dois colisores, e golpeie: cada um perde vida uma vez, e o herói, nenhuma.
- Leve dano no meio do golpe: o Console mostra `fim:golpe`, se você ligar `Evento` a um `Debug.Log`.

## Só na Unity

- **O `y` da textura conta de baixo para cima.** Quem copia a grade de outra engine recebe as linhas trocadas: a corrida toca a morte.
- **`flipX` vira só o desenho** ([documentação](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/spriterenderer/flipx), aberta em 30/12/2026). O alcance filho continua do outro lado. Escalar o filho vira os dois.
- **Pivô no centro** é o padrão de quem corta à mão. Mude para *Bottom* ou *Custom* antes de criar clipes: mudar depois desloca tudo.
- **Dois donos.** Um Animator que também anima `sprite` no mesmo objeto toca os próprios eventos, em outro relógio. Escolha um dos caminhos por personagem.
