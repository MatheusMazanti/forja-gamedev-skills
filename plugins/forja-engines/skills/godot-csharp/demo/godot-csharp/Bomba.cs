using System.Threading.Tasks;
using Godot;

public partial class Bomba : Node2D
{
    public static int Explosoes;
    private void Explodir() => Explosoes++;

    // trecho: espera
    public async Task PelaEngine()
    {
        // Segue Engine.TimeScale e, com processAlways: false, também a pausa. Se este nó for liberado antes, o resto não roda.
        await ToSignal(GetTree().CreateTimer(0.1, processAlways: false), SceneTreeTimer.SignalName.Timeout);
        Explodir();
    }

    public async Task PeloDotNet()
    {
        await Task.Delay(100); // relógio de parede: ignora a pausa, e volta mesmo com o nó liberado
        if (!IsInstanceValid(this)) return;
        Explodir();
    }
    // fim: espera
}
