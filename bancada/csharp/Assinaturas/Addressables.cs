// Pacote com.unity.addressables: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Threading.Tasks;
using UnityEngine.AddressableAssets.ResourceLocators;
using UnityEngine.ResourceManagement.AsyncOperations;
using UnityEngine.ResourceManagement.ResourceProviders;
using UnityEngine.SceneManagement;

namespace UnityEngine.ResourceManagement.AsyncOperations
{
    public enum AsyncOperationStatus { None, Succeeded, Failed }
    public struct DownloadStatus { public long TotalBytes; public long DownloadedBytes; public bool IsDone; public float Percent => throw So.Assinatura; }

    public struct AsyncOperationHandle : IEnumerator
    {
        public bool IsDone => throw So.Assinatura;
        public float PercentComplete => throw So.Assinatura;
        public AsyncOperationStatus Status => throw So.Assinatura;
        public Exception OperationException => throw So.Assinatura;
        public bool IsValid() => throw So.Assinatura;
        public void Release() => throw So.Assinatura;
        public DownloadStatus GetDownloadStatus() => throw So.Assinatura;
        object IEnumerator.Current => null;
        bool IEnumerator.MoveNext() => throw So.Assinatura;
        void IEnumerator.Reset() { }
    }

    public struct AsyncOperationHandle<TObject> : IEnumerator
    {
        public bool IsDone => throw So.Assinatura;
        public float PercentComplete => throw So.Assinatura;
        public AsyncOperationStatus Status => throw So.Assinatura;
        public Exception OperationException => throw So.Assinatura;
        public TObject Result => throw So.Assinatura;
        public Task<TObject> Task => throw So.Assinatura;
        public event Action<AsyncOperationHandle<TObject>> Completed { add => throw So.Assinatura; remove => throw So.Assinatura; }
        public bool IsValid() => throw So.Assinatura;
        public void Release() => throw So.Assinatura;
        public DownloadStatus GetDownloadStatus() => throw So.Assinatura;
        public static implicit operator AsyncOperationHandle(AsyncOperationHandle<TObject> obj) => throw So.Assinatura;
        object IEnumerator.Current => null;
        bool IEnumerator.MoveNext() => throw So.Assinatura;
        void IEnumerator.Reset() { }
    }
}

namespace UnityEngine.ResourceManagement.ResourceProviders
{
    public struct SceneInstance { public Scene Scene => throw So.Assinatura; public AsyncOperation ActivateAsync() => throw So.Assinatura; }
}

namespace UnityEngine.AddressableAssets.ResourceLocators { public interface IResourceLocator { string LocatorId { get; } } }

namespace UnityEngine.AddressableAssets
{
    [Serializable] public class AssetReference { public virtual object RuntimeKey => throw So.Assinatura; public virtual string AssetGUID => throw So.Assinatura; public virtual bool RuntimeKeyIsValid() => throw So.Assinatura; }
    [Serializable] public class AssetReferenceT<TObject> : AssetReference where TObject : Object { }
    [Serializable] public class AssetReferenceGameObject : AssetReferenceT<GameObject> { }

    public static class Addressables
    {
        public static AsyncOperationHandle<TObject> LoadAssetAsync<TObject>(object key) => throw So.Assinatura;
        public static AsyncOperationHandle<SceneInstance> LoadSceneAsync(object key, LoadSceneMode loadMode = LoadSceneMode.Single, bool activateOnLoad = true, int priority = 100) => throw So.Assinatura;
        public static AsyncOperationHandle<SceneInstance> UnloadSceneAsync(AsyncOperationHandle<SceneInstance> handle, bool autoReleaseHandle = true) => throw So.Assinatura;
        public static AsyncOperationHandle<List<string>> CheckForCatalogUpdates(bool autoReleaseHandle = true) => throw So.Assinatura;
        public static AsyncOperationHandle<List<IResourceLocator>> UpdateCatalogs(IEnumerable<string> catalogs = null, bool autoReleaseHandle = true) => throw So.Assinatura;
        public static AsyncOperationHandle<long> GetDownloadSizeAsync(object key) => throw So.Assinatura;
        public static AsyncOperationHandle DownloadDependenciesAsync(object key, bool autoReleaseHandle = false) => throw So.Assinatura;
        public static void Release<TObject>(AsyncOperationHandle<TObject> handle) => throw So.Assinatura;
        public static void Release(AsyncOperationHandle handle) => throw So.Assinatura;
    }
}
