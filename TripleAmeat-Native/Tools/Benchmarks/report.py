"""Validate recorded render/present intervals. Never infer generated frames."""
import argparse
import csv
from math import ceil, isfinite
from pathlib import Path
from statistics import fmean
import sys


def scenarios():
    for course in ('monaco-clear', 'monaco-storm', 'yas-dusk', 'yas-night'):
        transition = 'tunnel' if course.startswith('monaco') else 'hotel'
        for scene in ('grid20', transition, 'hairpin', 'mirror', 'impact'):
            yield f'{course}-{scene}'


def measure(path):
    # One row per actual display presentation. BaseMs is empty for generated
    # frames; on rendered frames it is the time between real renders.
    base, present, memory, hitches = [], [], [], 0
    with path.open(newline='', encoding='utf-8-sig') as f:
        for row in csv.DictReader(f):
            present.append(float(row['PresentMs']))
            if row['BaseMs'].strip(): base.append(float(row['BaseMs']))
            memory.append(float(row['VRAMMiB']))
            count = int(row['PSOHitches'])
            if count < 0: raise ValueError('negative hitch count')
            hitches += count
    if not all(isfinite(x) and x > 0 for values in (base, present, memory) for x in values):
        raise ValueError('invalid interval or VRAM')
    if len(base) < 1000 or sum(present) < 60000:
        raise ValueError('need >=1000 real frames and >=60s of measurements')
    if abs(sum(base)-sum(present)) > max(base)*2:
        raise ValueError('base and presentation windows differ')
    def stats(ms):
        worst = sorted(ms,reverse=True)
        return [1000/fmean(ms),*(1000/fmean(worst[:ceil(len(ms)*share)]) for share in (.01,.001))]
    return stats(base),stats(present),max(memory),hitches


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder',type=Path)
    parser.add_argument('--template',action='store_true')
    parser.add_argument('--base',type=int,default=60)
    parser.add_argument('--present',type=int,default=120)
    args=parser.parse_args()
    if args.template:
        args.folder.mkdir(parents=True,exist_ok=True)
        for name in scenarios():
            path=args.folder/(name+'.csv')
            if not path.exists(): path.write_text('PresentMs,BaseMs,VRAMMiB,PSOHitches\n')
        return 0
    writer=csv.writer(sys.stdout)
    writer.writerow(['Scenario','Result','BaseFPS','Base1Low','Base0.1Low','PresentFPS',
                     'Present1Low','Present0.1Low','PeakVRAMMiB','PSOHitches','Reason'])
    failed=False
    for name in scenarios():
        try:
            base,present,memory,hitches=measure(args.folder/(name+'.csv'))
        except (OSError,ValueError,TypeError,KeyError,AttributeError) as error:
            writer.writerow([name,'UNMEASURED',*['']*8,str(error)])
            failed=True
            continue
        # A good mean alone isn't a pass: check both lower percentiles too.
        passed=min(base)>=args.base and min(present)>=args.present and hitches==0
        failed |= not passed
        writer.writerow([name,'PASS' if passed else 'FAIL',*(f'{x:.3f}' for x in base+present),memory,hitches,''])
    return int(failed)


if __name__=='__main__': sys.exit(main())
