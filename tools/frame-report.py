"""python tools/frame-report.py BEFORE_DIR AFTER_DIR REPORT_DIR (Pillow)."""
from pathlib import Path
from statistics import mean
import json, sys, csv
from PIL import Image, ImageDraw, ImageFont

before, after, out = map(Path, sys.argv[1:])
out.mkdir(exist_ok=True, parents=True)
canvas = Image.new('RGB', (1420,1270),'#101620')
draw = ImageDraw.Draw(canvas)
font = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
def text(x,y,value,size=20,ink='#dce6f1'):
    draw.text((x,y),value,fill=ink,font=ImageFont.truetype(font,size))

columns = ['revision','preset','run','frames','fps','low1','p50','p95','p99','over33','over50','physics','ai','submit','calls','triangles','textures','geometries','width','heap','readyMs']
text(46,24,'TRIPLE A    /    SPA    +    CLEAR    /    640 x 360    /    WEBGL 2',28)
text(46,68,'Headless Chromium   •   SwiftShader CPU rendering   •   three 60 s windows per preset   •   not device FPS',18,'#93a9c3')
for i,(root,label) in enumerate(((before,'BEFORE'),(after,'AFTER'))):
    text(46+690*i,112,label+'    /    MEDIUM',18)
    canvas.paste(Image.open(root/'medium.png').convert('RGB'),(46+690*i,145))
with (out/'frames.csv').open('w',newline='') as file:
    writer=csv.writer(file);writer.writerow(columns)
    for row,quality in enumerate(('medium','auto')):
        origin=545+row*350
        text(46,origin,quality.upper()+'    /    FRAME INTERVALS, ms',19)
        datasets=[]
        for i,(root,label,color) in enumerate(((before,'Before','#ffa771'),(after,'After','#65d5ff'))):
            data=json.loads((root/(quality+'.json')).read_text())
            values=data['results']; intervals=[]
            for j,run in enumerate(values):
                trace=json.loads((root/(quality+'-trace-'+str(j)+'.json')).read_text())
                intervals.append([b[0]-a[0] for a,b in zip(trace,trace[1:])]);run['readyMs']=data['readyMs']
                writer.writerow([label,quality,j+1]+[run[k][1] if isinstance(run[k],list) else run[k] for k in columns[3:]])
            datasets.append((color,intervals))
            # Means across runs, not percentiles of pooled frames.
            fields=['fps','low1','p95','p99','calls','triangles','width']
            averages=[mean(r[k][1] if isinstance(r[k],list) else r[k] for r in values) for k in fields]
            print(quality,label,*(f'{x:.2f}' for x in averages))
            text(560,origin+24*i,('%-7s  %.2f fps    1%% low %.2f    P95 %.0f    P99 %.0f    buffer %.0f px')%(label,*averages[:4],averages[-1]),18,color)
        scale=max(v for _,runs in datasets for run in runs for v in run)
        for j in range(3):
            x0=96+435*j; y0=origin+278
            for k in range(3):
                y=y0-100*k
                draw.line([x0,y,x0+400,y],fill='#354259')
                if j==0:text(32,y-12,str(round(k*scale/2)),15)
            text(x0+154,y0+13,'RUN '+str(j+1)+'   /   60 s',14)
            for color,runs in datasets:
                elapsed=0;points=[]
                for v in runs[j]:
                    elapsed+=v;points.append((x0+elapsed/150,y0-200*v/scale))
                draw.line(points,fill=color,width=2)
text(46,1230,'Values: mean of three runs. Auto changes internal resolution. Shared machine load varied; use raw traces for comparison.',16,'#a0b1c9')
canvas.save(out/'frames.png')
