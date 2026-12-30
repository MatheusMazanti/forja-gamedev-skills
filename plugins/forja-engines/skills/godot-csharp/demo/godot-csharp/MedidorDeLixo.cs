// trecho: medidor
using System;
using Godot;

/// <summary>Conta os bytes que o C# aloca por quadro na thread principal, e o que o coletor parou. Só para desenvolvimento.</summary>
public partial class MedidorDeLixo : Node
{
    public long Pior { get; private set; }
    public double Media => _quadros == 0 ? 0 : (double)_soma / _quadros;
    public int Coletas => GC.CollectionCount(0) - _coletas;
    public TimeSpan Pausa => GC.GetTotalPauseDuration() - _pausa;

    private long _antes = -1, _soma;
    private int _quadros, _coletas;
    private TimeSpan _pausa;

    public override void _Process(double delta)
    {
        long agora = GC.GetAllocatedBytesForCurrentThread();
        if (_antes >= 0)
        {
            Pior = Math.Max(Pior, agora - _antes);
            _soma += agora - _antes;
            _quadros++;
        }
        _antes = agora;
    }

    /// <summary>Chame depois de aquecer: os primeiros quadros compilam o código e alocam mais.</summary>
    public void Zerar()
    {
        (Pior, _soma, _quadros, _antes) = (0, 0, 0, -1);
        (_coletas, _pausa) = (GC.CollectionCount(0), GC.GetTotalPauseDuration());
    }
}
// fim: medidor
