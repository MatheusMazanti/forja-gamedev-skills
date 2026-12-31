// trecho: agenda
using System;

/// Decide quando cada trecho entra. Uma troca por vez: o pedido que chega durante a espera fica para o compasso seguinte.
public sealed class Agenda
{
    public int Atual { get; private set; }
    public int Saindo { get; private set; } = -1;
    public int Proximo { get; private set; } = -1;
    public double Troca { get; private set; } // instante em que Proximo entra
    public double Inicio => grade.inicio;     // instante em que Atual entrou

    Compasso grade, gradeNova;
    double batidaDaSaida = 1;

    public Agenda(int primeiro, Compasso grade) { Atual = primeiro; this.grade = grade; }

    /// Livre para marcar outra troca: nada esperando, e o trecho anterior já sumiu.
    public bool Livre => Proximo < 0 && Saindo < 0;

    /// true: agende o trecho com PlayScheduled(Troca). bpm e batidas são os do trecho novo.
    public bool Pedir(int trecho, double bpm, int batidas, double agora, double margem)
    {
        if (trecho == Atual || !Livre) return false;
        Marcar(trecho, bpm, batidas, grade.Proximo(agora, margem));
        return true;
    }

    /// Marca um instante exato. É a volta da vitória, que entra quando ela acaba.
    public void Marcar(int trecho, double bpm, int batidas, double quando)
    {
        Proximo = trecho;
        Troca = quando;
        gradeNova = new Compasso(quando, bpm, batidas); // o trecho começa do início, então a contagem recomeça nele
    }

    /// Chame todo quadro. Devolve o trecho que acabou de sumir e já pode parar, ou -1.
    public int Passo(double agora)
    {
        if (Proximo >= 0 && agora >= Troca)
        {
            (Saindo, Atual, Proximo) = (Atual, Proximo, -1);
            batidaDaSaida = grade.batida;
            grade = gradeNova;
        }
        if (Saindo < 0 || GanhoDaSaida(agora) > 0f) return -1;
        int sumiu = Saindo;
        Saindo = -1;
        return sumiu;
    }

    /// Ganho do trecho que saiu: some em uma batida.
    public float GanhoDaSaida(double agora) => (float)Math.Min(1, Math.Max(0, 1 - (agora - grade.inicio) / batidaDaSaida));
}
// fim: agenda
