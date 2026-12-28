import asyncio, contextlib, math, os, pathlib, struct, tempfile, threading, wave
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright, expect
ROOT=pathlib.Path(__file__).resolve().parent.parent
with contextlib.chdir(ROOT):
    server=ThreadingHTTPServer(('127.0.0.1',0),SimpleHTTPRequestHandler)
    host=f'http://127.0.0.1:{server.server_port}'
    threading.Thread(target=server.serve_forever,daemon=True).start()
    async def main():
        with tempfile.TemporaryDirectory() as tmp:
            td=pathlib.Path(tmp); fixture=td/'fixture.wav'
            with wave.open(str(fixture),'wb') as w:
                w.setnchannels(1);w.setsampwidth(2);w.setframerate(44100)
                w.writeframes(b''.join(struct.pack('<h',int(9000*math.sin(2*math.pi*430*i/44100))) for i in range(44100*2)))
            async with async_playwright() as p:
                browser=await p.chromium.launch(headless=True,args=['--no-sandbox','--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
                ctx=await browser.new_context(viewport={'width':1440,'height':900},accept_downloads=True,permissions=['microphone','camera'])
                page=await ctx.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                await page.goto(host+'/index.html')
                await expect(page.locator('#trackCount')).to_have_text('3 tracks')
                await page.locator('#fileInput').set_input_files(str(fixture))
                await expect(page.locator('#status')).to_contain_text('Imported 1')
                assert await page.locator('.clip').count()==1
                await page.locator('#play').click();await expect(page.locator('#play')).to_contain_text('Pause')
                await page.wait_for_timeout(300)
                assert (await page.locator('#metertext-master').text_content())!='−∞'
                await page.locator('#play').click();await page.evaluate('TGG_TEST.seek(1)')
                await page.locator('#splitClip').click()
                assert await page.locator('.clip').count()==2
                await page.evaluate('TGG_TEST.seek(1.5)')
                await page.locator('#trimEnd').click()
                assert abs((await page.evaluate('TGG_TEST.snapshot()'))['length']-1.5)<.02
                measure="""async()=>{const b=await TGG_TEST.renderOffline();return Math.sqrt(b.getChannelData(0).reduce((s,x)=>s+x*x,0)/b.length)}"""
                dry=await page.evaluate(measure);assert dry>.03
                await page.locator('#vocalPreset').click()
                wet=await page.evaluate(measure);assert abs(dry-wet)>.001,(dry,wet)
                await page.locator('#profiles [data-profile="Bass"]').click()
                bass_export=await page.evaluate(measure);assert abs(bass_export-wet)<1e-6
                await page.locator('#mono').click();await page.locator('#monitorMute').click()
                await page.locator('#masterPreset').click()
                async with page.expect_download() as d:await page.locator('#exportBtn').click()
                dl=await d.value;await dl.save_as(str(td/'mix.wav'))
                with wave.open(str(td/'mix.wav'),'rb') as out:
                    assert out.getnchannels()==2 and out.getframerate()==44100 and out.getnframes()>44100
                async with page.expect_download() as d:await page.locator('#saveSession').click()
                dl=await d.value;await dl.save_as(str(td/'session.tggsession'))
                page.once('dialog',lambda d:d.accept());await page.locator('#newSession').click()
                assert await page.locator('.clip').count()==0
                await page.locator('#sessionInput').set_input_files(str(td/'session.tggsession'));await expect(page.locator('#status')).to_contain_text('Session restored')
                assert await page.locator('.clip').count()==2
                # Piano capture by on-screen key, tuning and native WAV path.
                await page.locator('#pianoCapture').click()
                key=page.locator('#keys [data-midi="69"]');await key.scroll_into_view_if_needed();box=await key.bounding_box();assert box
                await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']*.85);await page.mouse.down();await page.wait_for_timeout(220);await page.mouse.up()
                await page.locator('#pianoCapture').click();await expect(page.locator('#pianoStatus')).to_contain_text('1 note(s)')
                async with page.expect_download() as d:await page.locator('#pianoWav').click()
                dl=await d.value;await dl.save_as(str(td/'piano.wav'))
                await page.locator('#pianoToTrack').click();await expect(page.locator('#status')).to_contain_text('TGG Piano added')
                await page.locator('[data-lab=beat]').click()
                await page.locator('[data-drum="0"][data-step="0"]').click()
                await page.locator('[data-drum="1"][data-step="4"]').click()
                await page.locator('#beatPlay').click();await expect(page.locator('#beatPlay')).to_contain_text('Stop preview')
                await page.locator('#beatPlay').click();await page.locator('#beatToTrack').click()
                await expect(page.locator('#status')).to_contain_text('TGG Drums added')
                # Verify v0.2 preserves captured note data, reference tuning and step-grid state.
                await page.locator('[data-lab=piano]').click()
                await page.locator('#tuning').select_option('432')
                async with page.expect_download() as d: await page.locator('#saveSession').click()
                saved=await d.value;await saved.save_as(str(td/'lab.tggsession'))
                review=await ctx.new_page();review.on('pageerror',lambda e:errors.append(str(e)))
                await review.goto(host+'/index.html')
                await review.locator('#sessionInput').set_input_files(str(td/'lab.tggsession'))
                await expect(review.locator('#status')).to_have_text('Session restored.')
                await expect(review.locator('#pianoStatus')).to_have_text('1 note(s) restored.')
                assert await review.locator('#tuning').input_value()=='432'
                await review.locator('[data-lab=beat]').click()
                await expect(review.locator('[data-drum="0"][data-step="0"]')).to_have_attribute('aria-pressed','true')
                await review.close()
                await page.bring_to_front()
                await page.locator('.clip').first.click()
                await page.locator('[data-lab=vocal]').click()
                await page.locator('[data-dsp=gate]').click();await expect(page.locator('#dspStatus')).to_contain_text('Gate copy created')
                await page.locator('.clip').first.click()
                await page.locator('[data-dsp=pitch]').click();await expect(page.locator('#dspStatus')).to_contain_text('Pitch Assist copy created',timeout=15000)
                await page.locator('.clip').first.click()
                await page.locator('[data-dsp=deess]').click();await expect(page.locator('#dspStatus')).to_contain_text('De-ess copy created')
                await page.locator('[data-lab=star]').click();await page.locator('#analyzeMix').click()
                await expect(page.locator('#applyMix')).to_be_enabled();await page.locator('#applyMix').click()
                await expect(page.locator('#status')).to_contain_text('Star Mix applied')
                await page.locator('#record').click();await expect(page.locator('#record')).to_contain_text('Finish take',timeout=8000)
                await page.wait_for_timeout(1000);await page.locator('#record').click();await expect(page.locator('#status')).to_contain_text('Microphone take added',timeout=10000)
                await page.set_viewport_size({'width':390,'height':844});await page.wait_for_timeout(200)
                assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth'),await page.evaluate('([document.documentElement.scrollWidth,innerWidth])')
                assert not errors,errors
                await page.close()
                camera=await ctx.new_page();camera.on('pageerror',lambda e:errors.append(str(e)));await camera.goto(host+'/cctv.html')
                await expect(camera.locator('#liveBadge')).to_have_text('OFFLINE')
                await camera.locator('#start').click();await expect(camera.locator('#liveBadge')).to_contain_text('LIVE',timeout=10000)
                await camera.wait_for_function('document.querySelector("#live").videoWidth>0')
                await camera.locator('#snapshot').click();await expect(camera.locator('#eventCount')).to_have_text('1 / 40')
                await camera.locator('#record').click();await expect(camera.locator('#liveBadge')).to_contain_text('REC')
                await camera.wait_for_timeout(1300);await camera.locator('#record').click()
                await expect(camera.locator('#eventCount')).to_have_text('2 / 40',timeout=10000)
                await camera.locator('#motion').check()
                await expect(camera.locator('#motionState')).to_have_text('Monitoring')
                await camera.locator('#stop').click();await expect(camera.locator('#liveBadge')).to_have_text('OFFLINE')
                assert await camera.evaluate('TGG_CCTV_TEST.snapshot().active===false')
                await camera.set_viewport_size({'width':390,'height':844});assert await camera.evaluate('document.documentElement.scrollWidth<=innerWidth')
                assert not errors,errors
                print('PASS: real Chromium playback/meter, clip edit, offline FX and monitor isolation, WAV, session restore, piano, drums, DSP copies, Star Mix, simulated microphone/camera recording, and mobile viewport layout.')
                await browser.close()
    try:asyncio.run(main())
    finally: server.shutdown();server.server_close()
