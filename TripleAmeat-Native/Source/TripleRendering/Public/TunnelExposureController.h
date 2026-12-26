#pragma once
#include <algorithm>
#include <cmath>

namespace Triple {
// Linear scene gain. Exclude instruments, emissive HUD and menu layers.
class TunnelExposureController {
    double gain=0.;
public:
    double update(double dt,double tunnel,double day,double night,double cloud,bool cut=false) {
        const double outdoor=1.008+.095*night+.04*cloud;
        const double target=outdoor+tunnel*(.17+.4*day*(1.-.5*cloud));
        if (cut || !gain) gain=target;
        else gain+=(target-gain)*-std::expm1(-std::max(0.,dt)*(target>gain?1.7:3.4));
        return gain;
    }
};
}
