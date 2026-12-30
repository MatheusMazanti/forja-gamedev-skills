// UnityEditor: só assinaturas. Ver a nota no começo de Nucleo.cs. Código que usa isto fica em um .asmdef só do Editor.
using System;
using UnityEngine;
using UnityEngine.SceneManagement;
using Object = UnityEngine.Object;

namespace UnityEditor
{
    [AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
    public sealed class MenuItem : Attribute { public MenuItem(string itemName) { } public MenuItem(string itemName, bool isValidateFunction) { } public MenuItem(string itemName, bool isValidateFunction, int priority) { } }

    public static class AssetDatabase
    {
        public static T LoadAssetAtPath<T>(string assetPath) where T : Object => throw So.Assinatura;
        public static string GUIDToAssetPath(string guid) => throw So.Assinatura;
        public static string GetAssetPath(Object assetObject) => throw So.Assinatura;
        public static string[] FindAssets(string filter) => throw So.Assinatura;
        public static string[] FindAssets(string filter, string[] searchInFolders) => throw So.Assinatura;
        public static bool IsValidFolder(string path) => throw So.Assinatura;
        public static string CreateFolder(string parentFolder, string newFolderName) => throw So.Assinatura;
        public static void CreateAsset(Object asset, string path) => throw So.Assinatura;
        public static void SaveAssets() => throw So.Assinatura;
        public static void Refresh() => throw So.Assinatura;
    }

    public static class PrefabUtility
    {
        public static Object InstantiatePrefab(Object assetComponentOrGameObject) => throw So.Assinatura;
        public static Object InstantiatePrefab(Object assetComponentOrGameObject, Transform parent) => throw So.Assinatura;
        public static void RecordPrefabInstancePropertyModifications(Object targetObject) => throw So.Assinatura;
        public static GameObject SaveAsPrefabAsset(GameObject instanceRoot, string assetPath) => throw So.Assinatura;
        public static GameObject SaveAsPrefabAsset(GameObject instanceRoot, string assetPath, out bool success) => throw So.Assinatura;
    }

    public static class Selection { public static Object activeObject { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public class SerializedObject
    {
        public SerializedObject(Object obj) { }
        public SerializedProperty FindProperty(string propertyPath) => throw So.Assinatura;
        public void Update() => throw So.Assinatura;
        public bool ApplyModifiedProperties() => throw So.Assinatura;
        public bool ApplyModifiedPropertiesWithoutUndo() => throw So.Assinatura;
    }

    public class SerializedProperty
    {
        public int intValue { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float floatValue { get => throw So.Assinatura; set => throw So.Assinatura; }
        public bool boolValue { get => throw So.Assinatura; set => throw So.Assinatura; }
        public string stringValue { get => throw So.Assinatura; set => throw So.Assinatura; }
        public Object objectReferenceValue { get => throw So.Assinatura; set => throw So.Assinatura; }
    }

    public static class EditorApplication { public static bool isPlaying { get => throw So.Assinatura; set => throw So.Assinatura; } public static void Exit(int returnValue) => throw So.Assinatura; }

    public class EditorBuildSettingsScene { public EditorBuildSettingsScene(string path, bool enabled) { } public string path { get => throw So.Assinatura; set => throw So.Assinatura; } public bool enabled { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public static class EditorBuildSettings { public static EditorBuildSettingsScene[] scenes { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public static class EditorUserBuildSettings { public static BuildTarget activeBuildTarget => throw So.Assinatura; }

    public enum BuildTarget { StandaloneOSX = 2, StandaloneWindows = 5, iOS = 9, Android = 13, StandaloneWindows64 = 19, WebGL = 20, StandaloneLinux64 = 24 }
    [Flags] public enum BuildOptions { None = 0, Development = 1, CleanBuildCache = 128, StrictMode = 2097152, DetailedBuildReport = 536870912 }
    public struct BuildPlayerOptions { public string[] scenes { get; set; } public string locationPathName { get; set; } public BuildTarget target { get; set; } public BuildOptions options { get; set; } }
    public static class BuildPipeline { public static Build.Reporting.BuildReport BuildPlayer(BuildPlayerOptions buildPlayerOptions) => throw So.Assinatura; }
}

namespace UnityEditor.Build.Reporting
{
    public enum BuildResult { Unknown, Succeeded, Failed, Cancelled }
    [Flags] public enum BuildType { Player = 1, AssetBundle = 2 } // na 6000.7 há também ContentDirectory
    public struct BuildSummary
    {
        public BuildResult result => throw So.Assinatura;
        public BuildType buildType => throw So.Assinatura;
        public ulong totalSize => throw So.Assinatura;
        public TimeSpan totalTime => throw So.Assinatura;
        public int totalErrors => throw So.Assinatura;
        public int totalWarnings => throw So.Assinatura;
        public string outputPath => throw So.Assinatura;
        public BuildTarget platform => throw So.Assinatura;
    }
    public sealed class BuildReport : Object { public BuildSummary summary => throw So.Assinatura; public PackedAssets[] packedAssets => throw So.Assinatura; public BuildFile[] GetFiles() => throw So.Assinatura; public string SummarizeErrors() => throw So.Assinatura; public static BuildReport GetLatestReport() => throw So.Assinatura; }
    public struct BuildFile { public string path => throw So.Assinatura; public string role => throw So.Assinatura; public ulong size => throw So.Assinatura; }
    public sealed class PackedAssets : Object { public PackedAssetInfo[] contents => throw So.Assinatura; public string shortPath => throw So.Assinatura; }
    public struct PackedAssetInfo { public ulong packedSize => throw So.Assinatura; public string sourceAssetPath => throw So.Assinatura; public Type type => throw So.Assinatura; }
}

namespace UnityEditor.SceneManagement
{
    public enum NewSceneSetup { EmptyScene, DefaultGameObjects }
    public enum NewSceneMode { Single, Additive }
    public static class EditorSceneManager
    {
        public static Scene NewScene(NewSceneSetup setup, NewSceneMode mode) => throw So.Assinatura;
        public static bool SaveScene(Scene scene, string dstScenePath) => throw So.Assinatura;
        public static bool SaveCurrentModifiedScenesIfUserWantsTo() => throw So.Assinatura;
    }
}
