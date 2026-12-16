"""Build coarse, attributed territorial-control comparisons from dated area maps.
Run from repo root with Python 3.13 (numpy, scipy, rasterio, shapely >= 2.1,
pyproj, requests, lxml), Node 24 and the repository's sharp dependency.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlparse

import numpy as np
import requests
import shapely as sh
from lxml import etree
from pyproj import Transformer
from rasterio.features import shapes, rasterize
from rasterio.transform import from_bounds
from scipy import ndimage as ndi
from shapely.geometry import shape, Polygon

cache = Path('.cache/territories')
cache.mkdir(parents=True, exist_ok=True)
here = Path(__file__).parent
natural = Path('src/data/local_data/natural_earth')
destination = Path('src/layers/conflicts/territories.json')
render = """
const sharp = require('sharp');
sharp(process.argv[1],{density:96,limitInputPixels:50000000}).resize({width:1900,height:1900,fit:'inside'})
 .toColourspace('srgb').ensureAlpha().raw().toBuffer({resolveWithObject:true})
 .then(({data,info})=>{console.error(info.width,info.height);require('fs').writeFileSync(1,data);});
"""


def outlines(code):
    # Repository Natural Earth polygons use thousandth-degree delta encoding.
    countries = json.loads((natural/'countries.json').read_text(encoding='utf8'))
    polys = []
    for row in countries['features']:
        if row['iso2'] != code and not (code == 'SO' and row['name'] == 'Somaliland'):
            continue
        for rings in row['polygons']:
            coords = [np.cumsum(np.array(r).reshape((-1,2)), axis=0)/1000 for r in rings]
            polys.append(sh.make_valid(Polygon(coords[0],coords[1:])))
    if code == 'UA':
        areas = json.loads((natural/'disputed_areas.json').read_text(encoding='utf8'))
        polys += [Polygon(a['rings'][0]) for a in areas['areas'] if a['name']=='Crimea']
    return sh.union_all(polys)


def svg(country, key):
    spec = country[key]
    path = cache / (country['id']+'-'+key+'.svg')
    if not path.exists():
        if urlparse(spec['url']).netloc != 'upload.wikimedia.org':
            raise ValueError('Unexpected map host')
        r=requests.get(spec['url'],headers={'User-Agent':'GEVTerritory/1.0 (local historical map build)'},timeout=45)
        r.raise_for_status()
        path.write_bytes(r.content)
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    if spec.get('sha256', digest) != digest:
        raise ValueError(f'{path} has changed. Review its revision, legend and projection before rebuilding.')
    if 'sha1' in spec and hashlib.sha1(path.read_bytes()).hexdigest()!=spec['sha1']:
        raise ValueError(f'{path} failed its pinned revision checksum.')
    spec['sha256']=digest
    # Only local SVG elements, never web resources, are needed to read area fills.
    extract=spec.get('extract',country.get('extract'))
    if extract:
        tree=etree.parse(str(path),etree.XMLParser(no_network=True,resolve_entities=False))
        root=tree.getroot()
        layers=[]
        for name,color in extract.items():
            el=tree.xpath('//*[@id=$v]',v=name)[0]
            ancestors=list(el.iterancestors())
            layer=etree.Element('{http://www.w3.org/2000/svg}path')
            layer.set('d',el.get('d'))
            layer.set('fill',color)
            layer.set('transform',' '.join(v.get('transform','') for v in list(reversed(ancestors))+[el]))
            layers.append(layer)
        for el in list(root):
            root.remove(el)
        root.extend(layers)
        path=cache/(path.stem+'.areas.svg')
        tree.write(str(path))
    p=subprocess.run(['node','-e',render,str(path)],capture_output=True)
    if p.returncode:
        raise ValueError(p.stderr.decode()[:320])
    w,h=map(int,p.stderr.decode().splitlines()[-1].split())
    return np.frombuffer(p.stdout,dtype=np.uint8).reshape(h,w,4)


def projection(spec):
    if 'points' not in spec:
        west,south,east,north=spec['bounds']
        return lambda x,y:((x-west)/(east-west),(north-y)/(north-south))
    def project(x,y):
        if 'crs' in spec:
            return Transformer.from_crs(4326,spec['crs'],always_xy=True).transform(x,y)
        return x,y
    u,v,lon,lat=np.array(spec['points']).T
    x,y=project(lon,lat)
    mat=np.column_stack([x,y,np.ones_like(x)])
    fit=np.linalg.lstsq(mat,np.column_stack([u,v]),rcond=None)[0]
    residual=np.max(abs(mat@fit-np.column_stack([u,v])))
    print('max calibration residual %.4f'%residual)
    if residual>.028:
        raise ValueError('Check projection')
    def transform(lon,lat):
        x,y=project(lon,lat)
        return tuple(a*x+b*y+c for a,b,c in fit.T)
    return transform


def read_areas(country, key, x, y, valid):
    spec={**country,**country[key]}
    pix=svg(country,key)
    h,w=pix.shape[:2]
    # Classify only documented fill colors. Exclude map furniture, strokes,
    # labels and background; aggregate into a coarser common comparison grid.
    raw=np.zeros((h,w),np.uint8)
    for i,group in enumerate(spec['groups'],1):
        for color in group['colors']:
            rgb=bytes.fromhex(color.lstrip('#'))
            m=(pix[:,:,3]>=220)
            for k,b in enumerate(rgb):
                m &= (pix[:,:,k]>=max(0,b-1)) & (pix[:,:,k]<=min(255,b+1))
            raw[m]=i
    for l,t,r,b in spec.get('exclude',[]):
        raw[int(t*h):int(b*h),int(l*w):int(r*w)]=0
    u,v=projection(spec)(x,y)
    cells=[]
    for i in range(1,len(country['groups'])+1):
        f=ndi.gaussian_filter((raw==i).astype('float32'),spec.get('blur',6))
        cells.append(ndi.map_coordinates(f,[v*h,u*w],order=1,mode='constant'))
    votes=np.stack(cells)
    grid=(np.argmax(votes,axis=0)+1).astype(np.uint8)
    grid[(votes.max(axis=0)<spec.get('threshold',.13)) | ~valid]=0
    # Small isolated patches are smaller than the regional map can support.
    return clean(grid, spec.get('minCells',5))


def clean(grid,minimum,diagonal=False):
    for i in np.unique(grid):
        if not i: continue
        labels,_=ndi.label(grid==i,structure=ndi.generate_binary_structure(2,2 if diagonal else 1))
        grid[(labels!=0)&(np.bincount(labels.ravel())[labels]<minimum)]=0
    return grid


def vectors(grid,transform,outline):
    regions=[]
    ids=[]
    for geom,n in shapes(grid,mask=grid!=0,transform=transform):
        for part in sh.get_parts(sh.make_valid(shape(geom))):
            if part.geom_type=='Polygon':
                regions.append(part)
                ids.append(int(n)-1)
    if not regions: return []
    regions=sh.coverage_simplify(regions,abs(transform.e)*1.18)
    results=[]
    for g in sorted(set(ids)):
        whole=sh.union_all([p for i,p in zip(ids,regions) if i==g])
        within=sh.intersection(whole,outline)
        # Drop zero-area points or boundary lines produced by clipping.
        polys=[part for part in sh.get_parts(within) if part.geom_type in ('Polygon','MultiPolygon')]
        geom=sh.set_precision(sh.union_all(polys),.0001)
        if geom.is_empty: continue
        if not geom.is_valid or geom.geom_type not in ('Polygon','MultiPolygon'):
            raise ValueError('Invalid polygons')
        results.append({'group':int(g),'geometry':json.loads(sh.to_geojson(geom))})
    return results


def build(country):
    print(country['id'])
    outline=outlines(country['codes'][0])
    bbox=country.get('clip',outline.bounds)
    west,south,east,north=bbox
    if country['id']=='yemen': east=54.7
    step=country.get('km',6)
    w=round((east-west)*111.2*np.cos(np.deg2rad((north+south)/2))/step)
    h=round((north-south)*111.2/step)
    affine=from_bounds(west,south,east,north,w,h)
    y,x=np.indices((h,w))
    x,y=affine*(x+.5,y+.5)
    valid=rasterize([outline],out_shape=x.shape,transform=affine).astype(bool)
    area=np.cos(np.deg2rad(y))*(111.2**2)*abs(affine.a*affine.e)
    out={k:country[k] for k in ['id','name','codes','credit','license','source','note']}
    out['km']=step
    out['groups']=[g['name'] for g in country['groups']]
    grids={}
    for key in ['old','new']:
        if not country.get(key): continue
        grid=grids[key]=read_areas(country,key,x,y,valid)
        out[key]={k:country[key][k] for k in ('url','date','sha256')}
        out[key]['areas']=vectors(grid,affine,outline)
        print(key,'coverage',round(100*float((grid!=0).sum())/valid.sum(),1),
              'by category',[round(area[grid==g].sum()) for g in range(1,len(out['groups'])+1)])
        if not out[key]['areas'] or (len(out['groups'])>1 and len(out[key]['areas'])<2):
            raise ValueError('Insufficient coverage')
    if 'old' in grids:
        old,new=grids['old'],grids['new']
        # Single-class Kivu maps record only the extent of one shade.
        # Separately label its disappearance, without assigning a new actor.
        if len(out['groups'])==1:
            delta=np.where(new>old,1,np.where(old>new,2,0)).astype(np.uint8)
            delta=clean(delta,country.get('minChange',3),diagonal=True)
            out['changes']=vectors(delta,affine,outline)
            out['flow']=[[round(area[delta==g].sum()) for g in (1,2)]]
            print('extent changes', out['flow'])
            return out
        # Differences only where BOTH maps assigned a class. No inference
        # from newly surveyed areas, omitted classes, or incident markers.
        change=(old>0)&(new>0)&(old!=new)
        changed=clean(np.where(change,new,0).astype(np.uint8),country.get('minChange',3),diagonal=True)
        out['changes']=vectors(changed,affine,outline)
        out['flow']=[]
        for g in range(1,len(out['groups'])+1):
            gained=area[changed==g].sum()
            lost=area[(changed>0)&(old==g)].sum()
            out['flow'].append([round(gained),round(lost)])
        print('changes', out['flow'])
    return out


if __name__=='__main__':
    maps={}
    if sys.argv[1:] and destination.exists():
        maps=json.loads(destination.read_text(encoding='utf8'))
    for config in sorted(here.glob('*.json')):
        for country in json.loads(config.read_text(encoding='utf-8-sig')):
            if sys.argv[1:] and country['id'] not in sys.argv[1:]:continue
            maps[country['id']]=build(country)
    if not sys.argv[1:] or 'ukraine' in sys.argv[1:]:
        from ukraine import build_ukraine
        maps['ukraine']=build_ukraine()
    destination.write_text(json.dumps(maps,ensure_ascii=False,separators=(',',':'),sort_keys=True)+'\n',encoding='utf8')
