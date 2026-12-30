// trecho: placar
using Godot;

public partial class Placar : Node
{
    [Export] public Nave Nave { get; set; } = null!;
    public float Mostrado { get; private set; }

    public override void _EnterTree() => Nave.TanqueMudou += AoMudar;
    public override void _ExitTree() => Nave.TanqueMudou -= AoMudar; // sem isto, o placar liberado continua recebendo

    private void AoMudar(float resta) => Mostrado = resta;
}
// fim: placar
