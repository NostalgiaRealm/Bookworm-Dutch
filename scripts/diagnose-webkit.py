#!/usr/bin/env python3
"""Run a real WebKitGTK view with isolated ephemeral browser data."""
import datetime, json, os, pathlib, subprocess, sys
import gi
gi.require_version('Gtk', '3.0')
gi.require_version('WebKit2', '4.1')
from gi.repository import Gtk, WebKit2, GLib, Gdk

project = pathlib.Path(__file__).resolve().parents[1]
os.chdir(project)
source = subprocess.check_output(['node', '--input-type=module', '-e', "import{createRequire}from'node:module';const require=createRequire(import.meta.url);console.log(require('./electron/smoke.cjs').exerciseGame.toString())"], text=True)
context = WebKit2.WebContext.new_ephemeral()
view = WebKit2.WebView.new_with_context(context)
window = Gtk.Window()
window.set_default_size(390, 844)
window.add(view)
report = {'status': 'failed', 'createdAtUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'platform': 'WebKitGTK Linux', 'engineVersion': f'{WebKit2.get_major_version()}.{WebKit2.get_minor_version()}.{WebKit2.get_micro_version()}', 'ephemeralBrowserData': True, 'trustedStartClick': True}
stage = 0
running = False
finished = False
layout = """(()=>{const state=window.bookworm.getState();const rects=[...document.querySelectorAll('[data-tile]')].map(e=>e.getBoundingClientRect());return {width:innerWidth,height:innerHeight,tileCount:rects.length,minWidth:Math.min(...rects.map(r=>r.width)),minHeight:Math.min(...rects.map(r=>r.height)),inside:rects.every(r=>r.x>=-.5&&r.y>=-.5&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5),gameId:state.gameId,score:state.score,letters:state.board.map(t=>t.letter).join('')}})()"""

def evaluate(js, callback):
    def done(webview, result, _):
        try: callback(webview.evaluate_javascript_finish(result))
        except Exception as error: finish(str(error))
    view.evaluate_javascript(js, -1, None, None, None, done, None)

def finish(error=None):
    global finished
    if finished: return
    finished = True
    if error: report['error'] = error
    else: report['status'] = 'passed'
    (project / 'docs/webkit-validation.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps(report, indent=2), flush=True)
    Gtk.main_quit()

def snapshot(filename, continuation):
    def done(webview, result, _):
        try:
            surface = webview.get_snapshot_finish(result)
            surface.write_to_png(str(project / 'docs' / filename))
            continuation()
        except Exception as error: finish(str(error))
    view.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, done, None)

def start_phase(js):
    global running
    running = True
    evaluate("window.__bookwormProbe={pending:true};(async()=>{" + js + "})().then(value=>window.__bookwormProbe={value}).catch(error=>window.__bookwormProbe={error:String(error.message)+'\\n'+String(error.stack||error)});null", lambda _: None)

def loaded(webview, event):
    if event != WebKit2.LoadEvent.FINISHED or finished: return
    if stage == 0:
        def click_title():
            Gdk.test_simulate_button(view.get_window(), 190, 400, 1, Gdk.ModifierType(0), Gdk.EventType.BUTTON_PRESS)
            Gdk.test_simulate_button(view.get_window(), 190, 400, 1, Gdk.ModifierType(0), Gdk.EventType.BUTTON_RELEASE)
            start_phase(f"const pause=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&!document.getElementById('profile-form');i++)await pause(100);if(!document.getElementById('profile-form'))throw Error('Trusted title click failed');document.getElementById('player-name').value='Desktop validatie';document.getElementById('profile-form').requestSubmit();await pause(100);document.getElementById('control-classic').click();const exercise={source};const tutorial=await exercise(null,true);const gameplay=await exercise();await pause(4000);for(let i=0;i<8;i++){{const okay=document.getElementById('okay');if(!okay)break;okay.click();await pause(100)}}return {{tutorial,gameplay,layout:{layout},scriptSources:[...document.scripts].map(s=>s.src).filter(Boolean)}};")
            return False
        GLib.timeout_add(1200, click_title)
    elif stage == 2:
        def resume_game():
            Gdk.test_simulate_button(view.get_window(), 300, 180, 1, Gdk.ModifierType(0), Gdk.EventType.BUTTON_PRESS)
            Gdk.test_simulate_button(view.get_window(), 300, 180, 1, Gdk.ModifierType(0), Gdk.EventType.BUTTON_RELEASE)
            start_phase(f"const pause=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100&&window.bookworm.getScreen()!=='menu';i++)await pause(100);if(window.bookworm.getScreen()!=='menu')throw Error('Trusted resume click failed');document.getElementById('control-classic').click();document.getElementById('yes').click();const exercise={source};return await exercise({json.dumps(report['gameplay'])});")
            return False
        GLib.timeout_add(1200, resume_game)

def received(value):
    global stage, running
    result = json.loads(value.to_string())
    if result.get('pending'): return
    running = False
    if result.get('error'): finish(result['error']); return
    result = result.get('value')
    if stage == 0:
        report.update(result)
        mobile = report['layout']
        if mobile['tileCount'] != 52 or not mobile['inside'] or min(mobile['minWidth'], mobile['minHeight']) < 44:
            finish('Portrait hit targets fail size or viewport check'); return
        def rotate():
            global stage
            stage = 1
            window.resize(844, 390)
            GLib.timeout_add(900, lambda: (start_phase('return ' + layout), False)[1])
        snapshot('webkit-portrait.png', rotate)
    elif stage == 1:
        report['landscape'] = result
        if result['width'] <= result['height'] or any(result[key] != report['layout'][key] for key in ['gameId','score','letters']):
            finish('Rotation changed game state or layout failed'); return
        def reload():
            global stage
            stage = 2
            view.reload()
        snapshot('webkit-landscape.png', reload)
    elif stage == 2:
        report['reload'] = result
        stage = 3
        start_phase("const context=new AudioContext();const formats={};for(const extension of ['ogg','mp3']){const buffer=await context.decodeAudioData(await(await fetch('/assets/sounds/appear2.'+extension)).arrayBuffer());formats[extension]=buffer.duration}await context.close();return formats")
    elif stage == 3:
        report['audioFormats'] = result
        finish()

def poll():
    if finished: return False
    if running: evaluate('JSON.stringify(window.__bookwormProbe||{pending:true})', received)
    return True

view.connect('load-changed', loaded)
view.connect('load-failed', lambda _view, _event, uri, error: (finish(f'{uri}: {error}'), False)[1])
window.show_all()
view.load_uri(os.environ.get('BOOKWORM_TEST_URL', 'http://127.0.0.1:4173/'))
GLib.timeout_add(250, poll)
GLib.timeout_add_seconds(60, lambda: (finish('WebKit diagnostic timed out'), False)[1])
Gtk.main()
sys.exit(0 if report['status'] == 'passed' else 1)
