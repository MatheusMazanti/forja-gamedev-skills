// trecho: nivel
/// Os três níveis: leve, médio e forte.
public readonly struct NivelDeImpacto
{
    public static readonly NivelDeImpacto[] Todos = { new NivelDeImpacto(0.1f, 0f, -2f), new NivelDeImpacto(0.3f, 0.06f, -5f), new NivelDeImpacto(0.7f, 0.12f, -9f) };

    public readonly float trauma, pausa, chute; // pausa em segundos; chute da mola do alvo
    public NivelDeImpacto(float trauma, float pausa, float chute) { this.trauma = trauma; this.pausa = pausa; this.chute = chute; }
}
// fim: nivel
