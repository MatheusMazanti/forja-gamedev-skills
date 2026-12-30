// Assinaturas mínimas da Unity 6, escritas à mão a partir da documentação pública. Não há código da Unity aqui.
// Servem para uma coisa só: o compilador reclamar de nome inventado, parâmetro errado e API obsoleta. Nada disto roda como na engine:
//   - a matemática (Mathf, vetores, Quaternion) funciona, para a lógica poder ser testada;
//   - o resto lança So.Assinatura, porque só existe no editor.
// O que ficou obsoleto em qualquer versão de 6000.0 a 6000.7 está marcado com [Obsolete], e a bancada trata isso como erro.
// bancada/csharp/conferir_api.py confere na documentação oficial se cada membro existe.
using System;
using System.Collections;
using System.Collections.Generic;

namespace UnityEngine
{
    internal static class So { internal static Exception Assinatura => new NotSupportedException("só assinatura: isto roda apenas na Unity"); }

    public enum HideFlags { None = 0, HideInHierarchy = 1, DontSave = 52 }
    public enum Space { World, Self }
    public enum FindObjectsInactive { Exclude, Include }
    public enum SendMessageOptions { RequireReceiver, DontRequireReceiver }

    public struct EntityId { }

    public class Object
    {
        public string name { get => throw So.Assinatura; set => throw So.Assinatura; }
        public HideFlags hideFlags { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static implicit operator bool(Object o) => !(o is null);
        public static bool operator ==(Object a, Object b) => ReferenceEquals(a, b);
        public static bool operator !=(Object a, Object b) => !ReferenceEquals(a, b);
        public static void Destroy(Object obj) => throw So.Assinatura;
        public static void Destroy(Object obj, float t) => throw So.Assinatura;
        public static void DestroyImmediate(Object obj) => throw So.Assinatura;
        public static void DontDestroyOnLoad(Object target) => throw So.Assinatura;
        public static T Instantiate<T>(T original) where T : Object => throw So.Assinatura;
        public static T Instantiate<T>(T original, Transform parent) where T : Object => throw So.Assinatura;
        public static T Instantiate<T>(T original, Vector3 position, Quaternion rotation) where T : Object => throw So.Assinatura;
        public static T Instantiate<T>(T original, Vector3 position, Quaternion rotation, Transform parent) where T : Object => throw So.Assinatura;
        public static T FindAnyObjectByType<T>() where T : Object => throw So.Assinatura;
        public static T FindAnyObjectByType<T>(FindObjectsInactive findObjectsInactive) where T : Object => throw So.Assinatura;
        public EntityId GetEntityId() => throw So.Assinatura;
        [Obsolete("Obsoleto desde a 6000.4: use FindAnyObjectByType.")] public static T FindFirstObjectByType<T>() where T : Object => throw So.Assinatura;
        [Obsolete("Obsoleto: use FindAnyObjectByType.")] public static T FindObjectOfType<T>() where T : Object => throw So.Assinatura;
        [Obsolete("Obsoleto: use FindObjectsByType.")] public static T[] FindObjectsOfType<T>() where T : Object => throw So.Assinatura;
        [Obsolete("Erro de compilação desde a 6000.5: use GetEntityId.")] public int GetInstanceID() => throw So.Assinatura;
    }

    public class ScriptableObject : Object { public static T CreateInstance<T>() where T : ScriptableObject => throw So.Assinatura; }
    public class TextAsset : Object { public string text => throw So.Assinatura; public byte[] bytes => throw So.Assinatura; }

    public class Component : Object
    {
        public Transform transform => throw So.Assinatura;
        public GameObject gameObject => throw So.Assinatura;
        public string tag { get => throw So.Assinatura; set => throw So.Assinatura; }
        public T GetComponent<T>() => throw So.Assinatura;
        public bool TryGetComponent<T>(out T component) => throw So.Assinatura;
        public T GetComponentInParent<T>() => throw So.Assinatura;
        public T GetComponentInChildren<T>() => throw So.Assinatura;
        public T[] GetComponentsInChildren<T>() => throw So.Assinatura;
        public T[] GetComponentsInChildren<T>(bool includeInactive) => throw So.Assinatura;
        public bool CompareTag(string tag) => throw So.Assinatura;
        // Restos da Unity 4, que só saíram na 6000.5. Campo com um destes nomes dá o aviso CS0108 da 6000.0 à 6000.4 (UnityCsReference, Runtime/Export/Scripting/Component.deprecated.cs).
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component rigidbody => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component rigidbody2D => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component camera => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component light => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component animation => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component constantForce => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component renderer => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component audio => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component networkView => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component collider => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component collider2D => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component hingeJoint => throw So.Assinatura;
        [Obsolete("Saiu da Unity: use GetComponent.", true)] public Component particleSystem => throw So.Assinatura;
    }

    public class Behaviour : Component { public bool enabled { get => throw So.Assinatura; set => throw So.Assinatura; } public bool isActiveAndEnabled => throw So.Assinatura; }

    public class MonoBehaviour : Behaviour
    {
        public Coroutine StartCoroutine(IEnumerator routine) => throw So.Assinatura;
        public void StopCoroutine(Coroutine routine) => throw So.Assinatura;
        public void StopAllCoroutines() => throw So.Assinatura;
        public void Invoke(string methodName, float time) => throw So.Assinatura;
        public System.Threading.CancellationToken destroyCancellationToken => throw So.Assinatura;
    }

    public class YieldInstruction { }
    public sealed class Coroutine : YieldInstruction { }
    public sealed class WaitForSeconds : YieldInstruction { public WaitForSeconds(float seconds) { } }
    public sealed class WaitForFixedUpdate : YieldInstruction { }
    public sealed class WaitForEndOfFrame : YieldInstruction { }
    public abstract class CustomYieldInstruction : IEnumerator { public abstract bool keepWaiting { get; } public object Current => null; public bool MoveNext() => keepWaiting; public virtual void Reset() { } }
    public class WaitForSecondsRealtime : CustomYieldInstruction { public WaitForSecondsRealtime(float time) { } public override bool keepWaiting => throw So.Assinatura; }
    public sealed class WaitUntil : CustomYieldInstruction { public WaitUntil(Func<bool> predicate) { } public override bool keepWaiting => throw So.Assinatura; }

    public sealed class GameObject : Object
    {
        public GameObject() { }
        public GameObject(string name) { }
        public GameObject(string name, params Type[] components) { }
        public static GameObject[] FindGameObjectsWithTag(string tag) => throw So.Assinatura;
        public Transform transform => throw So.Assinatura;
        public int layer { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool activeSelf => throw So.Assinatura;
        public bool activeInHierarchy => throw So.Assinatura;
        public string tag { get => throw So.Assinatura; set => throw So.Assinatura; }
        public void SetActive(bool value) => throw So.Assinatura;
        public T AddComponent<T>() where T : Component => throw So.Assinatura;
        public T GetComponent<T>() => throw So.Assinatura;
        public T[] GetComponentsInChildren<T>() => throw So.Assinatura;
        public bool TryGetComponent<T>(out T component) => throw So.Assinatura;
        public T GetComponentInChildren<T>() => throw So.Assinatura;
        public bool CompareTag(string tag) => throw So.Assinatura;
    }

    public class Transform : Component, IEnumerable
    {
        public Vector3 position { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 localPosition { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Quaternion rotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Quaternion localRotation { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 eulerAngles { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 localEulerAngles { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 localScale { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 lossyScale => throw So.Assinatura;
        public Vector3 forward { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 right { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Vector3 up { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Transform parent { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Transform root => throw So.Assinatura;
        public int childCount => throw So.Assinatura;
        public Transform GetChild(int index) => throw So.Assinatura;
        public Transform Find(string n) => throw So.Assinatura;
        public void SetParent(Transform p) => throw So.Assinatura;
        public void SetParent(Transform parent, bool worldPositionStays) => throw So.Assinatura;
        public void SetPositionAndRotation(Vector3 position, Quaternion rotation) => throw So.Assinatura;
        public void SetLocalPositionAndRotation(Vector3 localPosition, Quaternion localRotation) => throw So.Assinatura;
        public void Translate(Vector3 translation, Space relativeTo = Space.Self) => throw So.Assinatura;
        public void Rotate(Vector3 axis, float angle, Space relativeTo = Space.Self) => throw So.Assinatura;
        public void LookAt(Vector3 worldPosition) => throw So.Assinatura;
        public Vector3 TransformPoint(Vector3 position) => throw So.Assinatura;
        public Vector3 InverseTransformPoint(Vector3 position) => throw So.Assinatura;
        public Vector3 TransformDirection(Vector3 direction) => throw So.Assinatura;
        public Vector3 InverseTransformDirection(Vector3 direction) => throw So.Assinatura;
        public IEnumerator GetEnumerator() => throw So.Assinatura;
    }

    public static class Time
    {
        public static float time => throw So.Assinatura;
        public static double timeAsDouble => throw So.Assinatura;
        public static float deltaTime => throw So.Assinatura;
        public static float unscaledDeltaTime => throw So.Assinatura;
        public static float unscaledTime => throw So.Assinatura;
        public static float realtimeSinceStartup => throw So.Assinatura;
        public static float fixedTime => throw So.Assinatura;
        public static float fixedDeltaTime { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static float timeScale { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static float maximumDeltaTime { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static int frameCount => throw So.Assinatura;
    }

    public static class Debug
    {
        public static void Log(object message) => throw So.Assinatura;
        public static void Log(object message, Object context) => throw So.Assinatura;
        public static void LogWarning(object message) => throw So.Assinatura;
        public static void LogWarning(object message, Object context) => throw So.Assinatura;
        public static void LogError(object message) => throw So.Assinatura;
        public static void LogError(object message, Object context) => throw So.Assinatura;
        public static void LogException(Exception exception) => throw So.Assinatura;
        public static void DrawLine(Vector3 start, Vector3 end, Color color, float duration = 0f) => throw So.Assinatura;
        public static void DrawRay(Vector3 start, Vector3 dir, Color color, float duration = 0f) => throw So.Assinatura;
    }

    public static class Application
    {
        public static string persistentDataPath => throw So.Assinatura;
        public static string streamingAssetsPath => throw So.Assinatura;
        public static string version => throw So.Assinatura;
        public static bool isPlaying => throw So.Assinatura;
        public static bool isBatchMode => throw So.Assinatura;
        public static int targetFrameRate { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static event Action quitting;
        public static event Action<bool> focusChanged;
        public static void Quit() => throw So.Assinatura;
        public static void Quit(int exitCode) => throw So.Assinatura;
    }

    public struct LayerMask
    {
        public int value { get; set; }
        public static implicit operator int(LayerMask m) => m.value;
        public static implicit operator LayerMask(int v) => new LayerMask { value = v };
        public static int GetMask(params string[] layerNames) => throw So.Assinatura;
        public static int NameToLayer(string layerName) => throw So.Assinatura;
    }

    [AttributeUsage(AttributeTargets.Field)] public sealed class SerializeField : Attribute { }
    [AttributeUsage(AttributeTargets.Field)] public sealed class SerializeReference : Attribute { }
    [AttributeUsage(AttributeTargets.Field)] public sealed class HideInInspector : Attribute { }
    [AttributeUsage(AttributeTargets.Field, AllowMultiple = true)] public sealed class HeaderAttribute : Attribute { public HeaderAttribute(string header) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class TooltipAttribute : Attribute { public TooltipAttribute(string tooltip) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class RangeAttribute : Attribute { public RangeAttribute(float min, float max) { } }
    [AttributeUsage(AttributeTargets.Field)] public sealed class MinAttribute : Attribute { public MinAttribute(float min) { } }
    [AttributeUsage(AttributeTargets.Class, AllowMultiple = true)] public sealed class RequireComponent : Attribute { public RequireComponent(Type requiredComponent) { } public RequireComponent(Type requiredComponent, Type requiredComponent2) { } }
    [AttributeUsage(AttributeTargets.Class)] public sealed class DisallowMultipleComponent : Attribute { }
    [AttributeUsage(AttributeTargets.Class)] public sealed class DefaultExecutionOrder : Attribute { public DefaultExecutionOrder(int order) { } }
    [AttributeUsage(AttributeTargets.Class)] public sealed class CreateAssetMenuAttribute : Attribute { public string menuName { get; set; } public string fileName { get; set; } public int order { get; set; } }
    [AttributeUsage(AttributeTargets.Method)] public sealed class ContextMenu : Attribute { public ContextMenu(string itemName) { } }
    public enum RuntimeInitializeLoadType { AfterSceneLoad, BeforeSceneLoad, AfterAssembliesLoaded, BeforeSplashScreen, SubsystemRegistration }
    [AttributeUsage(AttributeTargets.Method)] public sealed class RuntimeInitializeOnLoadMethodAttribute : Attribute { public RuntimeInitializeOnLoadMethodAttribute() { } public RuntimeInitializeOnLoadMethodAttribute(RuntimeInitializeLoadType loadType) { } }
}

namespace UnityEngine.SceneManagement
{
    public enum LoadSceneMode { Single, Additive }
    public struct Scene { public string name => throw So.Assinatura; public int buildIndex => throw So.Assinatura; public bool isLoaded => throw So.Assinatura; public GameObject[] GetRootGameObjects() => throw So.Assinatura; }
    public static class SceneUtility { public static string GetScenePathByBuildIndex(int buildIndex) => throw So.Assinatura; }
    public static class SceneManager
    {
        public static event UnityEngine.Events.UnityAction<Scene, LoadSceneMode> sceneLoaded;
        public static int sceneCountInBuildSettings => throw So.Assinatura;
        public static Scene GetActiveScene() => throw So.Assinatura;
        public static AsyncOperation LoadSceneAsync(int sceneBuildIndex) => throw So.Assinatura;
        public static void LoadScene(string sceneName) => throw So.Assinatura;
        public static void LoadScene(string sceneName, LoadSceneMode mode) => throw So.Assinatura;
        public static AsyncOperation LoadSceneAsync(string sceneName) => throw So.Assinatura;
        public static AsyncOperation LoadSceneAsync(string sceneName, LoadSceneMode mode) => throw So.Assinatura;
    }
}

namespace UnityEngine
{
    public class AsyncOperation : YieldInstruction { public bool isDone => throw So.Assinatura; public float progress => throw So.Assinatura; public bool allowSceneActivation { get => throw So.Assinatura; set => throw So.Assinatura; } public event Action<AsyncOperation> completed; }
}

namespace UnityEngine.Events
{
    public delegate void UnityAction();
    public delegate void UnityAction<T0>(T0 arg0);
    public delegate void UnityAction<T0, T1>(T0 arg0, T1 arg1);
    [Serializable] public class UnityEvent { public void AddListener(UnityAction call) => throw So.Assinatura; public void RemoveListener(UnityAction call) => throw So.Assinatura; public void Invoke() => throw So.Assinatura; }
    [Serializable] public class UnityEvent<T0> { public void AddListener(UnityAction<T0> call) => throw So.Assinatura; public void RemoveListener(UnityAction<T0> call) => throw So.Assinatura; public void Invoke(T0 arg0) => throw So.Assinatura; }
}
