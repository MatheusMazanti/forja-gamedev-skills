using System;
using System.Collections.Generic;
using System.Linq;

/// A tela toca os fatos um por um e só muda no fim de cada um. Ela nunca lê a Mesa enquanto anima: a Mesa já está no fim da jogada.
public sealed class FilaDaTela
{
    readonly Func<FatoDeTurno, float> tocar;
    readonly Queue<FatoDeTurno> itens = new Queue<FatoDeTurno>();
    float falta;
    public float Velocidade = 1f;
    public Dictionary<string, Boneco> Visto { get; private set; } // os bonecos desenhados
    public CopiaDeCarta[] Cartas { get; private set; }            // Cartas[n] é a cópia n, com acao e custo. Visto["h1"][Zona.Mao] cita pelo número
    public bool Ocupada => itens.Count > 0 || falta > 0f;

    /// tocar começa a animação e devolve quantos segundos ela dura.
    public FilaDaTela(EstadoDaMesa e, Func<FatoDeTurno, float> tocar) { this.tocar = tocar; Igualar(e); }
    public void Receber(List<FatoDeTurno> fatos) { foreach (FatoDeTurno f in fatos) itens.Enqueue(f); }
    public void Quadro(float dt)
    {
        falta -= dt * Velocidade;
        while (falta <= 0f && itens.Count > 0) falta += Proximo(); // fato sem animação dura 0 e não gasta um quadro
        falta = Math.Max(0f, falta);
    }
    float Proximo()
    {
        FatoDeTurno f = itens.Dequeue();
        float dura = tocar(f);
        foreach (var (id, campo, valor) in f.numeros) Visto[id].numeros[(int)campo] = valor;
        foreach (var (id, zona, cartas) in f.montes) Visto[id].montes[(int)zona].cartas = cartas;
        foreach (var (id, nova) in f.intencoes) Visto[id].intencao = nova;
        foreach (var (carta, nova) in f.copias) Cartas[carta] = nova;
        return dura;
    }
    /// Botão de pular: o resultado é o mesmo, sem esperar.
    public void Pular() { while (itens.Count > 0) Proximo(); falta = 0f; }
    /// Depois de desfazer ou carregar: larga a fila e copia o estado.
    public void Igualar(EstadoDaMesa e) { e = e.Copia(); Visto = e.bonecos.ToDictionary(b => b.id); Cartas = e.copias; itens.Clear(); falta = 0f; }
}
