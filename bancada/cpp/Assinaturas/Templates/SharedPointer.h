#pragma once
// Na engine, CoreMinimal.h já o traz.
#include <memory>
#include <utility>
template <class T> class TSharedRef // doc: Runtime/Core/TSharedRef
{
public:
    explicit TSharedRef(std::shared_ptr<T> p) : Forja_P(std::move(p)) {}
    T& Get() const { return *Forja_P; }
    T* operator->() const { return Forja_P.get(); }
    std::shared_ptr<T> Forja_P;
};
template <class T, class... A> TSharedRef<T> MakeShared(A&&... Args) { return TSharedRef<T>(std::make_shared<T>(std::forward<A>(Args)...)); }
template <class T> class TSharedPtr // doc: Runtime/Core/TSharedPtr
{
public:
    TSharedPtr() = default;
    explicit TSharedPtr(T* p) : Forja_P(p) {}
    TSharedPtr(const TSharedRef<T>& R) : Forja_P(R.Forja_P) {}
    TSharedRef<T> ToSharedRef() const { return TSharedRef<T>(Forja_P); }
    T* Get() const { return Forja_P.get(); }
    bool IsValid() const { return Forja_P != nullptr; }
    T* operator->() const { return Forja_P.get(); }
    void Reset() { Forja_P.reset(); }
private:
    std::shared_ptr<T> Forja_P;
};
