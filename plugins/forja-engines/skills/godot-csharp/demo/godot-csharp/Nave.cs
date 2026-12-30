// trecho: nave
using Godot;

[GlobalClass] // vira tipo no editor e no GDScript
public partial class Nave : CharacterBody2D // a classe tem o nome do arquivo: Nave.cs
{
    [Signal] public delegate void TanqueMudouEventHandler(float resta);

    [Export] public float Aceleracao { get; set; } = 400f;

    private static readonly StringName Acelerar = "acelerar"; // "acelerar" solto cria um objeto por chamada
    private readonly Tanque _tanque = new(capacidade: 2f);
    private Node2D _chama = null!; // preenchido no _Ready

    public override void _Ready() => _chama = GetNode<Node2D>("Chama"); // uma vez, e não a cada quadro

    public override void _PhysicsProcess(double delta) // double aqui, float nos vetores
    {
        float dt = (float)delta;
        _chama.Visible = Input.IsActionPressed(Acelerar) && _tanque.Gastar(dt);
        if (_chama.Visible)
        {
            Velocity += Vector2.Up * Aceleracao * dt;
            EmitSignal(SignalName.TanqueMudou, _tanque.Resta);
        }
        Velocity = Velocity with { X = 0f }; // Velocity.X = 0 não compila: a propriedade devolve uma cópia
        MoveAndSlide();
    }

    public void Abastecer()
    {
        _tanque.Encher();
        EmitSignal(SignalName.TanqueMudou, _tanque.Resta);
    }
}
// fim: nave
