"""Run python3 tools/bake-cockpit.py http://localhost:5309 with Vite running."""
import base64
import gzip
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as tools:
    browser=tools.chromium.launch(executable_path='/usr/bin/chromium',headless=True)
    page=browser.new_page()
    page.goto(sys.argv[1]+'/game.webmanifest')
    size=page.evaluate("""async()=>{ const m=await import('/tools/bake-cockpit.js')
      const {loadGlove}=await import('/hand-shape.js')
      await loadGlove()
      window.result=m.bake()
      return result.length
    }""")
    data=bytearray()
    for i in range(0,size,49152):
        data.extend(base64.b64decode(page.evaluate("i=>btoa(String.fromCharCode(...result.subarray(i,i+49152)))",i)))
    browser.close()
assert len(data)==size
dest=Path(__file__).resolve().parents[1]/'TripleAmeat-Unity/Assets/Resources/Driver.bytes'
dest.write_bytes(gzip.compress(data,mtime=0))
print(size,dest.stat().st_size)
