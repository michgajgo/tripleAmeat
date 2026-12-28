#include "TripleOnboardMotion.h"
#include <cassert>

int main()
{
    using View = FTripleOnboardMotion;
    static_assert(View::LimitKph(false,false)==378 && View::LimitKph(false,true)==378);
    static_assert(View::LimitKph(true,false)==384 && View::LimitKph(true,true)==388);
    View Slow, Fast;
    const float Aspect = 16.f/9;
    const float Base = Slow.HorizontalFov(Aspect);
    assert(Base>102 && Base<103);
    for(int I=0; I<30; ++I) Slow.Advance(1.f/30,388,12,60,1);
    for(int I=0; I<144; ++I) Fast.Advance(1.f/144,388,12,60,1);
    assert(std::abs(Slow.HorizontalFov(Aspect)-Fast.HorizontalFov(Aspect))<.001f);
    assert(Slow.Turn>.99f && Slow.Turn<=1);
    assert(Slow.HorizontalFov(Aspect)>Base+5);
    Slow.Advance(1,74,-32,-90,-1);
    assert(Slow.Turn<-.99f && Slow.Brake>.99f && Slow.Push<.05f);
    Slow.Advance(6,0,0,0,1);
    assert(std::abs(Slow.HorizontalFov(Aspect)-Base)<.001f);
}
