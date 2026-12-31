# Turn-based systems na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS ou mais nova. Não precisa de pacote.

Copie de `demo/unity/`, menos o arquivo de testes, que serve no Edit Mode do seu projeto ([MesaTestes.cs](../demo/unity/MesaTestes.cs)). Os testes jogam 300 comandos sorteados em quatro jogos e chegam ao mesmo estado das versões web e Godot.

| Arquivo | O que tem |
|---|---|
| [DadosDeTurnos.cs](../demo/unity/DadosDeTurnos.cs), [JogoDeTurnos.cs](../demo/unity/JogoDeTurnos.cs) | o que o jogo tem, editado no Inspector |
| [EstadoDaMesa.cs](../demo/unity/EstadoDaMesa.cs) | o que muda na partida, comandos e fatos, tudo gravável com `JsonUtility` |
| [Mesa.cs](../demo/unity/Mesa.cs), [MesaEfeitos.cs](../demo/unity/MesaEfeitos.cs) | as regras |
| [MesaIntencao.cs](../demo/unity/MesaIntencao.cs) | o inimigo que mostra o que vai fazer |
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
public enum Zona { Compra, Mao, Descarte, Exilio, Jogo } // Jogo: a carta que está sendo resolvida
public enum Alvo { Inimigo, Aliado, Eu, Todos, Carta }  // Carta: outra carta da mão
public enum Momento { Antes, Depois, Passo }
public enum TipoDeEfeito { Passo, Janela, Reagir, ProximaVez, ComecoDaVez, Guardar, FimDaVez, Golpe, Dano, Cura, Soma, Comprar, Anular, Empurrar, Parar, Baratear, Planejar } // os sete primeiros e Planejar são do motor. Efeito novo entra no fim: o Inspector grava o número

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
        var somaveis = new HashSet<Campo>(estados.Select(s => s.campo)) { Campo.Bloqueio, Campo.Energia, Campo.Passos, Campo.Reacao };
        void Se(bool ruim, string texto) { if (ruim) erros.Add(texto); }
        void Acao(AcaoDeTurno a, string onde)
        {
            Se(a.faz == null || a.faz.Length == 0, $"{onde}: sem efeitos");
            Se(temMapa && a.alcance < 1 && (a.alvo == Alvo.Inimigo || a.alvo == Alvo.Aliado), $"{onde}: alcance 0 não acerta ninguém");
            var momento = (a as ReacaoDeTurno)?.quando;
            Se(momento != null && a.alvo == Alvo.Carta, $"{onde}: reação não escolhe carta");
            foreach (EfeitoDeTurno x in a.faz ?? new EfeitoDeTurno[0])
            {
                Se(x.tipo == TipoDeEfeito.Golpe ? x.chance < 1 || x.chance > 100 || x.max < x.min : x.tipo <= TipoDeEfeito.FimDaVez || x.tipo == TipoDeEfeito.Planejar, $"{onde}: efeito {x.tipo} com chance {x.chance} e dano de {x.min} a {x.max}");
                Se(x.mais.Any(y => y.tipo <= TipoDeEfeito.Golpe), $"{onde}: 'mais' só aceita efeito simples");
                foreach (EfeitoSimples y in x.mais.Prepend(x))
                {
                    bool simples = y.tipo == TipoDeEfeito.Dano || y.tipo == TipoDeEfeito.Cura || y.tipo == TipoDeEfeito.Comprar;
                    Se((simples || y.tipo == TipoDeEfeito.Empurrar || y.tipo == TipoDeEfeito.Baratear) && y.n < 1, $"{onde}: {y.tipo} com n {y.n}");
                    Se(y.tipo == TipoDeEfeito.Soma && !somaveis.Contains(y.campo), $"{onde}: Soma no campo {y.campo}, que não é número de jogo nem está em estados");
                    Se(y.emMim && !simples && y.tipo != TipoDeEfeito.Soma, $"{onde}: emMim não vale em {y.tipo}");
                    Se(y.tipo == TipoDeEfeito.Empurrar && !temMapa, $"{onde}: Empurrar precisa de mapa");
                    Se(y.tipo == TipoDeEfeito.Anular && momento != Momento.Antes, $"{onde}: Anular só vale em reação Antes. Para interromper quem anda, use Parar");
                    Se(y.tipo == TipoDeEfeito.Parar && momento != Momento.Passo, $"{onde}: Parar só vale em reação Passo");
                    Se(y.tipo == TipoDeEfeito.Baratear && a.alvo != Alvo.Carta, $"{onde}: Baratear precisa de alvo Carta");
                }
            }
        }
        foreach (AcaoDeTurno a in acoes) Acao(a, $"ação {a.id}");
        foreach (EstadoDeBoneco s in estados)
        {
            Se(s.campo < Campo.Veneno, $"estado no campo {s.campo}, que é do motor: escolha o campo dele"); // Em, a casa do boneco, é o primeiro da lista e o padrão do Inspector
            Se(s.forca < 1 || s.sofre < 1, $"estado {s.campo}: forca ou sofre em 0 zera o dano");
        }
        if (temMapa)
        {
            Se(mapa.custo == null || mapa.custo.Length == 0 || mapa.largura < 1 || mapa.custo.Length % mapa.largura != 0, "mapa: o custo precisa de linhas completas");
            Se(mapa.cobertura.Length > 0 && mapa.cobertura.Length != mapa.custo?.Length, "mapa: cobertura precisa de um número por casa, ou ficar vazia");
        }
        foreach (TipoDeBoneco t in tipos)
        {
            Se(t.vida < 1 || t.vel < 1, $"tipo {t.id}: vida e vel começam em 1");
            Se(t.reacoes.Length > 0 && t.reage < 1, $"tipo {t.id}: tem reações, e reage 0 não deixa usar nenhuma");
            foreach (string nome in t.acoes.Concat(t.baralho)) Se(acoes.All(a => a.id != nome), $"tipo {t.id}: a ação '{nome}' não existe");
            foreach (ReacaoDeTurno r in t.reacoes) Acao(r, $"reação {t.id}/{r.id}");
            Se(t.plano.Length > 0 && temMapa, $"tipo {t.id}: plano é para jogo sem mapa");
            foreach (PassoDoPlano p in t.plano)
            {
                Se(p.opcoes.Length == 0, $"tipo {t.id}: passo vazio no plano");
                foreach (string nome in p.opcoes) Se(!t.acoes.Contains(nome) || acoes.Any(a => a.id == nome && (a.custo > t.energia || a.alvo == Alvo.Carta)), $"tipo {t.id}: a jogada '{nome}' do plano não está nas ações dele, custa mais que a energia ou pede uma carta");
            }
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
[Serializable] public sealed class EstadoDeBoneco { public Campo campo; public int dano; public int forca = 100, sofre = 100; } // porcentagem do dano que o portador causa, e do que ele leva
[Serializable] public sealed class TipoDeBoneco { public string id; public int vida, vel, energia, passos, mao, reage = 1; public string[] acoes = { }, baralho = { }; public ReacaoDeTurno[] reacoes = { }; public PassoDoPlano[] plano = { }; } // reage: quantas reações por rodada. plano: o inimigo mostra o que vai fazer, nesta ordem, em roda
[Serializable] public sealed class PassoDoPlano { public string[] opcoes = { }; } // mais de uma: sorteio. Repetir o nome aumenta a chance
[Serializable] public class AcaoDeTurno { public string id; public Alvo alvo; public int custo, alcance = 99, tempo = 100; public bool visao, exila, encerra; public EfeitoDeTurno[] faz; } // encerra: quem usa não anda nem age mais nesta vez
[Serializable] public sealed class ReacaoDeTurno : AcaoDeTurno { public Momento quando; public bool pergunta; }
[Serializable] public class EfeitoSimples { public TipoDeEfeito tipo; public int n; public Campo campo; public bool emMim; } // emMim: cai em quem usou, e não no alvo
[Serializable] public sealed class EfeitoDeTurno : EfeitoSimples { public int chance = 100, min, max; public EfeitoSimples[] mais = { }; } // mais: só quando o golpe acerta
[Serializable] public sealed class LugarInicial { public string id, tipo, lado; public int em = -1; }
```

```csharp demo/unity/JogoDeTurnos.cs#asset
using UnityEngine;

[CreateAssetMenu(menuName = "Jogo/Dados de turnos")]
public sealed class JogoDeTurnos : ScriptableObject { public DadosDeTurnos dados = new DadosDeTurnos(); }
```

Crie um em *Assets → Create → Jogo → Dados de turnos*. Sem mapa, deixe `temMapa` desligado: distância e visão deixam de valer. `Erros()` acusa id que não existe, casa repetida, campo que ficou no zero do Inspector e efeito no lugar errado, e o componente a chama ao começar.

## Na cena

Um `Transform` por boneco, com o id no nome do objeto, arrastados para `bonecos`. Sem mapa, o componente não mexe na posição deles. Chame `Comecar(semente)` no começo da luta.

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
    public float Velocidade = 1f; // 3 no botão de acelerar

    public Mesa Mesa { get; private set; }
    public IReadOnlyDictionary<string, Boneco> Visto => fila?.Visto; // desenhe isto, e nunca Mesa.E: ela já está no fim da jogada
    public CopiaDeCarta[] Cartas => fila?.Cartas;
    public event Action<string> Recusou, Acabou; // "longe", "energia", "visao"...: a tela explica
    readonly Dictionary<string, Transform> porId = new Dictionary<string, Transform>();
    readonly Dictionary<string, Coroutine> andando = new Dictionary<string, Coroutine>();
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
        fila.Velocidade = Velocidade;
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

    /// Botão de pular: o resultado é o mesmo, sem esperar.
    public void Pular() { if (fila == null) return; fila.Pular(); Arrumar(); }

    /// null em jogo sem mapa: ali, o lugar de cada um é o da sua cena.
    public static Vector3? Lugar(Grade g, int c, float casa) => g == null || c < 0 ? (Vector3?)null : new Vector3(c % g.Largura, 0f, -(c / g.Largura)) * casa;
    void Arrumar()
    {
        foreach (Coroutine c in andando.Values) StopCoroutine(c); // senão, depois de pular ou desfazer, a animação velha ainda leva o boneco embora
        andando.Clear();
        foreach (Boneco b in fila.Visto.Values)
        {
            if (Lugar(Mesa.Grade, b[Campo.Em], casa) is Vector3 p) porId[b.id].position = p;
            porId[b.id].gameObject.SetActive(b.Vivo);
        }
    }

    float Tocar(FatoDeTurno f)
    {
        if (Lugar(Mesa.Grade, f.casa, casa) is Vector3 p) // andou, ou foi empurrado
        {
            if (andando.TryGetValue(f.quem, out Coroutine antes)) StopCoroutine(antes);
            andando[f.quem] = StartCoroutine(Andar(porId[f.quem], p));
            return tempoPorCasa;
        }
        if (f.tipo == TipoDeFato.Caiu) porId[f.quem].gameObject.SetActive(false);
        return f.tipo == TipoDeFato.Dano ? tempoDoDano : 0f; // número, som e tremor entram aqui, com f.n e f.seguro
    }
    IEnumerator Andar(Transform t, Vector3 ate)
    {
        Vector3 de = t.position;
        for (float p = 0f; p < 1f; p += Time.deltaTime * Velocidade / tempoPorCasa) { t.position = Vector3.Lerp(de, ate, p); yield return null; }
        t.position = ate;
    }
}
```

| Para | Use |
|---|---|
| acender onde dá para andar | `Mesa.Destinos(u, out var alcance)`, e `alcance.Caminho(casa)` para desenhar o caminho |
| área que o inimigo alcança | `Mesa.Ameaca(inimigo)` |
| "70%, 2 a 4, derruba 47%, pode aparar" | `Mesa.Prever(comando)["b1"]`: `chance`, `min`, `max`, `cai`, `pergunta`, `aproximado`. Com `aproximado`, o erro chega a 3 pontos: escreva "cerca de" |
| desenhar a mão | `Visto["h1"][Zona.Mao]`, no componente, são números. A carta `n` é `Cartas[n]`, com `acao` e `custo` de agora |
| jogar a carta que muda outra | `Pedir(ComandoDeTurno.Jogar(quem, carta, "", outra))` |
| acelerar e pular | `Velocidade = 3f` e `Pular()` |
| barra de ordem | `Mesa.Ordem(8)` |
| ícone da intenção, com a fila vazia | `Mesa.Anuncio("m1")`: `acao`, `alvo`, `bruto["h1"].max` (o número do ícone) e `previsto["h1"].max` (a vida que sai mesmo). Durante a animação, só o nome: `Visto["m1"].intencao.acao` |
| botões da reação | `Mesa.E.agora.espera.opcoes`, e `Pedir(ComandoDeTurno.Responder(quem, opcao))` (`""` recusa) |

## O miolo

Só os cinco `Mudar()` escrevem no estado. Leia antes de mudar uma regra:

```csharp demo/unity/Mesa.cs#miolo
/// Guardam o valor antigo: desfazer é ler o diário de trás para frente.
void Mudar(Boneco b, Campo c, int valor) { if (b[c] == valor) return; diario.Add(new Anotacao { b = b, qual = (int)c, numero = b[c] }); b.numeros[(int)c] = valor; }
void Mudar(Boneco b, Zona z, int[] cartas) { diario.Add(new Anotacao { b = b, qual = (int)z, cartas = b[z] }); b.montes[(int)z].cartas = cartas; }
void Mudar(Boneco b, Intencao nova) { diario.Add(new Anotacao { b = b, intencao = b.intencao }); b.intencao = nova; }
void Mudar(int carta, CopiaDeCarta nova) { diario.Add(new Anotacao { qual = carta, copia = E.copias[carta] }); E.copias[carta] = nova; }
void Mudar(Andamento novo) { diario.Add(new Anotacao { agora = E.agora }); E.agora = novo; }
void Voltar(List<Anotacao> um)
{
    for (int i = um.Count - 1; i >= 0; i--)
        if (um[i].copia is CopiaDeCarta antiga) E.copias[um[i].qual] = antiga;
        else if (um[i].b == null) E.agora = um[i].agora;
        else if (um[i].intencao is Intencao era) um[i].b.intencao = era;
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
        if (x.copia != null) f.copias.Add((x.qual, E.copias[x.qual]));
        if (x.b == null) continue;
        if (x.intencao != null) f.intencoes.Add((x.b.id, x.b.intencao));
        else if (x.cartas != null) f.montes.Add((x.b.id, (Zona)x.qual, x.b.montes[x.qual].cartas));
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
    for (int k = contados; k < diario.Count; k++) if (diario[k].b != null || diario[k].copia != null) { Fato(TipoDeFato.Ajuste); break; } // efeito novo que mudou um boneco ou uma carta e esqueceu de avisar
    historico.Push((cmd, diario, revelou));
    return "";
}
public bool Desfazer() { if (historico.Count == 0) return false; Voltar(historico.Pop().diario); return true; }
/// Para o jogador: só volta o que não sorteou, não comprou carta, não causou reação e não passou a vez. Senão, desfazer vira espiar.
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

## A intenção do inimigo

No tipo do inimigo, preencha `plano`: um passo por turno, com uma opção, ou mais de uma para sortear. `Adversario.Pensar()` já devolve a jogada anunciada, então a cena não muda:

```csharp demo/unity/MesaIntencao.cs#intencao
using System.Collections.Generic;
using System.Linq;

/// O inimigo que mostra o que vai fazer. O estado guarda a ação e o alvo; o número sai de Anuncio(), com o jogo de agora.
public sealed partial class Mesa
{
    /// No fim da vez dele, escolhe a próxima jogada. O plano roda em ordem; um passo com mais de uma opção é sorteio.
    void Planejar(Boneco u)
    {
        PassoDoPlano[] plano = Tipo(u).plano; Intencao i = u.intencao;
        string[] opcoes = plano[i.plano % plano.Length].opcoes;
        i.plano++;
        i.acao = opcoes[Escolha(Enumerable.Repeat(1, opcoes.Length).ToArray())];
        Anunciar(u, i);
    }
    /// Contra quem vai a jogada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, Dano() chama de novo.
    void Anunciar(Boneco u, Intencao i)
    {
        int Falta(Boneco b) => Tipo(b).vida - b[Campo.Vida];
        Alvo quer = acoes[i.acao].alvo; Boneco[] lista = Inimigos(u).ToArray();
        i.alvo = quer == Alvo.Aliado ? Vivos.Where(b => b.lado == u.lado).Aggregate((a, b) => Falta(b) > Falta(a) ? b : a).id
            : quer == Alvo.Inimigo && lista.Length > 0 ? lista[Escolha(Enumerable.Repeat(1, lista.Length).ToArray())].id : "";
        Mudar(u, i);
        Fato(TipoDeFato.Planejou, u.id, i.alvo, i.acao);
    }

    /// O comando de quem anunciou e está na vez; null se ninguém anunciou. Atordoado (intencao com acao vazia, por Mudar) ou sem poder agir, passa a vez.
    public ComandoDeTurno? Anunciado(string quem = null)
    {
        quem ??= E.agora.vez.FirstOrDefault();
        if (E.agora.fim != "" || E.agora.espera.Aberta || quem == null || Tipo(porId[quem]).plano.Length == 0) return null;
        ComandoDeTurno cmd = ComandoDeTurno.Agir(quem, porId[quem].intencao.acao, porId[quem].intencao.alvo);
        return Validar(cmd) == "" ? cmd : ComandoDeTurno.Passar(quem);
    }

    /// Os dois no formato de Prever(). bruto["h1"].max é o número do ícone; previsto["h1"], a vida que sai mesmo, com o bloqueio de agora.
    public sealed class Mostrada { public string acao, alvo; public Dictionary<string, Previsto> bruto, previsto; }
    /// Para desenhar em cima do inimigo. É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. null quando não há intenção.
    public Mostrada Anuncio(string quem)
    {
        Boneco u = Vivo(quem);
        if (E.agora.fim != "" || u == null || !u.intencao.Aberta) return null;
        var m = new Mesa(Dados, E.Copia());
        for (int n = 0; n < 99 && m.E.agora.fim == "" && (m.E.agora.espera.Aberta || !m.E.agora.vez.Contains(quem)); n++) // até a vez dele, com todos passando
            m.Fazer(m.E.agora.espera.Aberta ? ComandoDeTurno.Responder(m.E.agora.espera.quem, "") : ComandoDeTurno.Passar(m.E.agora.vez[0]));
        ComandoDeTurno cmd = ComandoDeTurno.Agir(quem, u.intencao.acao, u.intencao.alvo);
        var previsto = m.Prever(cmd);
        foreach (Boneco x in m.Inimigos(u)) { x.numeros[(int)Campo.Bloqueio] = 0; x.numeros[(int)Campo.Vida] += 9999; } // a vida que sobra é para o golpe que mata não esconder os seguintes
        return new Mostrada { acao = u.intencao.acao, alvo = u.intencao.alvo, bruto = m.Prever(cmd), previsto = previsto };
    }
}
```

## Um efeito novo

Quase tudo cabe nos dados. Quando não couber: um nome no fim de `TipoDeEfeito`, um `case` em `Efeito()` e um método. A prévia, o desfazer, a máquina e o save já contam com ele:

```csharp demo/unity/MesaEfeitos.cs#empurrar
/// Empurra o alvo n casas para longe de quem bateu. Parede, beirada do mapa ou outro boneco no caminho: para ali e leva 2 de dano.
void Empurrar(Boneco de, Boneco alvo, int n)
{
    var (a, b) = Grade.Rumo(de[Campo.Em], alvo[Campo.Em]); var (q, r) = Grade.Eixo(alvo[Campo.Em]);
    for (int i = 1; i <= n; i++)
    {
        int casa = Grade.Casa(q + a * i, r + b * i);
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

Uma carta que muda outra da mão, com `Alvo.Carta` na ação:

```csharp demo/unity/MesaEfeitos.cs#baratear
/// Muda outra carta da mão, a que o comando trouxe em outra. Cada cópia é um registro em E.copias: as outras iguais não mudam. Para melhorar, troque acao em vez de custo.
void Baratear(Boneco de, int outra, int n)
{
    CopiaDeCarta copia = E.copias[outra];
    copia.custo = Math.Max(0, copia.custo - n);
    Mudar(outra, copia);
    Fato(TipoDeFato.Barateou, de.id).carta = outra;
}
```

Defesa, altura e vantagem de arma entram nesta função, e em nenhuma outra:

```csharp demo/unity/Mesa.cs#acerto
/// O único lugar em que atacante, alvo e casa mexem no golpe. Defesa, altura e vantagem de arma entram aqui: a prévia e a máquina já contam com elas.
(int chance, int por) Acerto(Boneco de, Boneco em, int chance)
{
    int por = 100; // do dano, em porcentagem
    foreach (EstadoDeBoneco s in Dados.estados)
    {
        if (de[s.campo] > 0) por = por * s.forca / 100;
        if (em[s.campo] > 0) por = por * s.sofre / 100;
    }
    return (Math.Max(0, chance - (Grade == null ? 0 : Grade.Cobertura[em[Campo.Em]])), por);
}
```

Estado novo (gelo, medo) é um nome no fim de `Campo` e uma linha em `estados`. O save antigo abre: `Boneco.Completar()` aumenta o vetor.

## Conferir no editor

- Rode `MesaTestes` em *Window → General → Test Runner → Edit Mode*.
- Mande andar 3 casas: o boneco leva 0,36 s, e `Mesa.E` já mostra o destino no primeiro quadro. De novo, com `Pular()` no meio e `Desfazer()` em seguida: ele fica na casa de antes.
- Com a máquina pensando, o *Profiler* não mostra pico na *Main Thread*.
- Pause no meio de uma pergunta de reação, chame `ParaJson()`, pare o jogo, chame `DeJson()` e responda.

## Só na Unity

- **O build para web não tem outra linha de execução em C#** ([Web technical limitations](https://docs.unity3d.com/6000.3/Documentation/Manual/webgl-technical-overview.html), aberta em 30/12/2026). `Task.Run` nunca termina, e a vez da máquina trava. O componente troca por uma chamada direta, com menos fôlego.
- **Enum vai para o asset como número.** Nome novo no meio da lista troca `Cura` por `Soma` em todos os dados já feitos. Sempre no fim.
- **`UnityEngine.Random` tem um estado só para o jogo todo.** Uma partícula muda o baralho. As regras usam `Sortear()`.
- **`List.Sort` não é estável, e `string.Compare` depende do idioma do aparelho.** Os dois mudam a ordem da vez entre dois jogadores. Aqui são `OrderBy` e `StringComparer.Ordinal`.
- **Item novo em lista do Inspector pode nascer zerado,** sem o `chance = 100` e o `forca = 100` do código. O golpe nunca acerta, e nada reclama. É o que `Erros()` procura.
- **`JsonUtility` não grava `null` nem `Dictionary`.** Por isso a pergunta vazia é `quem` em branco, e os bonecos são um vetor.
