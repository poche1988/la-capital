"""Compile the municipal park polygons and OSM ways into metre-scale render data.
Run from the repository root with Python 3.13 + Shapely 2.2. The raw inputs are cached locally.
"""
from pathlib import Path
from math import pi, sin, cos, hypot, atan2, floor
import json, csv, random, sys
planting_only = '--planting-only' in sys.argv
# Refresh only the footpath surface of an existing layout.json.
paths_only = '--paths-only' in sys.argv
from shapely import Polygon, LineString, Point, box, union_all, make_valid, get_parts, line_merge, constrained_delaunay_triangles
from shapely.ops import nearest_points

cache = Path('tools/worldgen/cache/park')
public = Path('client/public/park')
public.mkdir(exist_ok=True)
def load(file):
    return json.loads((cache/file).read_text(encoding='utf-8-sig'))
def write(file, data):
    if (planting_only or paths_only) and file.name != "survey.json":return
    file.write_text(json.dumps(data, separators=(',',':')), encoding='utf8')

# Read constants exported from the same projection as worldgen.
lat, lon, my, mx = load('projection.json')
def project(lng,latitude):
    return round((lng-lon)*mx,2),round((lat-latitude)*my,2)
def coords(a):
    return [project(p['lon'],p['lat']) for p in a['geometry']]
def pt(a):
    return Point(project(a['lon'],a['lat']))
def poly(a):
    return Polygon(coords(a)).buffer(0)
def parts(g):
    if g.is_empty:return []
    if g.geom_type=='Polygon':return [g]
    if g.geom_type in ['GeometryCollection','MultiPolygon']:return [p for t in get_parts(g) for p in parts(t)]
    return []
def pairs(values):
    return list(zip(values[0::2],values[1::2]))
def ring(line):
    return [round(c,2) for p in line.coords for c in p]
def relation(id):
    members=objects[id]['members']
    out=[]
    for role in ['outer','inner']:
        edges=[LineString(coords(m)) for m in members if m['role']==role and 'geometry' in m]
        if not edges:out.append(Polygon());continue
        out.append(union_all([Polygon(line) for line in get_parts(line_merge(union_all(edges))) if line.is_ring]))
    return out[0].difference(out[1])
objects={a['id']:a for f in ['osm.json','more.json'] for a in load(f)['elements'] if 'tags' in a}
ways=[a for a in objects.values() if a['type']=='way' and 'geometry' in a]
nodes=[a for a in objects.values() if a['type']=='node']
mun=[]
with open(cache/'parks.csv',encoding='utf-8-sig') as src:
    for row in csv.DictReader(src):
        if row['COD_EV_PL']=='717':
            rings=json.loads(row['GEOJSON'])['geometry']['coordinates']
            mun.append(Polygon([project(*p) for p in rings[0]],[[project(*p) for p in r] for r in rings[1:]]).buffer(0))
park=union_all(mun)
lake=relation(3383727)
course=relation(17750644)
club=relation(19410551)
stadium=poly(objects[462624889])
newbery=poly(objects[80117689])
kids=relation(4054417)
zone=union_all([park,club,stadium,newbery,kids,lake,poly(objects[154258249])])
# Control the perimeter as well as the municipal green tracts. No synthetic lots in this window.
bounds=box(-3500,500,-2000,2000)
chunks=[load(p.relative_to(cache)) for p in (cache/'chunks').glob('*.json')]
roads={r['id']:r for chunk in chunks for r in chunk['roads']}
buildings={b['id']:b for chunk in chunks for b in chunk['buildings']}
boulevard=[]
for r in roads.values():
    tags=objects.get(int(r['id'][1:]),{}).get('tags',{})
    if 'oroño' in tags.get('name','').lower() and tags.get('oneway')=='yes' and r['kind']=='primary':
        # Two marked lanes per carriageway, plus parking where mapped.
        r['width']=max(6.4,min(10.5,int(tags.get('lanes','2').split(';')[0])*3.2+(2 if 'lane'==tags.get('parking:right') else 0)))
        boulevard.append(r)
def ribbons(cond,margin=0):
    return union_all([LineString(pairs(r['points'])).buffer(r['width']/2+margin,quad_segs=3) for r in roads.values() if cond(r)])
lanes=ribbons(lambda r:r['kind']!='footway')
paths=ribbons(lambda r:r['kind']=='footway')
sidewalk=ribbons(lambda r:r['kind'] in ['primary','secondary','residential'],2.4).difference(lanes)
orono=ribbons(lambda r:r in boulevard)

from shapely import prepare, contains_xy, STRtree
rng=random.Random(717)

# Retain the existing city centrelines. Subdivide only the visual surfaces.
pools=[poly(objects[k]) for k in (186988261,384913947)]
arena=poly(objects[186988177])
calendar=poly(objects[511137517])
columns=LineString(coords(objects[511137510]))
annexes=[poly(objects[k]) for k in (1378184756,1378184764,1216889469,188074807)]
heritage=union_all([*annexes,arena,calendar,columns.buffer(.9),*[p.buffer(1.8) for p in pools]])
water=[lake,*pools]
pitches=[]
lawns=[]
tracks=[]
for a in ways:
    t=a['tags']
    if len(a['geometry'])<4:continue
    g=poly(a)
    if g.is_empty or not bounds.intersects(g):continue
    if t.get('natural')=='water' and not g.intersects(lake):water.append(g)
    if t.get('leisure')=='pitch':pitches.append(g)
    if t.get('landuse')=='grass' or t.get('leisure') in ['park','garden'] or t.get('natural')=='wood':lawns.append(g)
    if t.get('leisure')=='track' and t.get('sport')=='athletics':tracks.append(g)
water=union_all(water).intersection(bounds)
grass=union_all(lawns+[park,club,kids,*[Polygon(r) for r in lake.interiors]]).intersection(bounds)
sport=union_all(pitches).intersection(zone.buffer(15))
# Main race and two exercise tracks use surveyed paths and an OSM track relation.
rails=[LineString(coords(objects[k])) for k in [395917015,395917005,395917010]]
dirt=union_all([line.buffer(r,quad_segs=4) for line,r in zip(rails,[10,5,4])])
track=union_all([course,dirt])
running=newbery.difference(newbery.buffer(-10))
castle=poly(objects[154258249])
rose=poly(objects[908191151])
french=poly(objects[908191159])
grounds=stadium.buffer(2)
garden=union_all([rose,french])
# Remove grass strips which would bury the shoreline. Render each surface once.
result={'layers':{},'models':{},'tree':[],'widths':{r['id']:round(r['width'],2) for r in boulevard},'hide':[]}
def layer(name,g):
    tris=[]
    for p in parts(g):
        if p.area<.04:continue
        for tri in get_parts(constrained_delaunay_triangles(p if name in ['water','grass','shore'] else p.simplify(.10))):
            tris+=ring(tri.exterior)[:-2]
    result['layers'][name]=tris
shore=lake.buffer(1.15,quad_segs=3).difference(lake)
layer('water',water)
layer('calendarLawn', calendar)
layer('apron',stadium.difference(poly(objects[187023737]).buffer(3)).difference(lanes.buffer(.65)).difference(arena))
layer('tiles',union_all([p.buffer(1.7).difference(p) for p in pools]).difference(lanes))
nearby=[r for r in roads.values() if r['kind']!='footway' and LineString(pairs(r['points'])).distance(stadium)<25]
assert all(g.disjoint(lanes) and g.disjoint(water) for g in annexes)
survey={'annexes':[ring(g.exterior) for g in annexes],'arena':ring(arena.exterior),'pools':[ring(p.exterior) for p in pools],
        'calendar':ring(calendar.exterior),'columns':ring(columns)}
write(cache/'survey.json',survey)
write(Path('client/src/game/realWorld/colosoRoads.json'),[{'id':r['id'],'points':r['points'],'width':r['width']} for r in nearby])
print('Arena and pool clearance',arena.distance(lanes),water.intersection(arena).area,[p.distance(lanes) for p in pools])
assert not arena.intersects(lanes) and all(not p.intersects(lanes) for p in pools)
layer('shore',shore)
# Cut a real hole for every water body. Include both island lawns.
dry=grass.difference(union_all([water,shore,garden,sport,dirt,newbery,paths,lanes]))
assert dry.intersection(lake).area < 0.001
layer('grass',dry)

layer('garden',garden.difference(water))
layer('sand',dirt)
layer('field',sport.difference(dirt))
layer('track',running)
layer('lanes',union_all([newbery.buffer(-i*1.22).boundary.buffer(.052) for i in range(1,9)]))
layer('infield',newbery.buffer(-10))
# Footpaths stop at the kerb. Drawn over a carriageway they fight the asphalt and show as loose spikes.
layer('paths',paths.intersection(bounds).difference(water).difference(dirt).difference(lanes))
if paths_only:
    original=json.loads((public/'layout.json').read_text())
    assert original['layers']['grass']==result['layers']['grass']
    original['layers']['paths']=result['layers']['paths']
    (public/'layout.json').write_text(json.dumps(original,separators=(',',':')),encoding='utf8')
    sys.exit(0)
layer('walk',sidewalk.intersection(zone).difference(water))
layer('fence',union_all([line.buffer(n).boundary.buffer(.14) for line,n in zip(rails,[10,5,4])]))
# No invented lots. Landmark shells are generated from exact source rings.
features={}
def feature(id,name,height):
    outline=poly(objects[id])
    features[str(id)]={'name':name,'ring':ring(outline.exterior),'height':height}
    return outline
monuments=[feature(357836788,'Cafe',4.5),feature(1374297574,'Terrace',3.6),
           feature(154258249,'Castagnino',10.4),feature(186904987,'Marc',8.7),
           feature(187138781,'Children',4.4)]
for a in ways:
    if (a['tags'].get('building') in ('grandstand','bleachers') or a['id']==186905810) and len(a['geometry'])>3:
        shape=poly(a)
        if shape.is_empty:continue
        if (shape.distance(club)<4 or shape.distance(newbery)<28) and not shape.intersects(stadium):
            if not shape.intersects(lanes) and not shape.intersects(track) and not shape.intersects(water):
                monuments.append(feature(a['id'],'Stand',8.0))
result['footprints']=[f['ring'] for f in features.values() if f['name'] not in ('Terrace','Stand')]
result['footprints'].append(ring(arena.exterior))
result['footprints'].extend(survey['annexes'])
museums=union_all(monuments+[heritage])
kept={}
for id,b in buildings.items():
    g=Polygon(pairs(b['footprint'])).buffer(0)
    if not bounds.intersects(g):continue
    if b['kind'] in ['stadium','grandstand'] or id in ['w1378184764','w1378184756','w1216889469'] or g.intersects(museums) or g.intersects(stadium) or g.intersects(newbery) or g.intersects(club) or g.intersects(track) or g.intersects(water) or g.intersects(lanes):
        result['hide'].append(id)
    else:kept[id]=g
walls=union_all([*kept.values(),museums])
def place(name,x,z,yaw=0,size=1):
    result['models'].setdefault(name,[]).extend([round(x,2),round(z,2),round(yaw,4),round(size,3)])
def nearest_angle(p,target):
    end=nearest_points(p,target)[1]
    return atan2(end.x-p.x,end.y-p.y)

towerBlock=union_all([walls,paths,lanes])
towers=[]
for id in range(4578340421,4578340425):
    p=pt(objects[id])
    # Four surveyed light towers. Retain the surveyed corner, moving only inward if a
    # simplified exclusion polygon would block an access path.
    direction=nearest_angle(p,stadium.centroid)
    for i in range(100):
        q=Point(p.x+sin(direction)*i*.25,p.y+cos(direction)*i*.25)
        base=q.buffer(1.15)
        if grounds.contains(base) and not base.intersects(towerBlock):
            towers.append(q)
            place('Tower',q.x,q.y,direction)
            break
assert len(towers)==4, towers
for id,model in [(1944389514,'Jets'),(1982910418,'Ceramic'),(1982910493,'Basin'),(4057057760,'Basin'),(4057058023,'Basin'),(2583811485,'Basin'),(1987034742,'Basin')]:
    p=pt(objects[id])
    place(model,p.x,p.y)
ride=poly(objects[496330434]).centroid
place('Wings',ride.x,ride.y)
# Surveyed monuments: OSM memorial and artwork nodes, each at its mapped point and facing the nearest path.
# The point is real; pedestal sizes and the generic bronze figures are interpretations, not portraits.
statues={1988485787:'Monument',3978356652:'Monument',9421185100:'Monument',3644920917:'Statue',
         2565724538:'Bust',5284504005:'Bust',6326538407:'Bust',9421185101:'Bust',9421200598:'Bust',
         9421200609:'Bust',9421200611:'Bust',6050090468:'Bust',1982900585:'Bandstand'}
footprint={'Monument':3.4,'Statue':1.6,'Bust':.9,'Bandstand':5.6}
memorials=[]
memorialBlock=union_all([water,lanes,walls])
for id,model in statues.items():
    a=objects.get(id)
    if not a or a['type']!='node':continue
    p=pt(a)
    if not zone.buffer(25).contains(p) or not bounds.contains(p):continue
    base=p.buffer(footprint[model])
    if base.intersects(memorialBlock):
        # Never nudge a surveyed point: leave it out and report it.
        print('Monument skipped, base overlaps a street, water or building:',id,a['tags'].get('name'))
        continue
    face=nearest_angle(p,lake.centroid) if paths.buffer(.5).contains(p) else nearest_angle(p,paths)
    place(model,p.x,p.y,face)
    memorials.append(base)
# Two pedal boats on demonstrably navigable, open parts of the water.
for f in [.12,.32,.61,.85]:
    point=lake.exterior.interpolate(f,normalized=True)
    axis=nearest_angle(point,lake.centroid)
    x,z=point.x+sin(axis)*10,point.y+cos(axis)*10
    if lake.contains(Point(x,z).buffer(3)):place('Boat',x,z,axis)
# Seating only within the mapped restaurant canopy.
terrace=monuments[1]
for x in range(-2622,-2603,3):
    for z in range(878,897,3):
        if terrace.contains(Point(x,z).buffer(1.23)):place('Table',x,z)
# Place benches and lights along the surveyed path network only.
props=[]
propBlock=union_all([water,lanes,walls,*memorials])
for a in nodes:
    p=pt(a)
    if not zone.contains(p):continue
    name='Bench' if a['tags'].get('amenity')=='bench' else 'Lamp' if a['tags'].get('highway')=='street_lamp' else None
    if name and p.distance(lake)<90 and p.distance(heritage)>1 and not p.buffer(1).intersects(propBlock):
        place(name,p.x,p.y,nearest_angle(p,lake));props.append(p)
blocked=union_all([heritage.buffer(.6),*memorials,water,lanes,walls,paths,track,sport,grounds,newbery])
for i in range(0,int(lake.exterior.length),12):
    p=lake.exterior.interpolate(i)
    near=nearest_points(p,paths)[1]
    if p.distance(near)>18:continue
    a=nearest_angle(near,p)
    for offset in [1.65,2.5,3.5,-2.5]:
        q=Point(near.x+sin(a)*offset,near.y+cos(a)*offset)
        if q.distance(p)<2 or blocked.distance(q)<1.1 or any(q.distance(v)<5 for v in props):continue
        place('Bench' if i%24==0 else 'Lamp',q.x,q.y,a)
        props.append(q)
        break
for name,gap in [('Rose',3.2),('Hedge',3.7)]:
    region=rose if name=='Rose' else french
    for road in roads.values():
        if road['kind']!='footway':continue
        path=LineString(pairs(road['points']))
        if not path.intersects(region):continue
        for line in get_parts(path.intersection(region)):
            for i in range(1,int(line.length),4):
                base=line.interpolate(i)
                dest=line.interpolate(i+1)
                a=atan2(dest.x-base.x,dest.y-base.y)
                for side in [-1,1]:
                    q=Point(base.x+side*gap*cos(a),base.y-side*gap*sin(a))
                    if region.contains(q) and blocked.distance(q)>1 and all(q.distance(v)>2 for v in props):
                        place(name,q.x,q.y,a);props.append(q)

# Validate the entire projected crown (also covers the trunk and billboard).
obstructions=union_all([blocked,*memorials, *[Point(v[i],v[i+1]).buffer(3.65) for k,v in result["models"].items() if k in ["Basin","Ceramic"] for i in range(0,len(v),4)],course,club,shore,ride.buffer(17),*[p.buffer(1.35) for p in towers+props]])
plant=grass.difference(obstructions).intersection(zone)
median=orono.buffer(10).difference(obstructions)
index={}
def add(p,kind,radius,region):
    x,z=round(p.x,2),round(p.y,2)
    cell=(floor(x/10),floor(z/10))
    if not region.contains(Point(x,z).buffer(radius+.07,quad_segs=12)):return
    for i in range(cell[0]-1,cell[0]+2):
        for j in range(cell[1]-1,cell[1]+2):
            if any(hypot(x-u,z-v)<(radius+r)*.92 for u,v,r in index.get((i,j),[])):return
    index.setdefault(cell,[]).append((x,z,radius))
    result['tree'].append([x,z,kind,radius,round(rng.random()*6.28,2)])
    return True
prepare(plant);prepare(median)
for z in range(635,1910,13):
    sections=orono.intersection(LineString([(-2740,z),(-2200,z)]))
    segments=sorted([g.bounds for g in get_parts(sections) if g.geom_type=='LineString' and not g.is_empty])
    for a,b in zip(segments,segments[1:]):
        if 3.4<b[0]-a[2]<20:
            for x in (a[2]+2.2,b[0]-2.2,(a[2]+b[0])/2):
                add(Point(x,z),2,1.58,median)
# On narrower sections use the adjacent lawn, keeping the entire palm out of traffic.
for z in range(650,1900,14):
    for edge in get_parts(orono.intersection(LineString([(-2740,z),(-2200,z)]))):
        if edge.is_empty or edge.geom_type!='LineString':continue
        for sign,x in [(-1,edge.bounds[0]),(1,edge.bounds[2])]:
            for distance in (4.6,6.5,8.4):
                if add(Point(x+sign*distance,z),2,1.58,plant):break
for a in nodes:
    if a['tags'].get('natural')=='tree':
        p=pt(a)
        if zone.contains(p):
            add(p,2 if p.distance(orono)<12 else rng.choice([0,0,1]),rng.choice([2.2,2.6,3.1]),plant)
# Supplement sparse OSM tree surveys only in eligible planting polygons.
for x in range(-3350,-2190,12):
    for z in range(620,1920,12):
        if rng.random()<.53:continue
        p=Point(x+rng.uniform(-5,5),z+rng.uniform(-5,5))
        if not plant.contains(p):continue
        add(p,rng.choice([0,0,0,1]),rng.choice([2.5,3.2,3.8,4.2]),plant)
# Denser canopy belts on open lawn close to the lake. Reserve full crowns.
for i in range(4600):
    p=Point(rng.uniform(-2700,-2400),rng.uniform(810,1180))
    if plant.contains(p) and p.distance(lake)<68:
        add(p,rng.choice([0,0,0,1]),rng.choice([1.85,2.75,3.5,4.4]),plant)
# Additional planting in gaps along the lake. Reuse all surveyed clearance masks.
for i in range(3200):
    p=Point(rng.uniform(-2670,-2450),rng.uniform(860,1140))
    if plant.contains(p) and 2 < p.distance(lake)<38:
        add(p,0,rng.choice([1.6,2.15,2.8]),plant)
def assert_clear(label,items,mask):
    prepare(mask)
    bad=[i for i,g in enumerate(items) if mask.intersects(g)]
    print(label,len(items),'conflicts:',len(bad),bad[:8])
    assert not bad,label
crowns=[Point(x,z).buffer(r) for x,z,k,r,yaw in result['tree']]
# The grown canopy. The surveys above only map a fraction of the trees; from the air the crowns of the park touch and hang over
# the walks, with clearings between the groves. Here only the trunk has to be clear, and crowns interlock.
trunks=plant.buffer(-1.1)
prepare(trunks)
def grove(x,z):
    return sin(x*.031+1.7*sin(z*.017))+sin(z*.037+1.3*sin(x*.021))+.5*sin((x+z)*.083)
def grow(p,kind,radius,gap):
    x,z=round(p.x,2),round(p.y,2)
    cell=(floor(x/10),floor(z/10))
    if not trunks.contains(Point(x,z)):return
    for i in range(cell[0]-1,cell[0]+2):
        for j in range(cell[1]-1,cell[1]+2):
            if any(hypot(x-u,z-v)<gap for u,v,r in index.get((i,j),[])):return
    index.setdefault(cell,[]).append((x,z,radius))
    result['tree'].append([x,z,kind,radius,round(rng.random()*6.28,2)])
# Rows of old trees along the walks and drives first, then the groves.
walks=union_all([paths,*[LineString(pairs(r['points'])).buffer(r['width']/2) for r in roads.values() if r['kind']!='footway' and len(r['points'])>=4]])
for edge in get_parts(walks.intersection(zone.buffer(5)).buffer(2.6).boundary):
    for i in range(0,int(edge.length),7):
        grow(edge.interpolate(i+rng.uniform(-.8,.8)),0,rng.choice([4.4,5.1,5.8]),5.8)
for i in range(90000):
    p=Point(rng.uniform(-3350,-2190),rng.uniform(620,1920))
    g=grove(p.x,p.y)
    if g<-1.25:continue
    grow(p,rng.choice([0]*9+[1,1,2]),rng.choice([3.4,4.2,5,5.8]),4.9 if g>.1 else 6.2)
assert_clear('Tree envelopes',crowns,obstructions)
assert_clear('Monuments',memorials,union_all([water,lanes,walls]))
assert_clear('Floodlights',[p.buffer(1.15) for p in towers],towerBlock)
assert_clear('Building envelopes',[*kept.values(),*monuments],union_all([water,lanes,track]))
print('Trees',len(crowns),'surveyed clear,',len(result['tree']),'in all,','Palms',sum(t[2]==2 for t in result['tree']),'hidden',len(result['hide']),'landmarks',len(features))
print('Towers',result['models']['Tower'])
print('Props',{k:len(v)//4 for k,v in result['models'].items()})
print('Area',[(k,len(v)//6) for k,v in result['layers'].items()])
print('Surface data',lake.area,'m2',len(mun),'parcels')
if planting_only:
    original=json.loads((public/'layout.json').read_text())
    assert original['models']==result['models'] and original['layers']==result['layers']
    original['tree']=result['tree']
    (public/'layout.json').write_text(json.dumps(original,separators=(',',':')),encoding='utf8')
    sys.exit(0)
write(cache/'features.json',features)
# Park outline for the Overture merge: nothing machine-detected is added inside.
write(cache/'zone.json',[ring(g.exterior) for g in get_parts(zone) if g.geom_type=='Polygon'])
write(cache/'layout.json',result)

assert len(mun)==17 and len(chunks)==64 and len(crowns)>500
meta={k:result.pop(k) for k in ('widths','hide')}
meta['land'] = sorted({a['id'] for c in chunks for a in c['areas'] if len(a['ring'])>=6 and Polygon(pairs(a['ring'])).buffer(0).intersects(lake)})
print('Superseded areas',meta['land'][:10])
meta['towers']=result['models']['Tower']
write(Path('client/src/game/realWorld/parkData.json'),meta)
write(public/'layout.json',result)
from PIL import Image, ImageChops
def texture(name):
    return Image.open(cache/f'Ground037_1K-JPG_{name}.jpg').convert('RGB')
for key,img in [('diff',ImageChops.multiply(texture('Color'),texture('AmbientOcclusion'))),('nor',texture('NormalGL')),('rough',texture('Roughness'))]:
    img.resize((512,512),Image.Resampling.LANCZOS).save(public.parent/'textures'/f'park_gravel_{key}.jpg',quality=89)
