"""Run while the local Vite server is up. Reuse the game's original Canvas atlases."""
from pathlib import Path
from base64 import b64decode
from shutil import which
from sys import argv
from playwright.sync_api import sync_playwright

assets = Path(__file__).resolve().parents[1] / 'TripleAmeat-Unity/Assets/Resources'
port = int(argv[1]) if len(argv)>1 else 5173


def expose(route):
    response = route.fetch()
    route.fulfill(response=response,body=response.text()+'\nexport {boards, signs};\n')


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=which('chromium'),headless=True)
    for course in ['spa','yas','monaco','silverstone','suzuka']:
        page = browser.new_page()
        page.route('**/scenery.js*',expose)
        page.route('**/export.html*',lambda r:r.fulfill(content_type='text/html',body='<html></html>'))
        page.goto(f'http://127.0.0.1:{port}/export.html?circuit={course}')
        pair = page.evaluate("""async course=>{
          const {boards,signs}=await import('/scenery.js')
          const img=new Image()
          img.src='/sponsors-'+course+'.webp'
          await img.decode()
          return [boards(img,4),signs()].map(t=>t.image.toDataURL("image/jpeg",.95).split(',')[1])
        }""",course)
        for key, raw in zip(['Boards','Signs'],pair):
            (assets / (course+key+'.jpg')).write_bytes(b64decode(raw))
        print(course,flush=True)
        page.close()
    browser.close()
