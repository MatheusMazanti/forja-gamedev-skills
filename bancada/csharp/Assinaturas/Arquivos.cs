// JSON, troca de thread e o gancho de salvar do editor: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Runtime.CompilerServices;

namespace UnityEngine
{
    public static class JsonUtility
    {
        public static string ToJson(object obj) => throw So.Assinatura;
        public static string ToJson(object obj, bool prettyPrint) => throw So.Assinatura;
        public static T FromJson<T>(string json) => throw So.Assinatura;
        public static object FromJson(string json, Type type) => throw So.Assinatura;
        public static void FromJsonOverwrite(string json, object objectToOverwrite) => throw So.Assinatura;
    }

    public sealed class Resources { public static T Load<T>(string path) where T : Object => throw So.Assinatura; }

    public partial class Awaitable
    {
        public static MainThreadAwaitable MainThreadAsync() => throw So.Assinatura;
        public static BackgroundThreadAwaitable BackgroundThreadAsync() => throw So.Assinatura;
    }

    // O que os dois devolvem. A documentação cita os nomes e não tem página deles: os membros foram lidos em UnityCsReference 6000.3, Runtime/Export/Scripting/Awaitable.Threading.cs.
    public struct MainThreadAwaitable : INotifyCompletion { public MainThreadAwaitable GetAwaiter() => throw So.Assinatura; public bool IsCompleted => throw So.Assinatura; public void GetResult() => throw So.Assinatura; public void OnCompleted(Action continuation) => throw So.Assinatura; }
    public struct BackgroundThreadAwaitable : INotifyCompletion { public BackgroundThreadAwaitable GetAwaiter() => throw So.Assinatura; public bool IsCompleted => throw So.Assinatura; public void GetResult() => throw So.Assinatura; public void OnCompleted(Action continuation) => throw So.Assinatura; }
}

namespace UnityEditor
{
    public class AssetModificationProcessor { }
}
