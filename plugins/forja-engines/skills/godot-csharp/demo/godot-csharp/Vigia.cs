// trecho: vigia
using System.Threading;
using Godot;

/// <summary>Conta os erros que a engine imprime, inclusive a exceção dentro de um nó, que não derruba o jogo.</summary>
public partial class Vigia : Logger
{
    private int _erros;
    public int Erros => _erros;

    public override void _LogError(string function, string file, int line, string code, string rationale,
        bool editorNotify, int errorType, Godot.Collections.Array<ScriptBacktrace> scriptBacktraces)
    {
        if (errorType != (int)ErrorType.Warning) Interlocked.Increment(ref _erros); // pode vir de outra thread
    }
}
// fim: vigia
