// Pacote com.unity.localization: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Globalization;
using UnityEngine.ResourceManagement.AsyncOperations;

namespace UnityEngine.Localization
{
    public struct LocaleIdentifier { public string Code => throw So.Assinatura; public CultureInfo CultureInfo => throw So.Assinatura; }
    public class Locale : ScriptableObject { public LocaleIdentifier Identifier { get => throw So.Assinatura; set => throw So.Assinatura; } public string LocaleName { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public abstract class LocalizedReference { }
    [Serializable]
    public class LocalizedString : LocalizedReference
    {
        public delegate void ChangeHandler(string value);
        public event ChangeHandler StringChanged;
        public void Add(string name, SmartFormat.PersistentVariables.IVariable variable) => throw So.Assinatura;
        public bool ContainsKey(string name) => throw So.Assinatura;
    }
}

namespace UnityEngine.Localization.Pseudo { public class PseudoLocale : Locale { } }

namespace UnityEngine.Localization.SmartFormat.PersistentVariables
{
    public interface IVariable { }
    public class Variable<T> : IVariable { public T Value { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class IntVariable : Variable<int> { }
}

namespace UnityEngine.Localization.Settings
{
    public interface ILocalesProvider { List<Locale> Locales { get; } }
    public class LocalizationSettings : ScriptableObject
    {
        public static AsyncOperationHandle<LocalizationSettings> InitializationOperation => throw So.Assinatura;
        public static ILocalesProvider AvailableLocales { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static Locale SelectedLocale { get => throw So.Assinatura; set => throw So.Assinatura; }
        public static event Action<Locale> SelectedLocaleChanged;
    }
}

namespace UnityEngine.Localization.Tables
{
    public class SharedTableData : ScriptableObject
    {
        public class SharedTableEntry { public long Id => throw So.Assinatura; public string Key => throw So.Assinatura; }
        public List<SharedTableEntry> Entries { get => throw So.Assinatura; set => throw So.Assinatura; }
    }
    public class StringTableEntry { public string Value { get => throw So.Assinatura; set => throw So.Assinatura; } public bool IsSmart { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public abstract class LocalizationTable : ScriptableObject { public LocaleIdentifier LocaleIdentifier { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class StringTable : LocalizationTable { public StringTableEntry GetEntry(long keyId) => throw So.Assinatura; }
}

namespace UnityEditor.Localization
{
    public abstract class LocalizationTableCollection : UnityEngine.ScriptableObject { public UnityEngine.Localization.Tables.SharedTableData SharedData => throw UnityEngine.So.Assinatura; }
    public class StringTableCollection : LocalizationTableCollection { public ReadOnlyCollection<UnityEngine.Localization.Tables.StringTable> StringTables => throw UnityEngine.So.Assinatura; }
    public class LocalizationEditorSettings { public static ReadOnlyCollection<StringTableCollection> GetStringTableCollections() => throw UnityEngine.So.Assinatura; }
}
