from pathlib import Path
root=Path(__file__).resolve().parent
s=(root/'index.html').read_text()
p=s.replace('<title>TGG Sound Studio 2027</title>','<title>TGG Piano 2027</title>').replace('<body>','<body class="piano-only">').replace('<b>SOUND STUDIO</b>','<b>PIANO</b>').replace('2027 · PRODUCTION EDITION V0.2','2027 · GRAND KEYS')
p=p.replace('</style>','''
.piano-only .header .bar,.piano-only .project,.piano-only .transport,.piano-only .main>.panel:not(:last-child),.piano-only .side,.piano-only [data-lab],.piano-only #pianoToTrack,.piano-only .keyboard{display:none!important}
.piano-only .workspace{display:block;max-width:1100px;padding:18px}.piano-only .main>.panel:last-child{margin:0}.piano-only .piano-keys{height:240px}.piano-only .lab{padding:20px}.piano-only .brand b{font-size:21px}.piano-only .foot{max-width:1100px}.piano-only .panel-head h2{font-size:18px}.piano-only .pianokey .key-name{font-size:12px}
@media(max-width:560px){.piano-only .workspace{padding:8px}.piano-only .lab{padding:9px}.piano-only .piano-keys{height:180px}.piano-only .pianokey .key-name{font-size:8px}}
</style>''',1)
p=p.replace('<h2>Production Lab</h2>','<h2>Keyboard &amp; recording</h2>').replace('Ready. Import your own audio or record a microphone.','Ready. Play the keys, capture a take, and save WAV.')
(root/'piano.html').write_text(p)
