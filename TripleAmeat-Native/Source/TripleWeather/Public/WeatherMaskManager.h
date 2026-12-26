#pragma once
#include <algorithm>
#include <cmath>

namespace Triple {
// Input: station metres in [0, lap length), signed lateral metres (+right).
// Roof coverage is a property of the road deck, not the car's world height.
enum class Circuit { Spa, Monaco, Yas, Suzuka, Silverstone };
struct WeatherMaskManager {
    static double ramp(double distance,double width) {
        return std::clamp(distance/width,0.,1.);
    }
    static double tunnel(double s,double fade=6.) {
        return ramp(std::min(s-1474.,1906.-s),fade);
    }
    static double exposure(Circuit track,double s,double x=0) {
        switch (track) {
            case Circuit::Monaco:
                return std::min(1.-tunnel(s),ramp(std::abs(s-2620.)-1.6,1.4));
            case Circuit::Suzuka:
                return ramp(std::abs(s-2321.5+.70*x)-11.,4.);
            case Circuit::Yas: {
                const double u=s>=5281.-120.?s-5281.:s;
                const double pit=(x>=9.13&&x<=20.3)?ramp(std::min(u+47.,3.-u),4.):0.;
                return std::min(1.-pit,ramp(std::abs(s-4221.)-9.,4.));
            }
            case Circuit::Silverstone:
                return ramp(std::min(std::abs(s-1320.5),std::abs(s-4212.5))-3.,3.);
            default: return 1.;
        }
    }
    // One instance per road cell. Rainfall in mm/h, film in metres. Solve
    // deposition and linear drainage analytically for variable tick lengths.
    double filmM=0.;
    void wheelPass(double sweptFraction) {
        filmM*=1.-std::clamp(sweptFraction,0.,1.);
    }
    void advance(double dt,double rainfall,double open,double drainageSeconds) {
        const double tau=std::max(.01,drainageSeconds);
        const double equilibrium=std::max(0.,rainfall)*std::clamp(open,0.,1.)*tau/3600000.;
        filmM=std::clamp(filmM+(equilibrium-filmM)*-std::expm1(-std::max(0.,dt)/tau),0.,.04);
    }
};
}
