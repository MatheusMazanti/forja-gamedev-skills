// UI Toolkit, uGUI, tela, cursor e preferências: só assinaturas. Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections;
using System.Collections.Generic;

namespace UnityEngine
{
    public enum DeviceType { Unknown, Handheld, Console, Desktop }
    public static class SystemInfo { public static DeviceType deviceType => throw So.Assinatura; }

    public static class PlayerPrefs
    {
        public static float GetFloat(string key, float defaultValue) => throw So.Assinatura;
        public static void SetFloat(string key, float value) => throw So.Assinatura;
        public static string GetString(string key, string defaultValue) => throw So.Assinatura;
        public static void SetString(string key, string value) => throw So.Assinatura;
        public static void Save() => throw So.Assinatura;
    }

    public sealed class Canvas : Behaviour { }
}

namespace UnityEngine.UI
{
    public abstract class Graphic : MonoBehaviour { public virtual Color color { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class Image : Graphic { public float fillAmount { get => throw So.Assinatura; set => throw So.Assinatura; } }
}

namespace UnityEngine.UIElements
{
    public enum DisplayStyle { Flex, None }
    public enum PanelScaleMode { ConstantPixelSize, ConstantPhysicalSize, ScaleWithScreenSize }
    public enum SelectionType { None, Single, Multiple }
    public enum LanguageDirection { Inherit, LTR, RTL }

    public struct StyleEnum<T> where T : struct, IConvertible { public static implicit operator StyleEnum<T>(T v) => throw So.Assinatura; }
    public struct StyleLength { public static implicit operator StyleLength(float v) => throw So.Assinatura; }
    public interface IStyle
    {
        StyleEnum<DisplayStyle> display { get; set; }
        StyleLength paddingLeft { get; set; }
        StyleLength paddingTop { get; set; }
        StyleLength paddingRight { get; set; }
        StyleLength paddingBottom { get; set; }
    }

    public interface IEventHandler { }
    public abstract class EventBase { public IEventHandler target { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public abstract class EventBase<T> : EventBase where T : EventBase<T>, new() { }
    public class ChangeEvent<T> : EventBase<ChangeEvent<T>> { public T newValue => throw So.Assinatura; }
    public abstract class FocusEventBase<T> : EventBase<T> where T : FocusEventBase<T>, new() { }
    public class FocusInEvent : FocusEventBase<FocusInEvent> { }
    public abstract class PointerEventBase<T> : EventBase<T> where T : PointerEventBase<T>, new() { }
    public sealed class PointerMoveEvent : PointerEventBase<PointerMoveEvent> { }
    public delegate void EventCallback<in TEventType>(TEventType evt);
    public abstract class CallbackEventHandler : IEventHandler { public void RegisterCallback<TEventType>(EventCallback<TEventType> callback) where TEventType : EventBase<TEventType>, new() => throw So.Assinatura; }

    public class FocusController { public Focusable focusedElement => throw So.Assinatura; }
    public abstract class Focusable : CallbackEventHandler
    {
        public virtual bool canGrabFocus => throw So.Assinatura;
        public virtual FocusController focusController => throw So.Assinatura;
        public virtual void Focus() => throw So.Assinatura;
        public virtual void Blur() => throw So.Assinatura;
    }

    public interface IVisualElementScheduledItem { IVisualElementScheduledItem Every(long intervalMs); IVisualElementScheduledItem StartingIn(long delayMs); }
    public interface IVisualElementScheduler { IVisualElementScheduledItem Execute(Action updateEvent); }

    public class VisualElement : Focusable
    {
        public string name { get => throw So.Assinatura; set => throw So.Assinatura; }
        public IStyle style => throw So.Assinatura;
        public LanguageDirection languageDirection { get => throw So.Assinatura; set => throw So.Assinatura; }
        public IVisualElementScheduler schedule => throw So.Assinatura;
        public void Add(VisualElement child) => throw So.Assinatura;
        public void RemoveFromHierarchy() => throw So.Assinatura;
        public bool Contains(VisualElement child) => throw So.Assinatura;
        public void SetEnabled(bool value) => throw So.Assinatura;
        public void AddToClassList(string className) => throw So.Assinatura;
        public void EnableInClassList(string className, bool enable) => throw So.Assinatura;
        public bool ClassListContains(string cls) => throw So.Assinatura;
        public int childCount => throw So.Assinatura;
        public virtual VisualElement contentContainer => throw So.Assinatura;
        public T GetFirstOfType<T>() where T : class => throw So.Assinatura;
        public T GetFirstAncestorOfType<T>() where T : class => throw So.Assinatura;
    }
    public class TextElement : VisualElement { public virtual string text { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class Label : TextElement { public Label() { } public Label(string text) { } }
    public class Button : TextElement { public Button() { } public Button(Action clickEvent) { } public event Action clicked; }

    public struct UQueryBuilder<T> where T : VisualElement { public List<T> ToList() => throw So.Assinatura; }
    public static class UQueryExtensions
    {
        public static T Q<T>(this VisualElement e, string name = null, string className = null) where T : VisualElement => throw So.Assinatura;
        public static VisualElement Q(this VisualElement e, string name = null, string className = null) => throw So.Assinatura;
        public static UQueryBuilder<T> Query<T>(this VisualElement e, string name = null, string className = null) where T : VisualElement => throw So.Assinatura;
    }

    public interface INotifyValueChanged<T> { T value { get; set; } }
    public static class INotifyValueChangedExtensions { public static bool RegisterValueChangedCallback<T>(this INotifyValueChanged<T> control, EventCallback<ChangeEvent<T>> callback) => throw So.Assinatura; }
    public abstract class BaseField<T> : VisualElement, INotifyValueChanged<T> { public virtual T value { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public abstract class BaseSlider<T> : BaseField<T> where T : IComparable<T> { public T lowValue { get => throw So.Assinatura; set => throw So.Assinatura; } public T highValue { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public class Slider : BaseSlider<float> { }
    public abstract class BaseBoolField : BaseField<bool> { }
    public class Toggle : BaseBoolField { }
    public class ScrollView : VisualElement { public void ScrollTo(VisualElement child) => throw So.Assinatura; }

    public abstract class BaseVerticalCollectionView : VisualElement
    {
        public IList itemsSource { get => throw So.Assinatura; set => throw So.Assinatura; }
        public float fixedItemHeight { get => throw So.Assinatura; set => throw So.Assinatura; }
        public SelectionType selectionType { get => throw So.Assinatura; set => throw So.Assinatura; }
        public int selectedIndex { get => throw So.Assinatura; set => throw So.Assinatura; }
        public event Action<IEnumerable<object>> itemsChosen;
        public void SetSelection(int index) => throw So.Assinatura;
        public void ScrollToItem(int index) => throw So.Assinatura;
        public void RefreshItems() => throw So.Assinatura;
    }
    public abstract class BaseListView : BaseVerticalCollectionView { }
    public class ListView : BaseListView { public Func<VisualElement> makeItem { get => throw So.Assinatura; set => throw So.Assinatura; } public Action<VisualElement, int> bindItem { get => throw So.Assinatura; set => throw So.Assinatura; } }

    public class PanelSettings : ScriptableObject { public PanelScaleMode scaleMode { get => throw So.Assinatura; set => throw So.Assinatura; } public float scale { get => throw So.Assinatura; set => throw So.Assinatura; } }
    public sealed class UIDocument : MonoBehaviour { public VisualElement rootVisualElement => throw So.Assinatura; public PanelSettings panelSettings { get => throw So.Assinatura; set => throw So.Assinatura; } }
}
