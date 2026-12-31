// Navegação: UnityEngine.AI (na engine) e Unity.AI.Navigation (pacote). Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections.Generic;

namespace UnityEngine.AI
{
    public enum NavMeshPathStatus { PathComplete = 0, PathPartial = 1, PathInvalid = 2 }
    public enum ObstacleAvoidanceType { NoObstacleAvoidance = 0, LowQualityObstacleAvoidance = 1, MedQualityObstacleAvoidance = 2, GoodQualityObstacleAvoidance = 3, HighQualityObstacleAvoidance = 4 }
    public enum NavMeshCollectGeometry { RenderMeshes = 0, PhysicsColliders = 1 }
    public sealed class NavMeshData : Object { }
    public struct NavMeshHit { public Vector3 position { get => throw So.Assinatura; set => throw So.Assinatura; } public Vector3 normal { get => throw So.Assinatura; set => throw So.Assinatura; } public float distance { get => throw So.Assinatura; set => throw So.Assinatura; } public int mask { get => throw So.Assinatura; set => throw So.Assinatura; } public bool hit { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public sealed class NavMeshPath
    {
        public NavMeshPathStatus status => throw So.Assinatura;
        public Vector3[] corners => throw So.Assinatura;
        public int GetCornersNonAlloc(Vector3[] results) => throw So.Assinatura;
        public void ClearCorners() => throw So.Assinatura;
    }

    public static class NavMesh
    {
        public const int AllAreas = -1;
        public static float avoidancePredictionTime { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static int pathfindingIterationsPerFrame { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static bool SamplePosition(Vector3 sourcePosition, out NavMeshHit hit, float maxDistance, int areaMask) => throw So.Assinatura;
        public static bool CalculatePath(Vector3 sourcePosition, Vector3 targetPosition, int areaMask, NavMeshPath path) => throw So.Assinatura;
        public static int GetAreaFromName(string areaName) => throw So.Assinatura;
        [Obsolete("Use GetAreaFromName.")] public static int GetNavMeshLayerFromName(string layerName) => throw So.Assinatura;
    }

    public sealed class NavMeshAgent : Behaviour
    {
        public Vector3 destination { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float stoppingDistance { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 velocity { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 nextPosition { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 steeringTarget => throw So.Assinatura;
        public Vector3 desiredVelocity => throw So.Assinatura;
        public float remainingDistance => throw So.Assinatura;
        public float baseOffset { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isOnOffMeshLink => throw So.Assinatura;
        public bool autoTraverseOffMeshLink { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool autoBraking { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool autoRepath { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool hasPath => throw So.Assinatura;
        public bool pathPending => throw So.Assinatura;
        public bool isPathStale => throw So.Assinatura;
        public NavMeshPathStatus pathStatus => throw So.Assinatura;
        public bool isStopped { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int agentTypeID { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int areaMask { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float speed { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float angularSpeed { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float acceleration { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool updatePosition { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool updateRotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float radius { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float height { get => throw So.Assinatura; set => throw So.Assinatura; }
        public ObstacleAvoidanceType obstacleAvoidanceType { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int avoidancePriority { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool isOnNavMesh => throw So.Assinatura;
        public bool SetDestination(Vector3 target) => throw So.Assinatura;
        public void CompleteOffMeshLink() => throw So.Assinatura;
        public bool Warp(Vector3 newPosition) => throw So.Assinatura;
        public void Move(Vector3 offset) => throw So.Assinatura;
        public void ResetPath() => throw So.Assinatura;
        public bool CalculatePath(Vector3 targetPosition, NavMeshPath path) => throw So.Assinatura;
        public void SetAreaCost(int areaIndex, float areaCost) => throw So.Assinatura;
        public float GetAreaCost(int areaIndex) => throw So.Assinatura;
        [Obsolete("Use isStopped = true.")] public void Stop() => throw So.Assinatura;
        [Obsolete("Use isStopped = false.")] public void Resume() => throw So.Assinatura;
        [Obsolete("Use areaMask.")] public int walkableMask { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public sealed class NavMeshObstacle : Behaviour
    {
        public bool carving { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool carveOnlyStationary { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float carvingMoveThreshold { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float carvingTimeToStationary { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 center { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 size { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
}

namespace Unity.AI.Navigation
{
    using UnityEngine;
    using UnityEngine.AI;

    public enum CollectObjects { All = 0, Volume = 1, Children = 2, MarkedWithModifier = 3 }

    public class NavMeshSurface : MonoBehaviour
    {
        public static List<NavMeshSurface> activeSurfaces => throw So.Assinatura;
        public int agentTypeID { get => throw So.Assinatura; set => throw So.Assinatura; }
        public CollectObjects collectObjects { get => throw So.Assinatura; set => throw So.Assinatura; }
        public LayerMask layerMask { get => throw So.Assinatura; set => throw So.Assinatura; }
        public NavMeshCollectGeometry useGeometry { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int defaultArea { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool overrideVoxelSize { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float voxelSize { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool overrideTileSize { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int tileSize { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float minRegionArea { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool buildHeightMesh { get => throw So.Assinatura; set => throw So.Assinatura; }
        public NavMeshData navMeshData { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void BuildNavMesh() => throw So.Assinatura;
        public AsyncOperation UpdateNavMesh(NavMeshData data) => throw So.Assinatura;
    }

    public class NavMeshLink : MonoBehaviour
    {
        public Vector3 startPoint { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 endPoint { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float width { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool bidirectional { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool activated { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int area { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void UpdateLink() => throw So.Assinatura;
    }

    public class NavMeshModifier : MonoBehaviour
    {
        public bool overrideArea { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int area { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool ignoreFromBuild { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool applyToChildren { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
}
