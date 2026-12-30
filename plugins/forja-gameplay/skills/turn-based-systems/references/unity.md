# Turn-based systems na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS ou mais nova. Não precisa de pacote.

Copie de `demo/unity/`, menos o arquivo de testes, que serve no Edit Mode do seu projeto ([MesaTestes.cs](../demo/unity/MesaTestes.cs)). Os testes jogam 300 comandos sorteados em três jogos e chegam ao mesmo estado das versões web e Godot.

| Arquivo | O que tem |
|---|---|
| [DadosDeTurnos.cs](../demo/unity/DadosDeTurnos.cs), [JogoDeTurnos.cs](../demo/unity/JogoDeTurnos.cs) | o que o jogo tem, editado no Inspector |
| [EstadoDaMesa.cs](../demo/unity/EstadoDaMesa.cs) | o que muda na partida, comandos e fatos, tudo gravável com `JsonUtility` |
| [Mesa.cs](../demo/unity/Mesa.cs), [MesaEfeitos.cs](../demo/unity/MesaEfeitos.cs) | as regras |
| [Grade.cs](../demo/unity/Grade.cs) | distância, alcance, caminho e visão em quadrados e hexágonos |
| [Adversario.cs](../demo/unity/Adversario.cs) | a máquina |
| [GravacaoDeTurnos.cs](../demo/unity/GravacaoDeTurnos.cs), [FilaDaTela.cs](../demo/unity/FilaDaTela.cs) | save com replay, e a fila de animação |
| [MesaNaCena.cs](../demo/unity/MesaNaCena.cs) | o único `MonoBehaviour` |

Só `JogoDeTurnos` e `MesaNaCena` usam `UnityEngine`. Ponha o resto em uma pasta com `.asmdef` próprio e *No Engine References* marcado, e o compilador impede a regra de tocar na cena.

## Dados

```csharp demo/unity/DadosDeTurnos.cs#dados
using System;
using System.Collections.Generic;
using System.Linq;

public enum Iniciativa { Lados, Velocidade, Linha }
public enum Campo { Em, Vida, Bloqueio, Energia, Passos, Reacao, Agiu, Demora, Quando, Veneno, Fraco } // estado novo entra no fim: o número vai para o save
public enum Zona { Compra, Mao, Descarte, Exilio }
public enum Alvo { Inimigo, Aliado, Eu, Todos }
public enum Momento { Antes, Depois, Passo }
public enum TipoDeEfeito { Passo, Janela, Reagir, ProximaVez, ComecoDaVez, FimDaVez, Golpe, Dano, Cura, Soma, Comprar, Anular, Empurrar } // os seis primeiros são do motor. Efeito novo entra no fim: o Inspector grava o número

/// O que o jogo tem, igual para todas as partidas. Ponha em um ScriptableObject e edite no Inspector. Um id não pode se repetir na lista dele.
[Serializable] public sealed class DadosDeTurnos
{
    public int versao = 1;
    public Iniciativa iniciativa;
    public string[] lados;
    public bool temMapa;
    public MapaDaGrade mapa;
    public EstadoDeBoneco[] estados;
    public TipoDeBoneco[] tipos;
    public AcaoDeTurno[] acoes;     // golpe, magia e carta são a mesma coisa
    public LugarInicial[] unidades;

    /// Erros de preenchimento, para mostrar ao começar. Item novo em lista do Inspector pode nascer zerado, sem os padrões daqui.
    public List<string> Erros()
    {
        var erros = new List<string>();
        void Se(bool ruim, string texto) { if (ruim) erros.Add(texto); }
        void Acao(AcaoDeTurno a, string onde)
        {
            Se(a.faz == null || a.faz.Length == 0, $"{onde}: sem efeitos");
            Se(temMapa && a.alcance < 1 && (a.alvo == Alvo.Inimigo || a.alvo == Alvo.Aliado), $"{onde}: alcance 0 não acerta ninguém");
            foreach (EfeitoDeTurno x in a.faz ?? new EfeitoDeTurno[0])
            {
                Se(x.tipo == TipoDeEfeito.Golpe ? x.chance < 1 || x.chance > 100 || x.max < x.min : x.tipo <= TipoDeEfeito.FimDaVez, $"{onde}: efeito {x.tipo} com chance {x.chance} e dano de {x.min} a {x.max}");
                Se(x.mais.Any(y => y.tipo <= TipoDeEfeito.Golpe), $"{onde}: 'mais' só aceita efeito simples");
            }
        }
        foreach (AcaoDeTurno a in acoes) Acao(a, $"ação {a.id}");
        foreach (EstadoDeBoneco s in estados) Se(s.dano == 0 && s.forca == 0, $"estado {s.campo}: força 0 zera o dano de quem o carrega");
        foreach (TipoDeBoneco t in tipos)
        {
            Se(t.vida < 1 || t.vel < 1, $"tipo {t.id}: vida e vel começam em 1");
            foreach (string nome in t.acoes.Concat(t.baralho)) Se(acoes.All(a => a.id != nome), $"tipo {t.id}: a ação '{nome}' não existe");
            foreach (ReacaoDeTurno r in t.reacoes) Acao(r, $"reação {t.id}/{r.id}");
        }
        foreach (LugarInicial u in unidades)
        {
            Se(tipos.All(t => t.id != u.tipo) || !lados.Contains(u.lado), $"boneco {u.id}: tipo '{u.tipo}' ou lado '{u.lado}' não existe");
            Se(unidades.Count(x => x.id == u.id || (temMapa && x.em == u.em)) > 1, $"boneco {u.id}: id repetido, ou dois na mesma casa");
            Se(temMapa && (u.em < 0 || u.em >= mapa.custo.Length || mapa.custo[u.em] < 1), $"boneco {u.id}: a casa {u.em} é parede ou está fora do mapa");
        }
        return erros;
    }
}
[Serializable] public sealed class EstadoDeBoneco { public Campo campo; public int dano; public int forca = 100; } // forca: porcentagem do dano que o portador causa
[Serializable] public sealed class TipoDeBoneco { public string id; public int vida, vel, energia, passos, mao; public string[] acoes = { }, baralho = { }; public ReacaoDeTurno[] reacoes = { }; }
[Serializable] public class AcaoDeTurno { public string id; public Alvo alvo; public int custo, alcance = 99, tempo = 100; public bool visao, exila; public EfeitoDeTurno[] faz; }
[Serializable] public sealed class ReacaoDeTurno : AcaoDeTurno { public Momento quando; public bool pergunta; }
[Serializable] public class EfeitoSimples { public TipoDeEfeito tipo; public int n; public Campo campo; }
[Serializable] public sealed class EfeitoDeTurno : EfeitoSimples { public int chance = 100, min, max; public EfeitoSimples[] mais = { }; } // mais: só quando o golpe acerta
[Serializable] public sealed class LugarInicial { public string id, tipo, lado; public int em = -1; }
```

```csharp demo/unity/JogoDeTurnos.cs#asset
using UnityEngine;

[CreateAssetMenu(menuName = "Jogo/Dados de turnos")]
public sealed class JogoDeTurnos : ScriptableObject { public DadosDeTurnos dados = new DadosDeTurnos(); }
```

Crie um em *Assets → Create → Jogo → Dados de turnos*. Sem mapa, deixe `temMapa` desligado: distância e visão deixam de valer. `Erros()` acusa id que não existe, casa repetida e campo zerado, e o componente a chama ao começar.

## Na cena

Um `Transform` por boneco, com o id no nome do objeto, arrastados para `bonecos`. Chame `Comecar(semente)` no começo da luta.

```csharp demo/unity/MesaNaCena.cs#componente
using System;
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine;

/// Liga as regras à tela. Só este componente chama Fazer(). Cada boneco é um Transform, com o id no nome do objeto.
public sealed class MesaNaCena : MonoBehaviour
{
    [SerializeField] JogoDeTurnos jogo;
    [SerializeField] Transform[] bonecos;
    [SerializeField] string ladoDaMaquina = "rubro";
    [SerializeField] float casa = 1f, tempoPorCasa = 0.12f, tempoDoDano = 0.3f;

    public Mesa Mesa { get; private set; }
    public event Action<string> Recusou, Acabou; // "longe", "energia", "visao"...: a tela explica
    readonly Dictionary<string, Transform> porId = new Dictionary<string, Transform>();
    GravacaoDeTurnos gravacao;
    FilaDaTela fila;
    Task<ComandoDeTurno> pensando;

    void Awake() { foreach (Transform t in bonecos) porId[t.name] = t; }
    public void Comecar(uint semente)
    {
        foreach (string erro in jogo.dados.Erros()) Debug.LogError(erro, jogo);
        (gravacao, Mesa) = GravacaoDeTurnos.Comecar(jogo.dados, semente);
        Ligar();
        fila.Receber(Mesa.Fatos);
    }
    public string ParaJson() => JsonUtility.ToJson(gravacao);
    public void DeJson(string json)
    {
        gravacao = JsonUtility.FromJson<GravacaoDeTurnos>(json);
        Mesa = gravacao.Abrir(jogo.dados);
        Ligar();
    }
    void Ligar() { pensando = null; fila = new FilaDaTela(Mesa.Inicio ?? Mesa.E, Tocar); Arrumar(); }

    void Update()
    {
        if (fila == null) return;
        fila.Quadro(Time.deltaTime);
        if (fila.Ocupada) return; // a próxima jogada só sai depois da animação da anterior
        if (Mesa.E.agora.fim != "") { fila = null; Acabou?.Invoke(Mesa.E.agora.fim); return; }
        if (Mesa.LadoDaVez != ladoDaMaquina) return;
#if UNITY_WEBGL && !UNITY_EDITOR
        Mandar(Adversario.Pensar(Mesa, folego: 1000)); // o build web não tem outra linha de execução
#else
        if (pensando == null) { var copia = new Mesa(Mesa.Dados, Mesa.E.Copia()); pensando = Task.Run(() => Adversario.Pensar(copia)); } // em uma cópia, porque a tela ainda chama Prever()
        else if (pensando.IsCompleted) { ComandoDeTurno c = pensando.Result; pensando = null; Mandar(c); }
#endif
    }

    /// O clique vira comando. Para acender as casas, use Mesa.Destinos; para mostrar o golpe antes, Mesa.Prever.
    public void Pedir(ComandoDeTurno c) { if (fila != null && !fila.Ocupada && Mesa.LadoDaVez != ladoDaMaquina) Mandar(c); }
    void Mandar(ComandoDeTurno c)
    {
        string motivo = gravacao.Fazer(Mesa, c);
        if (motivo == "") fila.Receber(Mesa.Fatos); else Recusou?.Invoke(motivo);
    }
    public void Desfazer()
    {
        if (fila == null || fila.Ocupada || !Mesa.PodeDesfazer) return;
        gravacao.Desfazer(Mesa);
        fila.Igualar(Mesa.E);
        Arrumar();
    }

    Vector3 Lugar(int c) => new Vector3(c % Mesa.Grade.Largura, 0f, -(c / Mesa.Grade.Largura)) * casa;
    void Arrumar() { foreach (Boneco b in fila.Visto.Values) { porId[b.id].position = Lugar(b[Campo.Em]); porId[b.id].gameObject.SetActive(b.Vivo); } }

    float Tocar(FatoDeTurno f)
    {
        if (f.casa >= 0) { StartCoroutine(Andar(porId[f.quem], Lugar(f.casa))); return tempoPorCasa; } // andou, ou foi empurrado
        if (f.tipo == TipoDeFato.Caiu) porId[f.quem].gameObject.SetActive(false);
        return f.tipo == TipoDeFato.Dano ? tempoDoDano : 0f; // número, som e tremor entram aqui, com f.n e f.seguro
    }
    IEnumerator Andar(Transform t, Vector3 ate)
    {
        Vector3 de = t.position;
        for (float p = 0f; p < 1f; p += Time.deltaTime / tempoPorCasa) { t.position = Vector3.Lerp(de, ate, p); yield return null; }
        t.position = ate;
    }
}
```

| Para | Use |
|---|---|
| acender onde dá para andar | `Mesa.Destinos(u, out var alcance)`, e `alcance.Caminho(casa)` para desenhar o caminho |
| área que o inimigo alcança | `Mesa.Ameaca(inimigo)` |
| "70%, 2 a 4, derruba 47%" | `Mesa.Prever(comando)["b1"]`: `chance`, `min`, `max`, `cai` |
| barra de ordem | `Mesa.Ordem(8)` |
| botões da reação | `Mesa.E.agora.espera.opcoes`, e `Pedir(ComandoDeTurno.Responder(quem, opcao))` (`""` recusa) |

## O miolo

Só os três `Mudar()` escrevem no estado. Leia antes de mudar uma regra:

```csharp demo/unity/Mesa.cs#miolo
/// Guardam o valor antigo: desfazer é ler o diário de trás para frente.
void Mudar(Boneco b, Campo c, int valor) { if (b[c] == valor) return; diario.Add(new Anotacao { b = b, qual = (int)c, numero = b[c] }); b.numeros[(int)c] = valor; }
void Mudar(Boneco b, Zona z, int[] cartas) { diario.Add(new Anotacao { b = b, qual = (int)z, cartas = b[z] }); b.montes[(int)z].cartas = cartas; }
void Mudar(Andamento novo) { diario.Add(new Anotacao { agora = E.agora }); E.agora = novo; }
void Voltar(List<Anotacao> um)
{
    for (int i = um.Count - 1; i >= 0; i--)
        if (um[i].b == null) E.agora = um[i].agora;
        else if (um[i].cartas != null) um[i].b.montes[um[i].qual].cartas = um[i].cartas;
        else um[i].b.numeros[um[i].qual] = um[i].numero;
}

FatoDeTurno Fato(TipoDeFato tipo, string quem = "", string alvo = "", string nome = "", int n = 0)
{
    var f = new FatoDeTurno { tipo = tipo, quem = quem, alvo = alvo, nome = nome, n = n };
    if (explorar != null) return f;
    for (; contados < diario.Count; contados++)
    {
        Anotacao x = diario[contados];
        if (x.b == null) continue;
        if (x.cartas != null) f.montes.Add((x.b.id, (Zona)x.qual, x.b.montes[x.qual].cartas));
        else f.numeros.Add((x.b.id, (Campo)x.qual, x.b.numeros[x.qual]));
    }
    Fatos.Add(f);
    return f;
}

/// Confere, aplica e enche Fatos. Devolve "" ou o motivo da recusa. Um erro no meio devolve o estado de antes.
public string Fazer(ComandoDeTurno cmd)
{
    string motivo = Validar(cmd);
    if (motivo != "") { Fatos = new List<FatoDeTurno>(); return motivo; }
    Limpar();
    try { Aplicar(cmd); Resolver(); } catch { Voltar(diario); throw; }
    for (int k = contados; k < diario.Count; k++) if (diario[k].b != null) { Fato(TipoDeFato.Ajuste); break; } // efeito novo que mudou um boneco e esqueceu de avisar
    historico.Push((cmd, diario, revelou));
    return "";
}
public bool Desfazer() { if (historico.Count == 0) return false; Voltar(historico.Pop().diario); return true; }
/// Para o jogador: só volta o que não sorteou, não comprou carta e não passou a vez. Senão, desfazer vira espiar.
public bool PodeDesfazer => historico.Count > 0 && !historico.Peek().revelou;

/// A pilha resolve de cima para baixo, e cada efeito pode pôr outros em cima. Ela mora no estado: dá para salvar no meio de uma pergunta.
void Empilhar(params ItemDaPilha[] itens) // o primeiro da lista fica em cima
{
    Andamento a = E.agora;
    a.pilha = a.pilha.Concat(itens.Reverse()).ToArray();
    Mudar(a);
}
void Resolver()
{
    for (int n = 0; E.agora.fim == "" && !E.agora.espera.Aberta; n++)
    {
        if (E.agora.pilha.Length == 0)
        {
            if (E.agora.vez.Length > 0) return;
            Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.ProximaVez }); // ninguém da vez pode mais agir: passou, ou morreu no contra-ataque
        }
        Andamento a = E.agora; ItemDaPilha x = a.pilha[a.pilha.Length - 1];
        if (n == 500) throw new InvalidOperationException($"laço de efeitos: {x.tipo}");
        a.pilha = a.pilha.Take(a.pilha.Length - 1).ToArray();
        Mudar(a);
        Efeito(x);
    }
}
```

## Um efeito novo

Quase tudo cabe nos dados. Quando não couber: um nome no fim de `TipoDeEfeito`, um `case` em `Efeito()` e um método. A prévia, o desfazer, a máquina e o save já contam com ele:

```csharp demo/unity/MesaEfeitos.cs#empurrar
/// Empurra o alvo n casas para longe de quem bateu de perto. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
void Empurrar(Boneco de, Boneco alvo, int n)
{
    var (q, r) = Grade.Eixo(de[Campo.Em]); var (s, t) = Grade.Eixo(alvo[Campo.Em]);
    for (int i = 1; i <= n; i++)
    {
        int casa = Grade.Casa(s + (s - q) * i, t + (t - r) * i);
        if (casa < 0 || Grade.Custo[casa] == 0 || Vivos.Any(u => u[Campo.Em] == casa))
        {
            Empilhar(new ItemDaPilha { tipo = TipoDeEfeito.Dano, em = alvo.id, n = 2 }); // o dano é outro efeito: a morte, a vez e o fim já estão lá
            return;
        }
        Mudar(alvo, Campo.Em, casa);
        Fato(TipoDeFato.Empurrado, alvo.id).casa = casa;
    }
}
```

Estado novo (gelo, medo) é um nome no fim de `Campo` e uma linha em `estados`. O save antigo abre: `Boneco.Completar()` aumenta o vetor.

## Conferir no editor

- Rode `MesaTestes` em *Window → General → Test Runner → Edit Mode*.
- Mande andar 3 casas: o boneco leva 0,36 s, e `Mesa.E` já mostra o destino no primeiro quadro.
- Com a máquina pensando, o *Profiler* não mostra pico na *Main Thread*.
- Pause no meio de uma pergunta de reação, chame `ParaJson()`, pare o jogo, chame `DeJson()` e responda.

## Só na Unity

- **O build para web não tem outra linha de execução em C#** ([Web technical limitations](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-technical-overview.html), aberta em 30/12/2026). `Task.Run` nunca termina, e a vez da máquina trava. O componente troca por uma chamada direta, com menos fôlego.
- **Enum vai para o asset como número.** Nome novo no meio da lista troca `Cura` por `Soma` em todos os dados já feitos. Sempre no fim.
- **`UnityEngine.Random` tem um estado só para o jogo todo.** Uma partícula muda o baralho. As regras usam `Sortear()`.
- **`List.Sort` não é estável, e `string.Compare` depende do idioma do aparelho.** Os dois mudam a ordem da vez entre dois jogadores. Aqui são `OrderBy` e `StringComparer.Ordinal`.
- **Item novo em lista do Inspector pode nascer zerado,** sem o `chance = 100` e o `forca = 100` do código. O golpe nunca acerta, e nada reclama. É o que `Erros()` procura.
- **`JsonUtility` não grava `null` nem `Dictionary`.** Por isso a pergunta vazia é `quem` em branco, e os bonecos são um vetor.
