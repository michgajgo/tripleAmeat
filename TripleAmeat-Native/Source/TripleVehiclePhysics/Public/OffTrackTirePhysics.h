#pragma once
#include <algorithm>
#include <array>
#include <cmath>

namespace Triple {
enum class Surface { Asphalt, Rubber, Kerb, Grass, Gravel };
struct WheelContact {
    Surface surface = Surface::Asphalt;
    double loadN = 0;          // Gravity + downforce, after load transfer
    double wet = 0;            // 0..1 surface saturation
    double waterM = 0;         // Free water above the surface
    double slipRad = 0;
    double dirt = 0;
};
struct WheelResponse {
    double rollingN, soilN, waterN, grip, penetrationM;
    double resistance() const { return rollingN + soilN + waterN; }
};
inline WheelResponse contactForces(WheelContact& wheel, double speed, double throttle, double dt) {
    if (wheel.loadN <= 0) return {};
    const double wet = std::clamp(wheel.wet, 0., 1.);
    const double v = std::abs(speed);
    const double film = std::clamp(wheel.waterM, 0., .04);
    const double splash = std::min(1., film * v * v / 18.);
    double roll = .017 + wet * .018;
    double grip = 1. - .35 * wet;
    double soil = 0, depth = 0;
    switch (wheel.surface) {
        case Surface::Rubber: grip += .04 * (1. - wet); break;
        case Surface::Kerb: roll = .04; grip = .80 - .40 * wet; break;
        case Surface::Grass: roll = .12 + .05 * wet; grip = .42 - .20 * wet; break;
        case Surface::Gravel: {
            roll = .27; grip = .44;
            // Less flotation at low speeds. Drive torque helps a tyre climb
            // out of its rut; lateral slip exposes more sidewall to the bed.
            const double emerge = std::clamp((7. - v) / 4., 0., 1.) * std::clamp(throttle, 0., 1.);
            const double sideways = std::abs(std::sin(wheel.slipRad));
            depth = .02 + .04 / (1. + v * v / 625.);
            // Dimensionless low-speed sink/load ratio calibrated against the
            // specified 200 km/h straight coast, not measured soil data.
            const double sink = 1.32 * (1. - .8 * std::min(1., v / 60.));
            soil = (sink * wheel.loadN + .85 * depth * v * v) * (1. + 1.4 * sideways) * (1. - .86 * emerge);
            break;
        }
        case Surface::Asphalt: break;
    }
    if (wheel.surface == Surface::Gravel || wheel.surface == Surface::Grass) {
        wheel.dirt = 1. - (1. - wheel.dirt) * std::exp(-v * dt / 6.);
    } else {
        wheel.dirt = std::max(0., wheel.dirt - v * dt / 310.);
        grip *= 1. - .17 * wheel.dirt;
    }
    // 1/2 rho Cd times the tyre width in SI, per contact patch.
    const double drag = .5 * 1000. * .30 * .36 * film * v * v;
    return {roll * wheel.loadN, soil, drag, grip + (std::min(.30, grip) - grip) * splash, depth};
}
struct Axles {
    std::array<WheelContact,4> contacts{}; // FL, FR, RL, RR
    std::array<WheelResponse,4> response{};
    double resistN = 0, yawNm = 0;
    void update(double speed, double throttle, double dt, double trackM=1.68) {
        resistN = yawNm = 0;
        for (unsigned i=0;i<4;++i) {
            response[i] = contactForces(contacts[i], speed, throttle, dt);
            const double force = response[i].resistance();
            resistN += force;
            yawNm += (i%2 ? 1. : -1.) * force * trackM * .5;
        }
        if (speed < 0) yawNm = -yawNm;
        if (speed == 0) yawNm = 0;
    }
};
}
