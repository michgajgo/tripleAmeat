#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "TripleOnboardMotion.h"
#include "TripleOnboardComponent.generated.h"

class UCameraComponent;

UCLASS(ClassGroup=(Camera), meta=(BlueprintSpawnableComponent))
class TRIPLEONBOARD_API UTripleOnboardComponent : public UActorComponent
{
    GENERATED_BODY()

public:
    // Attach the camera directly to the chassis at the cockpit model origin.
    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="TRIPLE A")
    FVector EyeCm = FVector(-15.6, 0, 92.7);

    UFUNCTION(BlueprintCallable, Category="TRIPLE A")
    void ResetView();

    /** Update after physics. Returns the active forward speed limit in km/h. */
    UFUNCTION(BlueprintCallable, Category="TRIPLE A")
    float UpdateView(UCameraComponent* Camera, float DeltaSeconds, float SpeedKph, float AccelMS2,
        float YawDegPerSec, float Steering, bool bDRS, bool bDeploying, float ViewportAspect = 1.777778f);

private:
    FTripleOnboardMotion Motion;
};
