#pragma once
#include <algorithm>
#include <array>
#include <cmath>

namespace Triple {
// Local, planar barrier frame. Gap is signed clearance from the outermost
// support point of the hull, positive on the road. Positive speed separates.
enum class Barrier { Concrete, Tecpro, Tyres, Armco };
struct BarrierResponse { double restitution, friction; };
inline constexpr std::array<BarrierResponse,4> materials{{
    {.32,.37}, {.055,.54}, {.24,.48}, {.18,.22}
}};
struct Sweep {
    double gap, normalSpeed, tangentSpeed;
    double sweep(double dt, double effectiveMass, Barrier barrier) {
        if (normalSpeed>=0 || gap+normalSpeed*dt>0) {
            gap=std::max(0.,gap+normalSpeed*dt); return 0;
        }
        const auto b=materials.at(static_cast<unsigned>(barrier));
        const double hitTime=std::max(0.,-gap/normalSpeed);
        const double impulse=-(1.+b.restitution)*normalSpeed*effectiveMass;
        normalSpeed+=impulse/effectiveMass;
        tangentSpeed-=std::clamp(tangentSpeed,-b.friction*impulse/effectiveMass,b.friction*impulse/effectiveMass);
        gap=normalSpeed*(dt-hitTime);
        return impulse;
    }
};
}
