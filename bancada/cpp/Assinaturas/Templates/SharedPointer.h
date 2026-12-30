#pragma once
// Na engine, CoreMinimal.h já o traz.
#include <memory>
#include <utility>
template <class T> class TSharedPtr // doc: Runtime/Core/TSharedPtr
{
public:
    TSharedPtr() = default;
    explicit TSharedPtr(T* p) : Forja_P(p) {}
    T* Get() const { return Forja_P.get(); }
    bool IsValid() const { return Forja_P != nullptr; }
    T* operator->() const { return Forja_P.get(); }
    void Reset() { Forja_P.reset(); }
private:
    std::shared_ptr<T> Forja_P;
};
