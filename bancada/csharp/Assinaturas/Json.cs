// Assinaturas de JSON: o JsonUtility da engine e o pacote com.unity.nuget.newtonsoft-json (Json.NET 13). Regras em Nucleo.cs.
using System;

namespace UnityEngine
{
    public static class JsonUtility
    {
        public static string ToJson(object obj) => throw So.Assinatura;
        public static string ToJson(object obj, bool prettyPrint) => throw So.Assinatura;
        public static T FromJson<T>(string json) => throw So.Assinatura;
    }
}

namespace Newtonsoft.Json
{
    public static class JsonConvert
    {
        public static string SerializeObject(object value) => throw UnityEngine.So.Assinatura;
        public static T DeserializeObject<T>(string value) => throw UnityEngine.So.Assinatura;
    }
}
