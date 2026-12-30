// Testes da lógica: rodam no terminal aqui e, na Unreal, em Tools > Session Frontend > Automation, com o nome Forja.Camera.
#include "Misc/AutomationTest.h"
#include "ContasDaCamera.h"
#include "OlharDaCamera.h"
#include "PerseguicaoDoVeiculo.h"
#include "SeguirDeLado.h"

#if WITH_DEV_AUTOMATION_TESTS
namespace
{
    constexpr auto SinaisDaCamera = EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter;

    struct FCorrida { double Min = 1.e9, Max = 0., Aos16 = 0., Abre = 0., ErroDaMira = 0.; int32 AFrente = 0; TArray<FVector> Onde; };

    /** Arranca até 6400 cm/s (230 km/h), faz uma curva de 240 graus que cruza o 180, e freia. */
    FCorrida Correr(int32 Fps)
    {
        FPerseguicaoDoVeiculo Cam; FCorrida R; const float Dt = 1.f / Fps; double Rumo = 20.; FVector Carro = FVector::ZeroVector, Mira = FVector::ZeroVector;
        Cam.Iniciar(Rumo);
        for (int32 i = 0; i < Fps * 20; i++)
        {
            const double T = i * static_cast<double>(Dt), V = T < 8. ? T * 800. : T < 16. ? 6400. : FMath::Max(0., 6400. - (T - 16.) * 2000.);
            if (T > 10. && T < 13.) { Rumo += FMath::RadiansToDegrees(1.4) * Dt; }
            const double Giro = FRotator::NormalizeAxis(Rumo); // de -180 a 180, como GetActorRotation devolve
            const FVector Frente = FRotator(0., Giro, 0.).Vector();
            Carro += Frente * V * Dt;
            Cam.Passo(Carro, Giro, Frente * V, Dt);
            FVector Atras = Cam.Posicao - Carro; if (FMath::Abs(Atras.Z - 220.) > 0.01) { R.AFrente++; } Atras.Z = 0.;
            const double D = Atras.Size();
            R.Min = FMath::Min(R.Min, D); R.Max = FMath::Max(R.Max, D);
            R.Abre = FMath::Max(R.Abre, FMath::RadiansToDegrees(FMath::Acos((Atras * -1. / D) | Frente)));
            if (((Atras * -1.) | Frente) < 500.) { R.AFrente++; }
            if (i == Fps * 2) { R.Aos16 = D; }
            if (i == Fps * 14) { Mira = Cam.Mira; }
            if (i == FMath::RoundToInt(Fps * 14.4)) { R.ErroDaMira = FVector::Dist(Carro, Mira); }
            if ((i + 1) % Fps == 0) { R.Onde.Add(Cam.Posicao - Carro); }
        }
        return R;
    }
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FMolaDaCameraTeste, "Forja.Camera.Mola", SinaisDaCamera)
bool FMolaDaCameraTeste::RunTest(const FString& Parameters)
{
    for (const int32 Fps : {30, 60, 120, 240})
    {
        FMolaDaCamera M; double X = 0.;
        for (int32 i = 0; i < FMath::RoundToInt(Fps * 0.3); i++) { X = M.Passo(X, 10., 0.25, 1. / Fps); }
        TestNearlyEqual(TEXT("a mola depende da taxa de quadros"), X, 6.915, 0.03);
    }
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FPerseguicaoTeste, "Forja.Camera.Veiculo", SinaisDaCamera)
bool FPerseguicaoTeste::RunTest(const FString& Parameters)
{
    const FCorrida Base = Correr(60);
    for (const int32 Fps : {30, 60, 144, 240})
    {
        const FCorrida R = Correr(Fps);
        TestTrue(TEXT("a distância até o carro fica entre 6 e 7,5 m"), R.Min > 599. && R.Max > 745. && R.Max < 751.);
        TestTrue(TEXT("distância até o carro a 16 m/s"), R.Aos16 > 620. && R.Aos16 < 640.);
        TestEqual(TEXT("quadros em que a câmera não ficou atrás e acima do carro"), R.AFrente, 0);
        TestTrue(TEXT("na curva, a câmera abre de 18 a 21 graus sem dar a volta ao cruzar 180"), R.Abre > 18. && R.Abre < 21.);
        TestTrue(TEXT("a mira cai a menos de 1 m de onde o carro está 0,4 s depois"), R.ErroDaMira < 100.);
        for (int32 s = 0; s < 20; s++) { TestTrue(TEXT("a posição da câmera depende da taxa de quadros"), FVector::Dist(R.Onde[s], Base.Onde[s]) < 15.); }
    }
    FPerseguicaoDoVeiculo Cam; Cam.Iniciar(0.); double Giro = 0.;
    for (int32 i = 0; i < 300; i++) { Giro += FMath::RadiansToDegrees(0.8) / 60.; Cam.Passo(FVector::ZeroVector, Giro, FVector::ZeroVector, 1.f / 60.f); }
    const double Abre = FMath::RadiansToDegrees(FMath::Acos((Cam.Posicao.GetSafeNormal2D() * -1.) | FRotator(0., Giro, 0.).Vector()));
    TestNearlyEqual(TEXT("graus que a câmera abre em curva de 0,8 rad/s"), Abre, 11.1, 0.3);
    for (int32 i = 0; i < 300; i++) { Cam.Passo(FVector::ZeroVector, Giro, FVector(20000., 0., 0.), 1.f / 60.f); }
    double Antes = Cam.RecuoAgora, Pulo = 0.;
    for (int32 i = 0; i < 60; i++) { Cam.Passo(FVector::ZeroVector, Giro, FVector::ZeroVector, 1.f / 60.f); Pulo = FMath::Max(Pulo, Antes - Cam.RecuoAgora); Antes = Cam.RecuoAgora; }
    TestTrue(TEXT("na batida, a câmera volta no máximo 7,5 cm por quadro"), Pulo < 7.5);
    for (const auto& Par : {FVector2D(0., 60.), FVector2D(3200., 66.36), FVector2D(6400., 78.), FVector2D(9900., 78.)})
    {
        Cam.Iniciar(0.); Cam.Passo(FVector::ZeroVector, 0., FVector(Par.X, 0., -3000.), 1.f / 60.f); // cair não é correr
        TestNearlyEqual(TEXT("campo de visão pela velocidade"), Cam.Fov, Par.Y, 0.02);
    }
    // Raspada no muro a 30 graus e batida de frente, a 25 m/s: a velocidade muda em um quadro, e a câmera não vira de uma vez.
    for (const double ParaFrente : {2170., 0.})
    {
        FPerseguicaoDoVeiculo B; B.Iniciar(30.); FVector Olhava = FVector::ZeroVector; double Pior = 0.;
        for (int32 i = 0; i < 120; i++)
        {
            B.Passo(FVector::ZeroVector, 30., i < 60 ? FRotator(0., 30., 0.).Vector() * 2500. : FVector(ParaFrente, 0., 0.), 1.f / 60.f);
            const FVector Olha = (B.Mira - B.Posicao).GetSafeNormal(); if (i > 0) { Pior = FMath::Max(Pior, FMath::RadiansToDegrees(FMath::Acos(FMath::Min(1., Olhava | Olha)))); } Olhava = Olha;
        }
        TestTrue(TEXT("na batida, a câmera virou de uma vez"), Pior < 3.);
        TestNearlyEqual(TEXT("1 s depois da batida, a mira não chegou à velocidade nova"), B.Mira.Size(), ParaFrente * 0.4, 1.);
    }
    struct FCaso { double Bico, Rapidez, Vai, Esperado; };
    for (const FCaso& C : {FCaso{30., 2500., 0., 15.}, FCaso{-30., 2500., 0., -15.}, FCaso{170., 2500., -170., 180.}, FCaso{30., 0., 0., 30.}, FCaso{30., 1200., -160., 30.}})
    {
        FPerseguicaoDoVeiculo D; D.Iniciar(C.Bico);
        for (int32 i = 0; i < 180; i++) { D.Passo(FVector::ZeroVector, C.Bico, FRotator(0., C.Vai, 0.).Vector() * C.Rapidez, 1.f / 60.f); }
        const double Onde = FMath::RadiansToDegrees(FMath::Atan2(-D.Posicao.Y, -D.Posicao.X));
        TestNearlyEqual(TEXT("graus da câmera na derrapagem, parado e de ré"), FMath::FindDeltaAngleDegrees(Onde, C.Esperado), 0., 0.1);
    }
    TestNearlyEqual(TEXT("60 graus na vertical, em 16:9"), FPerseguicaoDoVeiculo::Horizontal(60., 16. / 9.), 91.49, 0.01);
    TestNearlyEqual(TEXT("78 graus na vertical, em 16:9"), FPerseguicaoDoVeiculo::Horizontal(78., 16. / 9.), 110.43, 0.01);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTerceiraPessoaTeste, "Forja.Camera.TerceiraPessoa", SinaisDaCamera)
bool FTerceiraPessoaTeste::RunTest(const FString& Parameters)
{
    for (const int32 Fps : {30, 60, 144})
    {
        const float Dt = 1.f / Fps;
        FBracoDaCamera B; const double Livre = 1.e6;
        TestNearlyEqual(TEXT("distância no quadro em que a parede entrou"), B.Passo(600., 200., Dt), 200., 1.e-6);
        double Antes = B.Passo(600., 100., Dt), Pulo = 0., D = 0.;
        for (int32 i = 0; i < Fps; i++) { D = B.Passo(600., Livre, Dt); Pulo = FMath::Max(Pulo, (D - Antes) * Fps); Antes = D; }
        TestTrue(TEXT("a parede saiu, e a câmera voltou de uma vez"), Pulo < 1100.);
        TestTrue(TEXT("1 s depois de a parede sair, a câmera ainda não voltou"), D > 575.);

        FCentroDaCamera C; FVector Pe = FVector::ZeroVector, Centro = C.Passo(Pe, true, Dt); const FVector Rumo = FRotator(0., 45., 0.).Vector();
        for (int32 i = 0; i < Fps * 3; i++) { Pe += Rumo * (600. * Dt); Centro = C.Passo(Pe, true, Dt); }
        TestNearlyEqual(TEXT("cm que a câmera fica para trás a 6 m/s"), FVector::Dist(Pe, Centro), 87., 8.);
        TestTrue(TEXT("andando na diagonal, a câmera foi para o lado"), FMath::Abs((Pe - Centro).GetSafeNormal() | Rumo) > 0.99999);
        for (int32 i = 0; i < FMath::RoundToInt(Fps * 0.64); i++) { const double T = i * Dt / 0.64; Centro = C.Passo(Pe + FVector(0., 0., 880. * T * (1. - T)), false, Dt); }
        TestNearlyEqual(TEXT("a câmera subiu com o pulo"), Centro.Z, 0., 0.01);
        for (int32 i = 0; i < Fps; i++) { Centro = C.Passo(Pe + FVector(0., 0., 200.), true, Dt); }
        TestTrue(TEXT("1 s depois de pousar 2 m acima, a câmera não subiu"), Centro.Z > 190. && Centro.Z <= 200.);
        double Z = 200., Pior = 0.; // no pior quadro: no último, o corte por teleporte já teria trazido a câmera de volta
        for (int32 i = 0; i < Fps; i++) { Z -= 2200. * Dt; Centro = C.Passo(Pe + FVector(0., 0., Z), false, Dt); Pior = FMath::Max(Pior, Centro.Z - Z); }
        TestTrue(TEXT("na queda a 22 m/s, a câmera ficou longe demais"), Pior < 250.);
        for (int32 i = 0; i < Fps; i++) { Centro = C.Passo(Pe + FVector(0., 0., Z), true, Dt); }
        Pior = 0.;
        for (int32 i = 0; i < Fps * 2; i++) { Z += 500. * Dt; Centro = C.Passo(Pe + FVector(0., 0., Z), false, Dt); Pior = FMath::Max(Pior, Z - Centro.Z); }
        TestTrue(TEXT("subindo 10 m no ar, a câmera ficou para baixo"), Pior > 400. && Pior < 520.); // a folga de 300 mais o atraso da mola
        Centro = C.Passo(Pe + FVector(5000., 0., 0.), true, Dt);
        TestNearlyEqual(TEXT("o teleporte deslizou em vez de cortar"), FVector::Dist(Centro, Pe + FVector(5000., 0., 0.)), 0., 0.01);

        FOlharDaCamera O; FRotator Mouse = FRotator::ZeroRotator, Analogico = FRotator::ZeroRotator;
        for (int32 i = 0; i < Fps; i++) { Mouse = O.Girar(Mouse, O.DoMouse(FVector2D(600. * 0.07 * Dt, 0.))); Analogico = O.Girar(Analogico, O.DoAnalogico(FVector2D(0.5, 0.), Dt)); }
        TestNearlyEqual(TEXT("graus que 600 px de mouse giram"), Mouse.Yaw, 58.8, 0.1);
        TestNearlyEqual(TEXT("graus que meio analógico gira em 1 s"), Analogico.Yaw, 90., 0.1);
    }
    FOlharDaCamera O; O.bInverterY = true; O.bInverterX = true; O.Sensibilidade = 2.f;
    TestNearlyEqual(TEXT("inverter o eixo Y e parar no limite"), O.Girar(FRotator(350., 0., 0.), FVector2D(0., -999.)).Pitch, -70., 0.01);
    TestNearlyEqual(TEXT("olhar para cima para em 30 graus"), O.Girar(FRotator(350., 0., 0.), FVector2D(0., 999.)).Pitch, 30., 0.01);
    TestNearlyEqual(TEXT("o limite de baixo com o ângulo vindo de 0 a 360"), O.Girar(FRotator(350., 0., 0.), FVector2D(0., 5.)).Pitch, -5., 0.01);
    TestNearlyEqual(TEXT("sensibilidade 2 com o eixo X invertido"), O.DoAnalogico(FVector2D(1., 1.), 0.5f).X, -180., 0.01);
    TestNearlyEqual(TEXT("eixo Y invertido"), O.DoAnalogico(FVector2D(1., 1.), 0.5f).Y, -180., 0.01);
    return !HasAnyErrors();
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FDeLadoTeste, "Forja.Camera.DeLado", SinaisDaCamera)
bool FDeLadoTeste::RunTest(const FString& Parameters)
{
    for (const int32 Fps : {30, 60, 144})
    {
        const float Dt = 1.f / Fps; FSeguirDeLado S; FVector2D Eu = FVector2D::ZeroVector, P = S.Passo(Eu, 0., true, Dt);
        Eu.X = 30.;
        for (int32 i = 0; i < Fps; i++) { P = S.Passo(Eu, 0., true, Dt); }
        TestNearlyEqual(TEXT("dentro da zona morta, a câmera andou"), P.X, 0., 1.e-6);
        for (const double Lado : {1., -1.})
        {
            for (int32 i = 0; i < Fps * 3; i++) { Eu.X += 600. * Lado * Dt; P = S.Passo(Eu, 600. * Lado, true, Dt); }
            TestNearlyEqual(TEXT("cm que a câmera vai à frente do jogador"), (P.X - Eu.X) * Lado, 234., 12.); // 13% de 18 m
        }
        for (int32 i = 0; i < FMath::RoundToInt(Fps * 0.64); i++) { const double T = i * Dt / 0.64; P = S.Passo(Eu + FVector2D(0., 880. * T * (1. - T)), 0., false, Dt); }
        TestNearlyEqual(TEXT("de lado, a tela subiu com o pulo"), P.Y, 0., 0.01);
        for (int32 i = 0; i < Fps; i++) { P = S.Passo(Eu + FVector2D(0., 200.), 0., true, Dt); }
        TestTrue(TEXT("de lado, 1 s depois de pousar 2 m acima, a tela não subiu"), P.Y > 190. && P.Y <= 200.);
        double Y = 200., Pior = 0.;
        for (int32 i = 0; i < Fps; i++) { Y -= 2200. * Dt; P = S.Passo(Eu + FVector2D(0., Y), 0., false, Dt); Pior = FMath::Max(Pior, P.Y - Y); }
        TestTrue(TEXT("de lado, a queda saiu da tela"), Pior < 250.);
        P = S.Passo(Eu + FVector2D(8000., 0.), 0., true, Dt);
        TestNearlyEqual(TEXT("o teleporte de 80 m deslizou em vez de cortar"), P.X, Eu.X + 8000., 0.01);
        FSeguirDeLado Foguete; Foguete.Iniciar(FVector2D::ZeroVector); FVector2D Onde = FVector2D::ZeroVector; // três vezes a velocidade máxima
        for (int32 i = 0; i < Fps * 3; i++) { Onde.X += 1800. * Dt; P = Foguete.Passo(Onde, 1800., true, Dt); }
        TestNearlyEqual(TEXT("a antecipação passou do limite"), P.X - Onde.X, 234., 1080. * Dt);
    }
    return !HasAnyErrors();
}
#endif
