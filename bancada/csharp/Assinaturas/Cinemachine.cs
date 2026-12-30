// Pacote com.unity.cinemachine 3.1: só assinaturas. Ver a nota no começo de Nucleo.cs.
using UnityEngine;

namespace Unity.Cinemachine
{
    public class CinemachineImpulseManager
    {
        public static CinemachineImpulseManager Instance => throw So.Assinatura;
        public bool IgnoreTimeScale;
        public void Clear() => throw So.Assinatura;
    }

    public class CinemachineImpulseSource : MonoBehaviour
    {
        public Vector3 DefaultVelocity;
        public void GenerateImpulse() => throw So.Assinatura;
        public void GenerateImpulseWithForce(float force) => throw So.Assinatura;
        public void GenerateImpulseWithVelocity(Vector3 velocity) => throw So.Assinatura;
        public void GenerateImpulseAtPositionWithVelocity(Vector3 position, Vector3 velocity) => throw So.Assinatura;
    }
}
