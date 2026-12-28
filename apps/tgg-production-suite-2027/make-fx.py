from pathlib import Path
root=Path(__file__).resolve().parent
s=(root/'index.html').read_text()
p=s.replace('<title>TGG Sound Studio 2027</title>','<title>TGG FX Lab 2027</title>').replace('<body>','<body class="fx-only">').replace('<b>SOUND STUDIO</b>','<b>FX LAB</b>').replace('2027 · PRODUCTION EDITION V0.2','2027 · STEREO PROCESSING')
p=p.replace('let tracks=[createTrack(\'Lead vocal\',0),createTrack(\'Ad-libs\',1),createTrack(\'Instrumental\',2)]','let tracks=[createTrack(\'FX input\',0)]').replace("tracks=[createTrack('Lead vocal',0),createTrack('Ad-libs',1),createTrack('Instrumental',2)]","tracks=[createTrack('FX input',0)]")
p=p.replace('</style>','.fx-only [data-lab="piano"],.fx-only [data-lab="beat"]{display:none!important}.fx-only #lab-piano{display:none!important}.fx-only .record{display:none!important}</style>',1)
p=p.replace('id="lab-piano" class="lab"','id="lab-piano" class="lab" hidden').replace('id="lab-vocal" class="lab" hidden','id="lab-vocal" class="lab"').replace('data-lab="vocal">','data-lab="vocal" class="active">').replace('<h2>Production Lab</h2>','<h2>Offline processors &amp; presets</h2>')
p=p.replace("Ready. Import your own audio or record a microphone.","Ready. Import a recording, apply effects, and export a new WAV.")
(root/'fx.html').write_text(p)
