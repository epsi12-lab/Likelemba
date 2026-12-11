import os, subprocess, json, pathlib
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

GREEN='#1F5C3F'; GOLD='#C9A227'; SLATE='#4A524E'; WHITE='#FFFFFF'; INK='#1F2420'
# Logo D, recentré verticalement dans un carré 48x48
DY=1.55
DOTS=[(39.2,20,5.5),(33.4,37.9,5.5),(14.6,37.9,5.5),(8.8,20,5.5)]
GOLDDOT=(24,8.5,7)
def mark(dot, gold=GOLD, tx=0, ty=0, s=1.0):
    g=f'<g transform="translate({tx} {ty}) scale({s})">'
    for x,y,r in DOTS: g+=f'<circle cx="{x}" cy="{y+DY}" r="{r}" fill="{dot}"/>'
    x,y,r=GOLDDOT; g+=f'<circle cx="{x}" cy="{y+DY}" r="{r}" fill="{gold}"/>'
    return g+'</g>'
def svg(w,h,body): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>\n'

# Mot « likelemba » en contours (Plus Jakarta Sans SemiBold)
font=TTFont(str(pathlib.Path(__file__).parent.parent / 'assets/fonts/PlusJakartaSans-SemiBold.ttf'))
gs=font.getGlyphSet(); cmap=font.getBestCmap(); upm=font['head'].unitsPerEm
def word(text, size, x0, base, fill):
    sc=size/upm; pen=SVGPathPen(gs); x=0
    for ch in text:
        gn=cmap[ord(ch)]
        tp=TransformPen(pen,(sc,0,0,-sc,x0+x*sc,base))
        gs[gn].draw(tp); x+=gs[gn].width
    return f'<path fill="{fill}" d="{pen.getCommands()}"/>', x*sc
_,ww=word('likelemba',40,0,0,'#000')

out=pathlib.Path(__file__).parent / 'svg'; out.mkdir(exist_ok=True)
def W(name, content): (out/name).write_text(content)
W('logo_mark.svg', svg(48,48,mark(GREEN)))
W('logo_mark_white.svg', svg(48,48,mark(WHITE)))
W('logo_icon.svg', svg(48,48,f'<rect width="48" height="48" rx="11" fill="{GREEN}"/>'+mark(WHITE,tx=9.6,ty=9.6,s=0.6)))
# Logo complet : marque 48 + 12 d'espace + mot de 40 px (hauteur 56)
for name,dot,txt in [('logo_full.svg',GREEN,INK),('logo_full_white.svg',WHITE,WHITE)]:
    p,w=word('likelemba',40,64,41,txt)
    W(name, svg(round(64+w+2),56,mark(dot,ty=4)+p))
# Icônes carrées sans transparence (iOS, store), pleine surface verte
W('icon_square.svg', svg(1024,1024,f'<rect width="1024" height="1024" fill="{GREEN}"/>'+mark(WHITE,tx=152,ty=152,s=720/48)))
W('icon_rounded.svg', svg(1024,1024,f'<rect width="1024" height="1024" rx="230" fill="{GREEN}"/>'+mark(WHITE,tx=152,ty=152,s=720/48)))
# Écran de démarrage iOS : marque blanche et or
W('splash_mark.svg', svg(48,48,mark(WHITE)))
print('ok', round(ww))

# Logo empilé : points au-dessus du nom (écrans de démarrage, présentation)
for name,dot,txt in [('logo_stacked.svg',GREEN,INK),('logo_stacked_white.svg',WHITE,WHITE)]:
    _,w=word('likelemba',40,0,0,'#000')
    W_=w+24
    p,_=word('likelemba',40,(W_-w)/2,162,txt)
    W(name, svg(round(W_),174,mark(dot,tx=(W_-105.6)/2,ty=0,s=2.2)+p))
# Nom seul, blanc, pour l'image de marque d'Android 12 (200 x 80 dp)
p,w=word('likelemba',40,(200-188)/2,52,WHITE)
W('splash_branding.svg', svg(200,80,p))
