#pragma once

#include <algorithm>
#include <cmath>

// Camera coordinates are centimetres, +X forward, +Y right and +Z up.
// The integration is independent of Unreal so both units and time response
// can be regression tested without an editor or a running world.
struct FTripleOnboardMotion
{
    float Spread = 0, Push = 0, Brake = 0, Turn = 0;

    static constexpr float LimitKph(bool OpenWing, bool Deploying)
    {
        return OpenWing ? (Deploying ? 388.f : 384.f) : 378.f;
    }

    void Advance(float Seconds, float Kph, float AccelMS2, float YawDegPerSec, float Steering)
    {
        if (!(Seconds > 0)) return;
        const auto Approach = [Seconds](float& Value, float Target, float Rise, float Fall) {
            const float Time = Target > Value ? Rise : Fall;
            Value += (Target-Value)*-std::expm1(-Seconds/Time);
        };
        const float Rolling = std::clamp(Kph/54.f,0.f,1.f);
        Approach(Spread, std::pow(std::clamp(Kph/378.f,0.f,1.f),1.32f), .38f, .32f);
        Approach(Push, Rolling*std::clamp(AccelMS2/12.f,0.f,1.f), .22f, .31f);
        Approach(Brake, Rolling*std::clamp(-AccelMS2/32.f,0.f,1.f), .08f, .20f);
        Approach(Turn, Rolling*std::clamp((YawDegPerSec+Steering*Rolling*24.f)/62.f,-1.f,1.f), .11f, .11f);
    }

    float HorizontalFov(float Aspect) const
    {
        constexpr float Degrees = 57.2957795f;
        const float Ratio = std::clamp(Aspect,.45f,4.f);
        const float Vertical = 2.f*std::atan(std::clamp(1.24f/Ratio,.555f,1.44f))*Degrees
            +4.18f*Spread+3.2f*Push-1.55f*Brake;
        return 2.f*std::atan(Ratio*std::tan(.5f*Vertical/Degrees))*Degrees;
    }
};
