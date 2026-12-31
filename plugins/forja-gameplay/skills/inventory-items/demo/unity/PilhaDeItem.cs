// trecho: pilha
using System;
using System.Collections.Generic;

/// O que a lógica precisa saber de um item. O ScriptableObject implementa isto, e o teste usa uma classe comum.
public interface IItem
{
    string Id { get; }
    int PilhaMaxima { get; }
    int Peso { get; }            // inteiro, em gramas
    int Preco { get; }
    string Encaixe { get; }      // vazio quando não é de vestir
    bool Unico { get; }          // cada exemplar tem uid e atributos próprios
    int Durabilidade { get; }
    IReadOnlyList<Valor> Atributos { get; }  // "dano%" é porcentagem
    IReadOnlyList<Faixa> Sorteio { get; }
    IReadOnlyList<Valor> Uso { get; }        // nome do efeito e número: cura 40
    string Sobra { get; }        // o que fica depois de usar: garrafa vazia
}

[Serializable] public struct Valor { public string nome; public int x; }
[Serializable] public struct Faixa { public string nome; public int min, max; }

/// O conteúdo de uma vaga. É struct: copiar o vetor de vagas já copia tudo, e a vaga vazia é o valor padrão.
[Serializable]
public struct PilhaDeItem
{
    public string id;
    public int n;                // 0 é vaga vazia
    public int uid;              // 0 é item comum; acima disso é exemplar único
    public int durabilidade;
    public Valor[] sorteio;      // troque o vetor inteiro, nunca um elemento: as cópias dividem este vetor

    public PilhaDeItem(string id, int n) { this = default; this.id = id; this.n = n; }
    public bool Vazia => n == 0;
    public PilhaDeItem Com(int quantos) { var p = this; p.n = quantos; return p; }
}

[Serializable] public sealed class BolsaSalva { public long moedas; public PilhaDeItem[] vagas; }
// fim: pilha
