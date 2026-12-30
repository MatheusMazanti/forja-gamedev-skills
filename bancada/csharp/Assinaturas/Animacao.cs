// Animator e clipes: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;

namespace UnityEngine
{
    public enum AvatarIKGoal { LeftFoot, RightFoot, LeftHand, RightHand }
    public enum AvatarIKHint { LeftKnee, RightKnee, LeftElbow, RightElbow }
    public enum AnimatorUpdateMode { Normal, Fixed, UnscaledTime }
    public enum AnimatorCullingMode { AlwaysAnimate, CullUpdateTransforms, CullCompletely }

    public class Motion : Object { }

    public sealed class AnimationClip : Motion
    {
        public float length => throw So.Assinatura;
        public float frameRate { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public struct AnimatorStateInfo
    {
        public int fullPathHash => throw So.Assinatura;
        public int shortNameHash => throw So.Assinatura;
        public float normalizedTime => throw So.Assinatura;
        public float length => throw So.Assinatura;
        public float speed => throw So.Assinatura;
        public float speedMultiplier => throw So.Assinatura;
        public bool loop => throw So.Assinatura;
        public bool IsName(string name) => throw So.Assinatura;
        public bool IsTag(string tag) => throw So.Assinatura;
    }

    public struct AnimatorClipInfo { public AnimationClip clip => throw So.Assinatura; public float weight => throw So.Assinatura; }

    public sealed class AnimationEvent
    {
        public string stringParameter { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float floatParameter { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int intParameter { get => throw So.Assinatura; set => throw So.Assinatura; }
        public AnimatorClipInfo animatorClipInfo => throw So.Assinatura;
        public AnimatorStateInfo animatorStateInfo => throw So.Assinatura;
    }

    public class Animator : Behaviour
    {
        public bool applyRootMotion { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 deltaPosition => throw So.Assinatura;
        public Quaternion deltaRotation => throw So.Assinatura;
        public Vector3 bodyPosition { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Quaternion bodyRotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float leftFeetBottomHeight => throw So.Assinatura;
        public float rightFeetBottomHeight => throw So.Assinatura;
        public float humanScale => throw So.Assinatura;
        public bool isHuman => throw So.Assinatura;
        public float speed { get => throw So.Assinatura; set => throw So.Assinatura; }
        public AnimatorUpdateMode updateMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public AnimatorCullingMode cullingMode { get => throw So.Assinatura; set => throw So.Assinatura; }

        public static int StringToHash(string name) => throw So.Assinatura;
        public float GetFloat(int id) => throw So.Assinatura;
        public void SetFloat(string name, float value) => throw So.Assinatura;
        public void SetFloat(int id, float value) => throw So.Assinatura;
        public void SetFloat(int id, float value, float dampTime, float deltaTime) => throw So.Assinatura;
        public bool GetBool(int id) => throw So.Assinatura;
        public void SetBool(string name, bool value) => throw So.Assinatura;
        public void SetBool(int id, bool value) => throw So.Assinatura;
        public void SetInteger(int id, int value) => throw So.Assinatura;
        public void SetTrigger(string name) => throw So.Assinatura;
        public void SetTrigger(int id) => throw So.Assinatura;
        public void ResetTrigger(int id) => throw So.Assinatura;

        public int GetLayerIndex(string layerName) => throw So.Assinatura;
        public float GetLayerWeight(int layerIndex) => throw So.Assinatura;
        public void SetLayerWeight(int layerIndex, float weight) => throw So.Assinatura;
        public bool IsInTransition(int layerIndex) => throw So.Assinatura;
        public AnimatorStateInfo GetCurrentAnimatorStateInfo(int layerIndex) => throw So.Assinatura;
        public AnimatorStateInfo GetNextAnimatorStateInfo(int layerIndex) => throw So.Assinatura;

        public void Play(int stateNameHash, int layer = -1, float normalizedTime = float.NegativeInfinity) => throw So.Assinatura;
        public void CrossFadeInFixedTime(string stateName, float fixedTransitionDuration, int layer = -1, float fixedTimeOffset = 0f, float normalizedTransitionTime = 0f) => throw So.Assinatura;
        public void CrossFadeInFixedTime(int stateHashName, float fixedTransitionDuration, int layer = -1, float fixedTimeOffset = 0f, float normalizedTransitionTime = 0f) => throw So.Assinatura;

        public Vector3 GetIKPosition(AvatarIKGoal goal) => throw So.Assinatura;
        public void SetIKPosition(AvatarIKGoal goal, Vector3 goalPosition) => throw So.Assinatura;
        public void SetIKPositionWeight(AvatarIKGoal goal, float value) => throw So.Assinatura;
        public Quaternion GetIKRotation(AvatarIKGoal goal) => throw So.Assinatura;
        public void SetIKRotation(AvatarIKGoal goal, Quaternion goalRotation) => throw So.Assinatura;
        public void SetIKRotationWeight(AvatarIKGoal goal, float value) => throw So.Assinatura;
        public void SetIKHintPosition(AvatarIKHint hint, Vector3 hintPosition) => throw So.Assinatura;
        public void SetIKHintPositionWeight(AvatarIKHint hint, float value) => throw So.Assinatura;
    }
}
