// Sprites: só assinaturas. Ver a nota no começo de Nucleo.cs.
namespace UnityEngine
{
    public enum SpriteMeshType { FullRect = 0, Tight = 1 }

    public class Renderer : Component
    {
        public bool enabled { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isVisible => throw So.Assinatura;
        public int sortingOrder { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class Sprite : Object
    {
        public Rect rect => throw So.Assinatura;
        public Vector2 pivot => throw So.Assinatura;
        public float pixelsPerUnit => throw So.Assinatura;
        public Texture2D texture => throw So.Assinatura;
        public static Sprite Create(Texture2D texture, Rect rect, Vector2 pivot, float pixelsPerUnit, uint extrude, SpriteMeshType meshType) => throw So.Assinatura;
    }

    public sealed class SpriteRenderer : Renderer
    {
        public Sprite sprite { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Color color { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool flipX { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool flipY { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
}
