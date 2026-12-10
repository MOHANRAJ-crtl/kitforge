"""Run with the local Vite server and a Playwright Chromium browser."""
import os
from playwright.sync_api import sync_playwright,expect
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1360,'height':850});p.goto('http://127.0.0.1:5173/studio/cricket-1?look=atlas');p.locator('.viewport canvas').wait_for()
 btn=lambda name:p.get_by_role('button',name=name,exact=True)
 expect(btn('Atlas')).to_have_attribute('aria-pressed','true')
 btn('Relay').click();btn('Gradient').click();p.get_by_role('slider').fill('0.65');p.get_by_label('Reverse direction').check()
 expect(p.locator('option[value="cricket-4"]')).to_have_count(0)
 p.get_by_label('Kit garment').select_option('cricket-3');btn('Colours').click();expect(btn('Waistband')).to_be_visible()
 expect(p.get_by_label('HEX',exact=True)).to_have_value('#d95b32')
 p.get_by_label('Kit garment').select_option('cricket-1');btn('Gradient').click();expect(p.get_by_role('slider')).to_have_value('0.65');expect(p.get_by_label('Reverse direction')).to_be_checked()
 p.goto('http://127.0.0.1:5173/shop');p.locator('img[src*="/art/products/"]').first.wait_for()
 print('Campaign template selection, gradient, coordinated product switch, independent draft restoration and standalone trousers passed.')
