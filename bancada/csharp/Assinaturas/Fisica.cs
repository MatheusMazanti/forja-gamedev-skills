// Física 2D e 3D: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections.Generic;

namespace UnityEngine
{
    public enum ForceMode { Force = 0, Impulse = 1, VelocityChange = 2, Acceleration = 5 }
    public enum ForceMode2D { Force, Impulse }
    public enum QueryTriggerInteraction { UseGlobal, Ignore, Collide }
    public enum RigidbodyInterpolation { None, Interpolate, Extrapolate }
    public enum RigidbodyInterpolation2D { None, Interpolate, Extrapolate }
    public enum CollisionDetectionMode { Discrete, Continuous, ContinuousDynamic, ContinuousSpeculative }
    public enum CollisionDetectionMode2D { Discrete, Continuous }
    public enum RigidbodyType2D { Dynamic, Kinematic, Static }
    [Flags] public enum RigidbodyConstraints { None = 0, FreezeRotation = 112, FreezeAll = 126 }
    [Flags] public enum RigidbodyConstraints2D { None = 0, FreezeRotation = 4, FreezeAll = 7 }
    [Flags] public enum CollisionFlags { None = 0, Sides = 1, Above = 2, Below = 4 }
    public enum SimulationMode { FixedUpdate, Update, Script }

    public class Collider : Component { public bool enabled { get => throw So.Assinatura; set => throw So.Assinatura; } public bool isTrigger { get => throw So.Assinatura; set => throw So.Assinatura; } public Bounds bounds => throw So.Assinatura; public Rigidbody attachedRigidbody => throw So.Assinatura; public Vector3 ClosestPoint(Vector3 position) => throw So.Assinatura; }
    public class CapsuleCollider : Collider { public float radius { get => throw So.Assinatura; set => throw So.Assinatura; } public float height { get => throw So.Assinatura; set => throw So.Assinatura; } public Vector3 center { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class BoxCollider : Collider { public Vector3 size { get => throw So.Assinatura; set => throw So.Assinatura; } public Vector3 center { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class SphereCollider : Collider { public float radius { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public class CharacterController : Collider
    {
        public bool isGrounded => throw So.Assinatura;
        public Vector3 velocity => throw So.Assinatura;
        public CollisionFlags collisionFlags => throw So.Assinatura;
        public float height { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float radius { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 center { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float slopeLimit { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float stepOffset { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float skinWidth { get => throw So.Assinatura; set => throw So.Assinatura; }
        public CollisionFlags Move(Vector3 motion) => throw So.Assinatura;
        public bool SimpleMove(Vector3 speed) => throw So.Assinatura;
    }

    public class Rigidbody : Component
    {
        public Vector3 linearVelocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 angularVelocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float linearDamping { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float angularDamping { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float mass { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool useGravity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isKinematic { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 position { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Quaternion rotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public RigidbodyInterpolation interpolation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public CollisionDetectionMode collisionDetectionMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public RigidbodyConstraints constraints { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void AddForce(Vector3 force, ForceMode mode = ForceMode.Force) => throw So.Assinatura;
        public void AddTorque(Vector3 torque, ForceMode mode = ForceMode.Force) => throw So.Assinatura;
        public void MovePosition(Vector3 position) => throw So.Assinatura;
        public void MoveRotation(Quaternion rot) => throw So.Assinatura;
        public void Sleep() => throw So.Assinatura;
        [Obsolete("Renomeado na Unity 6: use linearVelocity.")] public Vector3 velocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        [Obsolete("Renomeado na Unity 6: use linearDamping.")] public float drag { get => throw So.Assinatura; set => throw So.Assinatura; }
        [Obsolete("Renomeado na Unity 6: use angularDamping.")] public float angularDrag { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public struct RaycastHit { public Vector3 point => throw So.Assinatura; public Vector3 normal => throw So.Assinatura; public float distance => throw So.Assinatura; public Collider collider => throw So.Assinatura; public Transform transform => throw So.Assinatura; public Rigidbody rigidbody => throw So.Assinatura; }
    public struct Ray { public Vector3 origin { get; set; } public Vector3 direction { get; set; } public Ray(Vector3 origin, Vector3 direction) { this.origin = origin; this.direction = direction; } public Vector3 GetPoint(float distance) => origin + direction * distance; }
    public class Collision { public GameObject gameObject => throw So.Assinatura; public Transform transform => throw So.Assinatura; public Collider collider => throw So.Assinatura; public Rigidbody rigidbody => throw So.Assinatura; public Vector3 relativeVelocity => throw So.Assinatura; public Vector3 impulse => throw So.Assinatura; public int contactCount => throw So.Assinatura; public ContactPoint GetContact(int index) => throw So.Assinatura; }
    public struct ContactPoint { public Vector3 point => throw So.Assinatura; public Vector3 normal => throw So.Assinatura; }

    public static class Physics
    {
        public const int DefaultRaycastLayers = -5, AllLayers = -1;
        public static void SyncTransforms() => throw So.Assinatura;
        public static void IgnoreLayerCollision(int layer1, int layer2, bool ignore = true) => throw So.Assinatura;
        public static Vector3 gravity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static SimulationMode simulationMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static bool Raycast(Vector3 origin, Vector3 direction, out RaycastHit hitInfo, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static bool Raycast(Vector3 origin, Vector3 direction, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static bool Linecast(Vector3 start, Vector3 end, out RaycastHit hitInfo, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static bool Linecast(Vector3 start, Vector3 end, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static bool SphereCast(Vector3 origin, float radius, Vector3 direction, out RaycastHit hitInfo, float maxDistance = Mathf.Infinity, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static bool CheckSphere(Vector3 position, float radius, int layerMask = DefaultRaycastLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static int OverlapSphereNonAlloc(Vector3 position, float radius, Collider[] results, int layerMask = AllLayers, QueryTriggerInteraction queryTriggerInteraction = QueryTriggerInteraction.UseGlobal) => throw So.Assinatura;
        public static void Simulate(float step) => throw So.Assinatura;
        public static void IgnoreCollision(Collider collider1, Collider collider2, bool ignore = true) => throw So.Assinatura;
    }

    public class Collider2D : Behaviour { public bool isTrigger { get => throw So.Assinatura; set => throw So.Assinatura; } public Bounds bounds => throw So.Assinatura; public Rigidbody2D attachedRigidbody => throw So.Assinatura; public bool IsTouching(ContactFilter2D contactFilter) => throw So.Assinatura; }
    public class BoxCollider2D : Collider2D { public Vector2 size { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class CapsuleCollider2D : Collider2D { public Vector2 size { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class CircleCollider2D : Collider2D { public float radius { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public struct ContactFilter2D
    {
        public LayerMask layerMask; public bool useLayerMask, useNormalAngle, useTriggers; public float minNormalAngle, maxNormalAngle;
        public void SetLayerMask(LayerMask layerMask) => throw So.Assinatura;
        public void SetNormalAngle(float minNormalAngle, float maxNormalAngle) => throw So.Assinatura;
        public static ContactFilter2D noFilter => throw So.Assinatura;
    }

    public class Rigidbody2D : Component
    {
        public Vector2 linearVelocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float linearVelocityX { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float linearVelocityY { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float angularVelocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float linearDamping { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float gravityScale { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float mass { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector2 position { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float rotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool simulated { get => throw So.Assinatura; set => throw So.Assinatura; }
        public RigidbodyType2D bodyType { get => throw So.Assinatura; set => throw So.Assinatura; }
        public RigidbodyConstraints2D constraints { get => throw So.Assinatura; set => throw So.Assinatura; }
        public RigidbodyInterpolation2D interpolation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public CollisionDetectionMode2D collisionDetectionMode { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void AddForce(Vector2 force, ForceMode2D mode = ForceMode2D.Force) => throw So.Assinatura;
        public void MovePosition(Vector2 position) => throw So.Assinatura;
        public bool IsTouching(ContactFilter2D contactFilter) => throw So.Assinatura;
        public int GetContacts(ContactPoint2D[] contacts) => throw So.Assinatura;
        public int GetContacts(ContactFilter2D contactFilter, ContactPoint2D[] contacts) => throw So.Assinatura;
        [Obsolete("Renomeado na Unity 6: use linearVelocity.")] public Vector2 velocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        [Obsolete("Renomeado na Unity 6: use linearDamping.")] public float drag { get => throw So.Assinatura; set => throw So.Assinatura; }
        [Obsolete("Use bodyType.")] public bool isKinematic { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public struct ContactPoint2D { public Vector2 point => throw So.Assinatura; public Vector2 normal => throw So.Assinatura; }
    public struct RaycastHit2D { public Vector2 point => throw So.Assinatura; public Vector2 normal => throw So.Assinatura; public float distance => throw So.Assinatura; public Collider2D collider => throw So.Assinatura; public Rigidbody2D rigidbody => throw So.Assinatura; public Transform transform => throw So.Assinatura; public static implicit operator bool(RaycastHit2D hit) => throw So.Assinatura; }
    public class Collision2D { public GameObject gameObject => throw So.Assinatura; public Collider2D collider => throw So.Assinatura; public Vector2 relativeVelocity => throw So.Assinatura; public int contactCount => throw So.Assinatura; public ContactPoint2D GetContact(int index) => throw So.Assinatura; }

    public static class Physics2D
    {
        public const int DefaultRaycastLayers = -5;
        public static Vector2 gravity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static RaycastHit2D Raycast(Vector2 origin, Vector2 direction, float distance = Mathf.Infinity, int layerMask = DefaultRaycastLayers) => throw So.Assinatura;
        public static RaycastHit2D BoxCast(Vector2 origin, Vector2 size, float angle, Vector2 direction, float distance = Mathf.Infinity, int layerMask = DefaultRaycastLayers) => throw So.Assinatura;
        public static Collider2D OverlapCircle(Vector2 point, float radius, int layerMask = DefaultRaycastLayers) => throw So.Assinatura;
        public static Collider2D OverlapBox(Vector2 point, Vector2 size, float angle, int layerMask = DefaultRaycastLayers) => throw So.Assinatura;
        public static int OverlapCircle(Vector2 point, float radius, ContactFilter2D contactFilter, List<Collider2D> results) => throw So.Assinatura;
    }
}
