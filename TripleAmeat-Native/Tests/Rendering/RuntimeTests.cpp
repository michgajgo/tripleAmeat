#include "AdaptiveFrameGovernor.h"
#include "TunnelExposureController.h"
#include "WeatherMaskManager.h"
#include <cassert>
#include <iostream>

using namespace Triple;
int main() {
    AdaptiveFrameGovernor governor(120);
    for(int i=0;i<15;i++) governor.update({3.,4.,10.,.7});
    assert(governor.current().level==0);
    assert(governor.update({3.,4.,10.,.7}).reflectionFraction<1.);
    for(int i=0;i<160;i++) governor.update({13.,4.,6.,.7});
    assert(governor.current().level==3 && governor.current().renderScale==1.);
    for(int i=0;i<160;i++) governor.update({3.,4.,11.,.7});
    assert(governor.current().level==7 && governor.current().renderScale==.7);
    for(int i=0;i<720;i++) governor.update({3.,4.,5.,.7});
    assert(governor.current().level==0);
    using W=WeatherMaskManager;
    assert(W::exposure(Circuit::Suzuka,2321.)==0 && W::exposure(Circuit::Suzuka,4691.)==1.);
    assert(W::exposure(Circuit::Monaco,1477.)==.5 && W::exposure(Circuit::Monaco,2620.)==0.);
    assert(W::exposure(Circuit::Yas,4221.)==0. && W::exposure(Circuit::Yas,4240.)==1.);
    assert(W::exposure(Circuit::Yas,5260.,12.6)==0. && W::exposure(Circuit::Yas,5260.,0.)==1.);
    assert(W::exposure(Circuit::Monaco,1480.)==0. && W::exposure(Circuit::Monaco,1900.)==0.);
    assert(W::exposure(Circuit::Yas,5280.,12.)==0. && W::exposure(Circuit::Yas,0.,12.)==.25);
    assert(W::exposure(Circuit::Yas,3.,12.)==1.);
    W road,covered;
    road.advance(60,60,1,120);
    for(int i=0;i<600;i++) covered.advance(.1,60,1,120);
    assert(std::abs(road.filmM-covered.filmM)<1e-12 && road.filmM>.0007);
    covered.advance(60,60,W::exposure(Circuit::Monaco,1580),120);
    assert(covered.filmM<road.filmM && covered.filmM>0);
    const double before=road.filmM;
    road.wheelPass(.58);
    assert(std::abs(road.filmM-before*.42)<1e-10);
    road.advance(5.,60.,1.,120.);
    assert(road.filmM>before*.42);
    TunnelExposureController eyes;
    const double day=eyes.update(0,0,1,0,0);
    const double in=eyes.update(.5,W::tunnel(1540),1,0,0);
    const double out=eyes.update(.1,W::tunnel(1980),1,0,0);
    assert(day<out && out<in && eyes.update(0,0,1,0,0,true)==day);
    std::cout<<"16-frame governor, cover, drainage and tunnel adaptation passed\n";
}
