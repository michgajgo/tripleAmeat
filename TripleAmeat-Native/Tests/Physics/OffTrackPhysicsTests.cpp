#include "OffTrackTirePhysics.h"
#include "BarrierImpactSystem.h"
#include <cassert>
#include <iostream>

using namespace Triple;
constexpr double mass=800., dt=1./300, start=200./3.6;

int main() {
    Axles car;
    double v=start, distance=0, time=0;
    for(auto& w:car.contacts) w.surface=Surface::Gravel;
    while(v>0 && time<10.) {
        for(auto& w:car.contacts) w.loadN=mass*(9.81+.003*v*v)/4.;
        car.update(v,0,dt);
        const double decel=car.resistN/mass+.00102*v*v;
        const double step=std::min(dt,v/decel);
        distance+=step*(v-.5*decel*step); time+=step; v=std::max(0.,v-decel*step);
        assert(std::abs(car.yawNm)<1e-8);
    }
    std::cout<<"200 km/h gravel: "<<distance<<" m, "<<time<<" s"<<std::endl;
    assert(v==0 && std::abs(distance-105.)<4. && std::abs(time-3.78)<.2);
    for(const Surface s:{Surface::Grass,Surface::Gravel}) {
        double left=0;
        for(int side:{0,1}) {
            for(int i=0;i<4;i++) car.contacts[i]={i%2==side?s:Surface::Asphalt,mass*9.81/4.};
            car.update(start,0,dt);
            if(!side) left=car.yawNm;
            else assert(left<0 && car.yawNm>0 && std::abs(left+car.yawNm)<1e-7);
        }
        // Local first 100 ms. Hold forward speed and vertical loads fixed
        // to isolate the moment of the two contacts on the right.
        double yawRate=0;
        for (int i=0;i<30;i++) {
            car.update(start,0,dt);
            yawRate+=car.yawNm/1200.*dt;
        }
        assert(yawRate>0);
        std::cout<<(s==Surface::Grass?"Grass":"Gravel")<<" right pair: "<<car.yawNm<<" N m, "
                 <<yawRate<<" rad/s after 0.1 s\n";
    }
    WheelContact wheel{Surface::Asphalt,2000.,0,0,0,1.};
    assert(std::abs(contactForces(wheel,0,0,dt).grip-.83)<1e-8);
    for(int i=0;i<3101;i++) contactForces(wheel,30,0,dt);
    assert(wheel.dirt==0);
    wheel.wet=1;wheel.waterM=.01;
    auto wet=contactForces(wheel,60,0,dt);
    assert(wet.waterN>0 && std::abs(wet.grip-.30)<1e-6);
    for(auto b:{Barrier::Concrete,Barrier::Tecpro,Barrier::Tyres,Barrier::Armco}) {
        int hits=0;
        for(int i=0;i<100;i++) for(int deg=1;deg<=90;deg++) {
            const double angle=deg*std::acos(-1.)/180., speed=300./3.6;
            const double normal=-speed*std::sin(angle);
            Sweep wall{-normal*dt*i/100.,normal,speed*std::cos(angle)};
            if(wall.sweep(dt,mass,b)>0) hits++;
            assert(wall.gap>=0 && wall.normalSpeed>=0);
            assert(std::hypot(wall.normalSpeed,wall.tangentSpeed)<=speed+1e-8);
        }
        assert(hits==9000);
        std::cout<<"Barrier "<<int(b)<<": "<<hits<<" sweeps without penetration\n";
    }
}
