// Gizmos: só assinaturas. Ver a nota no começo de Nucleo.cs.
namespace UnityEngine
{
    public static class Gizmos
    {
        public static Color color { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static void DrawLine(Vector3 from, Vector3 to) => throw So.Assinatura;
        public static void DrawWireSphere(Vector3 center, float radius) => throw So.Assinatura;
    }
}
