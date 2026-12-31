// A matemática da Unity que a lógica dos jogos usa. Esta parte funciona, para poder ser testada fora do editor.
// Convenções da Unity: eixo Y para cima, mão esquerda, ângulos em graus. Escrita à mão; só cobre o que as skills usam.
using System;

namespace UnityEngine
{
    public struct Mathf
    {
        public const float PI = (float)Math.PI, Infinity = float.PositiveInfinity, NegativeInfinity = float.NegativeInfinity, Deg2Rad = PI / 180f, Rad2Deg = 180f / PI;
        public static readonly float Epsilon = float.Epsilon;
        public static float Sin(float f) => (float)Math.Sin(f);
        public static float Cos(float f) => (float)Math.Cos(f);
        public static float Tan(float f) => (float)Math.Tan(f);
        public static float Asin(float f) => (float)Math.Asin(f);
        public static float Acos(float f) => (float)Math.Acos(f);
        public static float Atan(float f) => (float)Math.Atan(f);
        public static float Atan2(float y, float x) => (float)Math.Atan2(y, x);
        public static float Sqrt(float f) => (float)Math.Sqrt(f);
        public static float Abs(float f) => Math.Abs(f);
        public static int Abs(int value) => Math.Abs(value);
        public static float Min(float a, float b) => a < b ? a : b;
        public static int Min(int a, int b) => a < b ? a : b;
        public static float Max(float a, float b) => a > b ? a : b;
        public static int Max(int a, int b) => a > b ? a : b;
        public static float Pow(float f, float p) => (float)Math.Pow(f, p);
        public static float Exp(float power) => (float)Math.Exp(power);
        public static float Log(float f) => (float)Math.Log(f);
        public static float Log10(float f) => (float)Math.Log10(f);
        public static float Floor(float f) => (float)Math.Floor(f);
        public static float Ceil(float f) => (float)Math.Ceiling(f);
        public static float Round(float f) => (float)Math.Round(f);
        public static int FloorToInt(float f) => (int)Math.Floor(f);
        public static int CeilToInt(float f) => (int)Math.Ceiling(f);
        public static int RoundToInt(float f) => (int)Math.Round(f);
        public static float Sign(float f) => f >= 0f ? 1f : -1f; // na Unity, Sign(0) é 1
        public static float Clamp(float value, float min, float max) => value < min ? min : value > max ? max : value;
        public static int Clamp(int value, int min, int max) => value < min ? min : value > max ? max : value;
        public static float Clamp01(float value) => Clamp(value, 0f, 1f);
        public static float Lerp(float a, float b, float t) => a + (b - a) * Clamp01(t);
        public static float LerpUnclamped(float a, float b, float t) => a + (b - a) * t;
        public static float InverseLerp(float a, float b, float value) => a == b ? 0f : Clamp01((value - a) / (b - a));
        public static float SmoothStep(float from, float to, float t) { t = Clamp01(t); t = t * t * (3f - 2f * t); return to * t + from * (1f - t); }
        public static float MoveTowards(float current, float target, float maxDelta) => Abs(target - current) <= maxDelta ? target : current + Sign(target - current) * maxDelta;
        public static float Repeat(float t, float length) => Clamp(t - Floor(t / length) * length, 0f, length);
        public static float PingPong(float t, float length) { t = Repeat(t, length * 2f); return length - Abs(t - length); }
        public static float DeltaAngle(float current, float target) { float d = Repeat(target - current, 360f); return d > 180f ? d - 360f : d; }
        public static float MoveTowardsAngle(float current, float target, float maxDelta) { float d = DeltaAngle(current, target); return -maxDelta < d && d < maxDelta ? target : MoveTowards(current, current + d, maxDelta); }
        public static float LerpAngle(float a, float b, float t) => a + DeltaAngle(a, b) * Clamp01(t);
        public static bool Approximately(float a, float b) => Abs(b - a) < Max(1e-6f * Max(Abs(a), Abs(b)), Epsilon * 8f);
        /// Mola criticamente amortecida: chega sem passar do alvo.
        public static float SmoothDamp(float current, float target, ref float currentVelocity, float smoothTime, float maxSpeed, float deltaTime)
        {
            smoothTime = Max(0.0001f, smoothTime);
            float w = 2f / smoothTime, x = w * deltaTime, exp = 1f / (1f + x + 0.48f * x * x + 0.235f * x * x * x);
            float limite = maxSpeed * smoothTime, d = Clamp(current - target, -limite, limite), alvo = current - d;
            float temp = (currentVelocity + w * d) * deltaTime;
            currentVelocity = (currentVelocity - w * temp) * exp;
            float saida = alvo + (d + temp) * exp;
            if (target - current > 0f == saida > target) { saida = target; currentVelocity = deltaTime > 0f ? (saida - target) / deltaTime : 0f; }
            return saida;
        }
        public static float SmoothDamp(float current, float target, ref float currentVelocity, float smoothTime) => throw So.Assinatura; // usa Time.deltaTime
        public static float PerlinNoise(float x, float y) => throw So.Assinatura;
    }

    [Serializable]
    public struct Vector2 : IEquatable<Vector2>
    {
        public float x, y;
        public Vector2(float x, float y) { this.x = x; this.y = y; }
        public static Vector2 zero => new Vector2(0f, 0f);
        public static Vector2 one => new Vector2(1f, 1f);
        public static Vector2 up => new Vector2(0f, 1f);
        public static Vector2 down => new Vector2(0f, -1f);
        public static Vector2 left => new Vector2(-1f, 0f);
        public static Vector2 right => new Vector2(1f, 0f);
        public float sqrMagnitude => x * x + y * y;
        public float magnitude => Mathf.Sqrt(sqrMagnitude);
        public Vector2 normalized => magnitude > 1e-5f ? this / magnitude : zero;
        public static Vector2 operator +(Vector2 a, Vector2 b) => new Vector2(a.x + b.x, a.y + b.y);
        public static Vector2 operator -(Vector2 a, Vector2 b) => new Vector2(a.x - b.x, a.y - b.y);
        public static Vector2 operator -(Vector2 a) => new Vector2(-a.x, -a.y);
        public static Vector2 operator *(Vector2 a, float d) => new Vector2(a.x * d, a.y * d);
        public static Vector2 operator *(float d, Vector2 a) => a * d;
        public static Vector2 operator /(Vector2 a, float d) => new Vector2(a.x / d, a.y / d);
        public static bool operator ==(Vector2 a, Vector2 b) => (a - b).sqrMagnitude < 9.99999944e-11f;
        public static bool operator !=(Vector2 a, Vector2 b) => !(a == b);
        public static implicit operator Vector2(Vector3 v) => new Vector2(v.x, v.y);
        public static implicit operator Vector3(Vector2 v) => new Vector3(v.x, v.y, 0f);
        public static float Dot(Vector2 lhs, Vector2 rhs) => lhs.x * rhs.x + lhs.y * rhs.y;
        public static float Distance(Vector2 a, Vector2 b) => (a - b).magnitude;
        public static float Angle(Vector2 from, Vector2 to) { float d = Mathf.Sqrt(from.sqrMagnitude * to.sqrMagnitude); return d < 1e-15f ? 0f : Mathf.Acos(Mathf.Clamp(Dot(from, to) / d, -1f, 1f)) * Mathf.Rad2Deg; }
        public static float SignedAngle(Vector2 from, Vector2 to) => Angle(from, to) * Mathf.Sign(from.x * to.y - from.y * to.x);
        public static Vector2 Lerp(Vector2 a, Vector2 b, float t) => a + (b - a) * Mathf.Clamp01(t);
        public static Vector2 MoveTowards(Vector2 current, Vector2 target, float maxDistanceDelta) { Vector2 d = target - current; float m = d.magnitude; return m <= maxDistanceDelta || m == 0f ? target : current + d / m * maxDistanceDelta; }
        public static Vector2 ClampMagnitude(Vector2 vector, float maxLength) => vector.sqrMagnitude > maxLength * maxLength ? vector.normalized * maxLength : vector;
        public static Vector2 Perpendicular(Vector2 inDirection) => new Vector2(-inDirection.y, inDirection.x);
        public bool Equals(Vector2 other) => x == other.x && y == other.y;
        public override bool Equals(object other) => other is Vector2 v && Equals(v);
        public override int GetHashCode() => (x, y).GetHashCode();
        public override string ToString() => $"({x:F2}, {y:F2})";
    }

    [Serializable]
    public struct Vector3 : IEquatable<Vector3>
    {
        public float x, y, z;
        public Vector3(float x, float y, float z) { this.x = x; this.y = y; this.z = z; }
        public Vector3(float x, float y) { this.x = x; this.y = y; z = 0f; }
        public static Vector3 zero => new Vector3(0f, 0f, 0f);
        public static Vector3 one => new Vector3(1f, 1f, 1f);
        public static Vector3 up => new Vector3(0f, 1f, 0f);
        public static Vector3 down => new Vector3(0f, -1f, 0f);
        public static Vector3 left => new Vector3(-1f, 0f, 0f);
        public static Vector3 right => new Vector3(1f, 0f, 0f);
        public static Vector3 forward => new Vector3(0f, 0f, 1f);
        public static Vector3 back => new Vector3(0f, 0f, -1f);
        public float sqrMagnitude => x * x + y * y + z * z;
        public float magnitude => Mathf.Sqrt(sqrMagnitude);
        public Vector3 normalized => magnitude > 1e-5f ? this / magnitude : zero;
        public static Vector3 operator +(Vector3 a, Vector3 b) => new Vector3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static Vector3 operator -(Vector3 a, Vector3 b) => new Vector3(a.x - b.x, a.y - b.y, a.z - b.z);
        public static Vector3 operator -(Vector3 a) => new Vector3(-a.x, -a.y, -a.z);
        public static Vector3 operator *(Vector3 a, float d) => new Vector3(a.x * d, a.y * d, a.z * d);
        public static Vector3 operator *(float d, Vector3 a) => a * d;
        public static Vector3 operator /(Vector3 a, float d) => new Vector3(a.x / d, a.y / d, a.z / d);
        public static bool operator ==(Vector3 a, Vector3 b) => (a - b).sqrMagnitude < 9.99999944e-11f;
        public static bool operator !=(Vector3 a, Vector3 b) => !(a == b);
        public static float Dot(Vector3 lhs, Vector3 rhs) => lhs.x * rhs.x + lhs.y * rhs.y + lhs.z * rhs.z;
        public static Vector3 Cross(Vector3 lhs, Vector3 rhs) => new Vector3(lhs.y * rhs.z - lhs.z * rhs.y, lhs.z * rhs.x - lhs.x * rhs.z, lhs.x * rhs.y - lhs.y * rhs.x);
        public static float Distance(Vector3 a, Vector3 b) => (a - b).magnitude;
        public static float Angle(Vector3 from, Vector3 to) { float d = Mathf.Sqrt(from.sqrMagnitude * to.sqrMagnitude); return d < 1e-15f ? 0f : Mathf.Acos(Mathf.Clamp(Dot(from, to) / d, -1f, 1f)) * Mathf.Rad2Deg; }
        public static float SignedAngle(Vector3 from, Vector3 to, Vector3 axis) => Angle(from, to) * Mathf.Sign(Dot(axis, Cross(from, to)));
        public static Vector3 Project(Vector3 vector, Vector3 onNormal) { float q = Dot(onNormal, onNormal); return q < 1e-15f ? zero : onNormal * (Dot(vector, onNormal) / q); }
        public static Vector3 ProjectOnPlane(Vector3 vector, Vector3 planeNormal) => vector - Project(vector, planeNormal);
        public static Vector3 Scale(Vector3 a, Vector3 b) => new Vector3(a.x * b.x, a.y * b.y, a.z * b.z);
        public static Vector3 Lerp(Vector3 a, Vector3 b, float t) => a + (b - a) * Mathf.Clamp01(t);
        public static Vector3 LerpUnclamped(Vector3 a, Vector3 b, float t) => a + (b - a) * t;
        public static Vector3 MoveTowards(Vector3 current, Vector3 target, float maxDistanceDelta) { Vector3 d = target - current; float m = d.magnitude; return m <= maxDistanceDelta || m == 0f ? target : current + d / m * maxDistanceDelta; }
        public static Vector3 ClampMagnitude(Vector3 vector, float maxLength) => vector.sqrMagnitude > maxLength * maxLength ? vector.normalized * maxLength : vector;
        public static Vector3 SmoothDamp(Vector3 current, Vector3 target, ref Vector3 currentVelocity, float smoothTime, float maxSpeed, float deltaTime)
        {
            Vector3 s = default;
            s.x = Mathf.SmoothDamp(current.x, target.x, ref currentVelocity.x, smoothTime, maxSpeed, deltaTime);
            s.y = Mathf.SmoothDamp(current.y, target.y, ref currentVelocity.y, smoothTime, maxSpeed, deltaTime);
            s.z = Mathf.SmoothDamp(current.z, target.z, ref currentVelocity.z, smoothTime, maxSpeed, deltaTime);
            return s;
        }
        public static Vector3 SmoothDamp(Vector3 current, Vector3 target, ref Vector3 currentVelocity, float smoothTime) => throw So.Assinatura; // usa Time.deltaTime
        public bool Equals(Vector3 other) => x == other.x && y == other.y && z == other.z;
        public override bool Equals(object other) => other is Vector3 v && Equals(v);
        public override int GetHashCode() => (x, y, z).GetHashCode();
        public override string ToString() => $"({x:F2}, {y:F2}, {z:F2})";
    }

    [Serializable] public struct Vector2Int : IEquatable<Vector2Int> { public int x { get; set; } public int y { get; set; } public Vector2Int(int x, int y) { this.x = x; this.y = y; } public bool Equals(Vector2Int o) => x == o.x && y == o.y; public override bool Equals(object o) => o is Vector2Int v && Equals(v); public override int GetHashCode() => (x, y).GetHashCode(); public static Vector2Int operator +(Vector2Int a, Vector2Int b) => new Vector2Int(a.x + b.x, a.y + b.y); }

    [Serializable]
    public struct Quaternion : IEquatable<Quaternion>
    {
        public float x, y, z, w;
        public Quaternion(float x, float y, float z, float w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public static Quaternion identity => new Quaternion(0f, 0f, 0f, 1f);
        public static float Dot(Quaternion a, Quaternion b) => a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
        public static float Angle(Quaternion a, Quaternion b) { float d = Mathf.Min(Mathf.Abs(Dot(a, b)), 1f); return d > 1f - 1e-6f ? 0f : Mathf.Acos(d) * 2f * Mathf.Rad2Deg; }
        public static Quaternion AngleAxis(float angle, Vector3 axis) { float m = angle * Mathf.Deg2Rad * 0.5f, s = Mathf.Sin(m); axis = axis.normalized; return new Quaternion(axis.x * s, axis.y * s, axis.z * s, Mathf.Cos(m)); }
        /// Gira em Z, depois X, depois Y, como a Unity.
        public static Quaternion Euler(float x, float y, float z) => AngleAxis(y, Vector3.up) * AngleAxis(x, Vector3.right) * AngleAxis(z, Vector3.forward);
        public static Quaternion Euler(Vector3 euler) => Euler(euler.x, euler.y, euler.z);
        public static Quaternion Inverse(Quaternion q) => new Quaternion(-q.x, -q.y, -q.z, q.w);
        public static Quaternion operator *(Quaternion a, Quaternion b) => new Quaternion(
            a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z,
            a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
        public static Vector3 operator *(Quaternion q, Vector3 v) { var u = new Vector3(q.x, q.y, q.z); Vector3 t = 2f * Vector3.Cross(u, v); return v + q.w * t + Vector3.Cross(u, t); }
        public static Quaternion FromToRotation(Vector3 from, Vector3 to) { float a = Vector3.Angle(from, to); Vector3 e = Vector3.Cross(from, to); return e.sqrMagnitude < 1e-12f ? (a < 90f ? identity : AngleAxis(180f, Mathf.Abs(from.normalized.y) < 0.9f ? Vector3.up : Vector3.right)) : AngleAxis(a, e); }
        public static Quaternion LookRotation(Vector3 forward) => LookRotation(forward, Vector3.up);
        public static Quaternion LookRotation(Vector3 forward, Vector3 upwards)
        {
            Vector3 f = forward.normalized, r = Vector3.Cross(upwards, f).normalized;
            if (f == Vector3.zero) return identity;
            if (r == Vector3.zero) return FromToRotation(Vector3.forward, f);
            Vector3 u = Vector3.Cross(f, r);
            float t = r.x + u.y + f.z;
            if (t > 0f) { float s = Mathf.Sqrt(t + 1f) * 2f; return new Quaternion((u.z - f.y) / s, (f.x - r.z) / s, (r.y - u.x) / s, 0.25f * s); }
            if (r.x > u.y && r.x > f.z) { float s = Mathf.Sqrt(1f + r.x - u.y - f.z) * 2f; return new Quaternion(0.25f * s, (u.x + r.y) / s, (f.x + r.z) / s, (u.z - f.y) / s); }
            if (u.y > f.z) { float s = Mathf.Sqrt(1f + u.y - r.x - f.z) * 2f; return new Quaternion((u.x + r.y) / s, 0.25f * s, (f.y + u.z) / s, (f.x - r.z) / s); }
            { float s = Mathf.Sqrt(1f + f.z - r.x - u.y) * 2f; return new Quaternion((f.x + r.z) / s, (f.y + u.z) / s, 0.25f * s, (r.y - u.x) / s); }
        }
        public static Quaternion Slerp(Quaternion a, Quaternion b, float t)
        {
            t = Mathf.Clamp01(t); float d = Dot(a, b);
            if (d < 0f) { b = new Quaternion(-b.x, -b.y, -b.z, -b.w); d = -d; }
            float ka = 1f - t, kb = t;
            if (d < 0.9995f) { float o = Mathf.Acos(d), s = Mathf.Sin(o); ka = Mathf.Sin((1f - t) * o) / s; kb = Mathf.Sin(t * o) / s; }
            float x = a.x * ka + b.x * kb, y = a.y * ka + b.y * kb, z = a.z * ka + b.z * kb, w = a.w * ka + b.w * kb, n = Mathf.Sqrt(x * x + y * y + z * z + w * w);
            return new Quaternion(x / n, y / n, z / n, w / n);
        }
        public static Quaternion RotateTowards(Quaternion from, Quaternion to, float maxDegreesDelta) { float a = Angle(from, to); return a == 0f ? to : Slerp(from, to, Mathf.Min(1f, maxDegreesDelta / a)); }
        public bool Equals(Quaternion o) => x == o.x && y == o.y && z == o.z && w == o.w;
        public override bool Equals(object o) => o is Quaternion q && Equals(q);
        public override int GetHashCode() => (x, y, z, w).GetHashCode();
        public override string ToString() => $"({x:F5}, {y:F5}, {z:F5}, {w:F5})";
    }

    [Serializable] public struct Color { public float r, g, b, a; public Color(float r, float g, float b, float a = 1f) { this.r = r; this.g = g; this.b = b; this.a = a; } public static Color white => new Color(1f, 1f, 1f); public static Color black => new Color(0f, 0f, 0f); public static Color red => new Color(1f, 0f, 0f); public static Color green => new Color(0f, 1f, 0f); public static Color yellow => new Color(1f, 0.92156863f, 0.015686275f); public static Color clear => new Color(0f, 0f, 0f, 0f); public static Color Lerp(Color a, Color b, float t) { t = Mathf.Clamp01(t); return new Color(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t, a.a + (b.a - a.a) * t); } public static Color operator *(Color a, float b) => new Color(a.r * b, a.g * b, a.b * b, a.a * b); }
    [Serializable] public struct Bounds { public Vector3 center { get; set; } public Vector3 size { get; set; } public Bounds(Vector3 center, Vector3 size) { this.center = center; this.size = size; } public Vector3 extents => size * 0.5f; public Vector3 min => center - extents; public Vector3 max => center + extents; }
    [Serializable] public struct Rect { public float x { get; set; } public float y { get; set; } public float width { get; set; } public float height { get; set; } public Rect(float x, float y, float width, float height) { this.x = x; this.y = y; this.width = width; this.height = height; } public Vector2 position => new Vector2(x, y); public Vector2 size => new Vector2(width, height); public Vector2 min => position; public Vector2 max => position + size; }
    [Serializable] public class AnimationCurve { public AnimationCurve() { } public float Evaluate(float time) => throw So.Assinatura; public static AnimationCurve Linear(float timeStart, float valueStart, float timeEnd, float valueEnd) => throw So.Assinatura; public static AnimationCurve EaseInOut(float timeStart, float valueStart, float timeEnd, float valueEnd) => throw So.Assinatura; }

    public static class Random
    {
        public static float value => throw So.Assinatura;
        public static float Range(float minInclusive, float maxInclusive) => throw So.Assinatura;
        public static int Range(int minInclusive, int maxExclusive) => throw So.Assinatura;
        public static Vector3 insideUnitSphere => throw So.Assinatura;
        public static Vector2 insideUnitCircle => throw So.Assinatura;
        public static void InitState(int seed) => throw So.Assinatura;
    }
}
