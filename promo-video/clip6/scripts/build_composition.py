from pathlib import Path
import wave,re
P=Path(__file__).resolve().parents[1]
with wave.open(str(P/'assets/announcer.wav'))as w:vd=w.getnframes()/w.getframerate()
style="""@font-face{font-family:'Promo';src:url('assets/fonts/DejaVuSansCondensed-Bold.ttf')}#root{position:relative;width:100%;height:100%;font-family:'Promo';color:#f3f1e4}*{box-sizing:border-box}#safe{position:absolute;left:670px;right:670px;top:220px;bottom:150px;text-align:center;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px}#brand{font-size:80px;line-height:.99;letter-spacing:1px}#brand div{white-space:nowrap}#modes{font-size:47px;color:#b8e574}#ranked{font-size:28px;line-height:1.25;color:#b8e574}#cta{font-size:68px;letter-spacing:1px;background:#b8e574;color:#101c19;padding:10px 26px}#url{font-size:37px;white-space:nowrap}#line{width:150px;height:4px;background:#b8e574}"""
body='<div id="safe"><div id="brand" data-var-text="brand"><div>HSG BATTLE</div><div>ARENA</div></div><div id="modes" data-var-text="modes">PvE · PvP</div><div id="ranked" data-var-text="ranked">RANKED — CONCEPT PREVIEW</div><div id="line"></div><div id="cta" data-var-text="cta">PLAY NOW</div><div id="url" data-var-text="url">afp.mclement.ch/game</div></div>'
(P/'compositions/endcard.html').write_text('<template><style>'+style+'</style><div id="root" data-composition-id="endcard" data-width="1920" data-height="1080" data-hold="Stable final CTA, full81frames">'+body+'</div><script>const tl=gsap.timeline({paused:true});window.__timelines["endcard"]=tl;</script></template>')
h='''<!doctype html><html lang="en"><head><meta charset="utf-8"><script src="assets/gsap.min.js"></script><style>*{margin:0;padding:0;box-sizing:border-box}html,body{width:1920px;height:1080px;background:#101c19;overflow:hidden}#root{width:100%;height:100%;position:relative}.clip{position:absolute;inset:0}video{width:100%;height:100%;object-fit:cover}#shards{z-index:3}#shards svg{width:100%;height:100%}#endcard{z-index:5;background:#101c19}#disclose{z-index:2;position:absolute;bottom:110px;left:680px;font-family:'Promo';font-size:28px;color:#f3f1e4;background:#101c19;padding:10px 18px;inset:auto auto 110px 680px}@font-face{font-family:'Promo';src:url('assets/fonts/DejaVuSansCondensed-Bold.ttf')}</style></head><body><div id="root" data-composition-id="clip6" data-duration="5" data-fps="30" data-width="1920" data-height="1080">'''
for id,src,start,dur,offset in [('chalk','native-library.mp4',0,.4,0),('beer','trischli-source.mp4',.4,.4,1.3),('guard','mensa-source.mp4',.8,.4,1.2),('roster','native-lineup.mp4',1.2,1.1,0)]:h+=f'<video id="{id}" class="clip" src="assets/{src}" muted playsinline data-start="{start}" data-duration="{dur}" data-media-start="{offset}" data-track-index="0"></video>'
h+='<div id="disclose" class="clip" data-start="0" data-duration="2.3" data-track-index="1">CINEMATIC</div>'
# Exact last-shard geometry/positions from approved Clip5 timeline, then contract toward roster accent lights.
h+='<div id="shards" class="clip" data-start="0" data-duration="1.6" data-track-index="2" aria-hidden="true"><svg viewBox="0 0 1920 1080"><g transform="translate(660 220)">'
polys=['300,15 285,185 130,140','300,15 470,140 315,185','470,140 555,355 330,225','555,355 300,295 330,225','300,295 45,355 270,225','45,355 130,140 285,185']
cols=['#eec36c','#82cfff','#b8e574','#a8edd6','#ff83e1','#ff6c62']
for i in range(6):h+=f'<g id="shard-{i}"><polygon fill="{cols[i]}" points="{polys[i]}"/></g>'
h+='</g></svg></div><div id="endcard" class="clip" data-composition-id="endcard" data-composition-src="compositions/endcard.html" data-start="2.3" data-duration="2.7" data-width="1920" data-height="1080" data-track-index="3" data-track-kind="graphics" data-hold="Full stable2.7sec"></div>'
for id,src,start,dur,vol,tr in [('music-bed','music-carved.wav',0,5,.65,4),('narration','announcer.wav',1.25,vd,1,5),('action-sfx','action-effects.wav',0,5,.6,6),('transition-sfx','transition-effects.wav',0,5,.6,7)]:h+=f'<audio id="{id}" src="assets/{src}" data-start="{start}" data-duration="{dur}" data-volume="{vol}" data-track-index="{tr}"></audio>'
h+='</div><script>const tl=gsap.timeline({paused:true});const dest=[[-520,-80],[-300,-15],[-105,50],[105,50],[300,-15],[520,-80]];for(let i=0;i<6;i++){tl.fromTo("#shard-"+i,{x:dest[i][0],y:dest[i][1],rotation:(i-2.5)*12,scale:.6,svgOrigin:"300 200"},{x:dest[i][0]*.8,y:dest[i][1]+85,scale:.09,rotation:0,duration:1.45,ease:"power2.inOut"},0);tl.to("#shard-"+i,{opacity:0,duration:.15},1.45);}window.__timelines["clip6"]=tl;</script></body></html>'
(P/'index.html').write_text(h)

# Keep root structure editorial; SVG continuation lives in its own composition.
h=(P/'index.html').read_text()
a=h.index('<div id="shards"');b=h.index('</div>',a)+6
svg=re.search(r'<svg.*</svg>',h[a:b]).group(0)
a0=h.index('<script>const tl=');b0=h.index('</script>',a0)+9
script=h[a0:b0].replace("clip6", "shard-continuity")
(P/'compositions/shard-continuity.html').write_text('<template><style>#root{position:relative;width:100%;height:100%}svg{width:100%;height:100%}</style><div id="root" data-composition-id="shard-continuity" data-width="1920" data-height="1080">'+svg+'</div>'+script+'</template>')
h=h[:a]+h[a:b].replace(h[a:b],'<div id="shards" class="clip" data-composition-id="shard-continuity" data-composition-src="compositions/shard-continuity.html" data-start="0" data-duration="1.6" data-width="1920" data-height="1080" data-track-index="2" data-track-kind="graphics"></div>')+h[b:]
h=re.sub(r'<script>const tl=.*?</script>', '<script>const tl=gsap.timeline({paused:true});window.__timelines["clip6"]=tl;</script>',h)
(P/'index.html').write_text(h)
