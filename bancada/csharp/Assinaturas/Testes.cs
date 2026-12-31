// Pacote com.unity.test-framework: só assinaturas. Ver a nota no começo de Nucleo.cs. O NUnit da bancada é o de verdade, e não está aqui.
using System;

namespace UnityEngine.TestTools
{
    [AttributeUsage(AttributeTargets.Method)] public class UnityTestAttribute : Attribute { }
}
