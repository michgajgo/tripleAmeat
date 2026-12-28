#include "TripleOnboardComponent.h"
#include "Camera/CameraComponent.h"

void UTripleOnboardComponent::ResetView()
{
    Motion = FTripleOnboardMotion{};
}

float UTripleOnboardComponent::UpdateView(UCameraComponent* Camera, float DeltaSeconds,
    float SpeedKph, float AccelMS2, float YawDegPerSec, float Steering,
    bool bDRS, bool bDeploying, float ViewportAspect)
{
    Motion.Advance(DeltaSeconds, SpeedKph, AccelMS2, YawDegPerSec, Steering);
    if (IsValid(Camera))
    {
        const FVector Offset(-4.2*Motion.Push+1.9*Motion.Brake,-2.8*Motion.Turn,-.9*Motion.Push);
        const FRotator Look(-4.47-.96*Motion.Brake,7.1*Motion.Turn,-10.*Motion.Turn);
        Camera->SetRelativeLocationAndRotation(EyeCm+Offset, Look);
        Camera->SetFieldOfView(Motion.HorizontalFov(ViewportAspect));
    }
    return Motion.LimitKph(bDRS, bDeploying);
}
