#pragma once
#include <algorithm>
#include <array>
#include <cmath>

namespace Triple {
// Times are for rendered frames. Generated presentations must never enter
// the history; doing so could mask GPU pressure for a whole race.
struct FrameCost {
    double gameMs, renderMs, gpuMs, memoryFraction;
};
struct QualityBudget {
    int level=0;
    double reflectionFraction=1, volumeFraction=1, crowdFraction=1, renderScale=1;
};
class AdaptiveFrameGovernor {
    std::array<FrameCost,16> ring{};
    unsigned cursor=0, count=0, clearFrames=0, cooldown=0;
    int level=0;
    double targetMs;
public:
    explicit AdaptiveFrameGovernor(double targetHz):targetMs(1000./std::clamp(targetHz,30.,240.)) {}
    QualityBudget current() const {
        return {level,level>=1 ? .5 : 1.,level>=2 ? .7 : 1.,level>=3 ? .55 : 1.,
                1.-.075*std::max(0,level-3)};
    }
    QualityBudget update(FrameCost frame) {
        if (!(frame.gameMs>=0 && frame.renderMs>=0 && frame.gpuMs>0 && frame.memoryFraction>=0)) return current();
        ring[cursor++%ring.size()]=frame;
        if (count<ring.size()) ++count;
        if (count<ring.size()) return current();
        double load=0, memory=0, cpu=0;
        for (const auto& cost:ring) {
            const double threads=std::max(cost.gameMs,cost.renderMs);
            cpu+=threads;
            load+=std::max(threads,cost.gpuMs);
            memory=std::max(memory,cost.memoryFraction);
        }
        const double capacity=targetMs*ring.size();
        if (load<capacity*.78 && memory<.84) ++clearFrames;
        else clearFrames=0;
        if (cooldown) --cooldown;
        else if (load>capacity*.96 || memory>.93) {
            // Resolution cannot cure CPU stalls. Keep geometry savings but
            // don't keep degrading image quality in a CPU-limited start.
            if (level<3 || (level<7 && (cpu<capacity*.96 || memory>.93))) ++level;
            cooldown=15;
        } else if (clearFrames>=96 && level>0) {
            --level; clearFrames=0; cooldown=15;
        }
        return current();
    }
};
}
