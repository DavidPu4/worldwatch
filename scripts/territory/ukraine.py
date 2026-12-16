"""Create the historical Ukraine comparison from public VIINA 2.0 data.

Run from the repository root with the dependencies of scripts/territory/build.py.
Only the two aggregate maps and their comparison are written to viina.json.
The unmodified upstream downloads are cached separately for reproducibility.

Source: Yuri Zhukov and Natalie Ayers (2023), VIINA 2.0: Violent Incident
Information from News Articles on the 2022 Russian Invasion of Ukraine.
Georgetown University, https://github.com/zhukovyuri/VIINA (accessed 2026-12-15).
The resulting Ukraine database is offered under ODbL 1.0. When publishing,
retain the attribution and license link, provide the derived data or this
reproduction script, and keep the Ukraine database independently identifiable.
https://opendatacommons.org/licenses/odbl/1-0/
"""

import hashlib
import json
import os
from pathlib import Path
import runpy
import zipfile
from decimal import Decimal

import numpy as np
import requests
import shapely as sh
from pyproj import Transformer
from rasterio.features import shapes
from rasterio.transform import from_origin
from scipy import ndimage


SOURCE = 'https://github.com/zhukovyuri/VIINA'
COMMIT = '7cba607fef9cdca004f5b04c75860346591c33fb'
REVISION = f'{SOURCE}/tree/{COMMIT}#territorial-control-data'
CACHE = Path('.cache/territories')
LICENSE = 'https://opendatacommons.org/licenses/odbl/1-0/'
DATES = {'old': '2026-01-01', 'new': '2026-12-01'}
CELL_KM = 8
STEP = CELL_KM * 1000
ARCHIVE = 'control_latest_2026.zip'
GEOMETRY = 'gn_UA_tess.geojson'
FILES = {
    ARCHIVE: (
        f'https://media.githubusercontent.com/media/zhukovyuri/VIINA/{COMMIT}/Data/{ARCHIVE}',
        36_141_446,
        '3f9c7fcb4b2e01e950270255133039c51cbe4441b42040eabf004380d0214509',
    ),
    GEOMETRY: (
        f'https://raw.githubusercontent.com/zhukovyuri/VIINA/{COMMIT}/Data/{GEOMETRY}',
        31_671_493,
        'bc194dd11074225aaa97440de9f451644eced0e9456105480d914b8b6f29f74f',
    ),
}
FORWARD = Transformer.from_crs(4326, 3035, always_xy=True).transform
INVERSE = Transformer.from_crs(3035, 4326, always_xy=True).transform


def download(name):
    url, expected_size, digest = FILES[name]
    path = CACHE / 'viina-source' / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        headers = {'User-Agent': 'GEVTerritory/1.0 (historical regional map study)'}
        with requests.get(url, headers=headers, timeout=90, stream=True) as response:
            response.raise_for_status()
            data = response.raw.read(expected_size + 1, decode_content=True)
        if len(data) != expected_size or hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f'Invalid download for {name}')
        path.write_bytes(data)
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != digest:
            raise ValueError(f'Cached {name} does not match the pinned release')
    return path


def statuses():
    """Read only VIINA's published consensus, with no carry-forward or tie filling."""
    wanted = {date.replace('-', '').encode(): key for key, date in DATES.items()}
    early, late = (b',' + date + b',' for date in wanted)
    rows = {key: {} for key in DATES}
    with zipfile.ZipFile(download(ARCHIVE)) as archive, archive.open('control_latest_2026.csv') as data:
        columns = next(data).strip().split(b',')
        if columns[:2] != [b'geonameid', b'date'] or columns[-2] != b'status':
            raise ValueError('Unexpected VIINA schema')
        for row in data:
            if early not in row and late not in row:
                continue
            identifier, date, rest = row.split(b',', 2)
            if date not in wanted:
                continue
            target = rows[wanted[date]]
            # The source occasionally represents numeric identifiers in scientific notation.
            number = int(Decimal(identifier.decode('ascii')))
            if number in target:
                raise ValueError('Duplicate entry in the dated source')
            target[number] = {b'UA': 1, b'RU': 2}.get(rest.rsplit(b',', 2)[1], 0)
    if not all(len(group) == 33141 for group in rows.values()):
        raise ValueError('The pinned archive lacks complete editions')
    return rows


def generalize():
    """Intersect each input polygon with a common, equal-area regional grid."""
    rows = statuses()
    source = json.loads(download(GEOMETRY).read_bytes())
    if not source['crs']['properties']['name'].endswith('CRS84'):
        raise ValueError('Unexpected source CRS')
    features = source.pop('features')
    identifiers = [int(f['properties']['geonameid']) for f in features]
    if len(set(identifiers)) != len(features) or any(set(identifiers) != set(x) for x in rows.values()):
        raise ValueError('Release and area identifiers disagree')
    regions = sh.from_geojson([json.dumps(f['geometry']) for f in features])
    del features
    regions = sh.make_valid(sh.transform(regions, FORWARD, interleaved=False))
    # Use the same Natural Earth national outline as the rest of the atlas.
    outlines = runpy.run_path(str(Path(__file__).with_name('build.py')))['outlines']
    country = sh.make_valid(sh.transform(outlines('UA'), FORWARD, interleaved=False))
    west, south, east, north = country.bounds
    left, bottom = np.floor(np.array([west, south]) / STEP).astype(int)
    right, top = np.ceil(np.array([east, north]) / STEP).astype(int)
    transform = from_origin(left * STEP, top * STEP, STEP, STEP)
    dims = (top - bottom, right - left)
    r, c = np.indices(dims)
    x, y = transform * (c.ravel(), r.ravel())
    cells = sh.box(x, y - STEP, x + STEP, y)
    land = sh.intersection(cells, country)
    area = sh.area(land) / 1e6
    which, part = sh.STRtree(regions).query(land, predicate='intersects')
    weights = sh.area(sh.intersection(land[which], regions[part])) / 1e6
    # Only cells mostly on national territory with broad source agreement
    # qualify. A mixed or unreported area cannot be assigned by interpolation.
    eligible = area >= CELL_KM ** 2 / 2
    grids = {}
    for key, lookup in rows.items():
        labels = np.array([lookup[i] for i in identifiers], dtype='uint8')[part]
        grid = np.zeros(len(cells), dtype='uint8')
        # Do not paint a contested or explicitly unknown source area even when
        # it occupies a small share of a cell. Ignore zero-area edge touches.
        usable = eligible.copy()
        usable[which[(labels == 0) & (weights > 1e-6)]] = False
        for label in (1, 2):
            mask = labels == label
            votes = np.bincount(which[mask], weights=weights[mask], minlength=len(cells))
            agreed = usable & (votes >= .8 * area)
            if np.any(agreed & (grid > 0)):
                raise ValueError('Overlapping majority estimates')
            grid[agreed] = label
        grids[key] = remove_fragments(grid.reshape(dims), 4)
        coverage = area[grids[key].ravel() > 0].sum() / area.sum()
        if not .85 <= coverage <= 1 or set(np.unique(grids[key])) != {0, 1, 2}:
            raise ValueError('Unexpected national coverage')
        print(f'{DATES[key]} aggregate coverage {coverage:.1%}')
    return grids, transform, area.reshape(dims), country


def remove_fragments(grid, minimum, diagonals=False):
    connectivity = ndimage.generate_binary_structure(2, 2 if diagonals else 1)
    for label in (1, 2):
        components, _ = ndimage.label(grid == label, connectivity)
        grid[(components > 0) & (np.bincount(components.ravel())[components] < minimum)] = 0
    return grid


def polygons(grid, transform, country, *, simplify=True):
    """Generalize shared edges jointly, preserve gaps and clip to the atlas outline."""
    pieces = []
    labels = []
    for geom, label in shapes(grid, mask=grid > 0, transform=transform):
        for part in sh.get_parts(sh.make_valid(sh.from_geojson(json.dumps(geom)))):
            if part.geom_type == 'Polygon':
                pieces.append(part)
                labels.append(int(label))
    if not pieces:
        return []
    # Raster polygons can describe the same straight run with different
    # vertices. Match every shared corner before simplifying jointly.
    coverage = sh.segmentize(pieces, STEP)
    if not sh.coverage_is_valid(coverage):
        raise ValueError('Invalid source grid coverage')
    # Small changed patches need their original corners for the displayed
    # change footprint to agree with the area counted from the grid.
    for tolerance in ((.95, .65, .4) if simplify else ()):
        smooth = sh.coverage_simplify(coverage, STEP * tolerance)
        if (sh.coverage_is_valid(smooth) and
                np.array_equal(sh.get_num_interior_rings(smooth), sh.get_num_interior_rings(coverage))):
            coverage = smooth
            break
    result = []
    for group in (1, 2):
        parts = coverage[np.array(labels) == group]
        if not len(parts):
            continue
        clipped = sh.intersection(sh.union_all(parts), country)
        geographic = sh.set_precision(sh.transform(clipped, INVERSE, interleaved=False), .0001)
        if not sh.is_valid(geographic) or geographic.geom_type not in ('Polygon', 'MultiPolygon'):
            raise ValueError('Invalid aggregate geometry')
        result.append({'group': group - 1, 'geometry': json.loads(sh.to_geojson(geographic))})
    return result


def build_ukraine():
    grids, transform, area, country = generalize()
    old, new = grids['old'], grids['new']
    changed = remove_fragments(np.where((old > 0) & (new > 0) & (old != new), new, 0), 2, diagonals=True)
    result = {
        'id': 'ukraine', 'name': 'Russia–Ukraine', 'codes': ['UA', 'RU'],
        'source': SOURCE, 'license': 'ODbL 1.0', 'licenseUrl': LICENSE,
        'credit': 'Yuri Zhukov and Natalie Ayers, VIINA 2.0 (2023), Georgetown University. Regional adaptation under ODbL 1.0.',
        'note': 'VIINA estimates control from reports about populated places. Shading requires 80% agreement by land area within an 8 km cell. Gaps represent mixed or unclassified areas. Only clear changes across multiple adjacent cells are counted.',
        'km': CELL_KM,
        'groups': ['Estimated Ukrainian control', 'Estimated Russian control'],
        'changes': polygons(changed, transform, country, simplify=False),
        'flow': [[round(area[changed == g].sum()), round(area[(changed > 0) & (old == g)].sum())] for g in (1, 2)],
    }
    for key, date in DATES.items():
        result[key] = {
            'url': REVISION, 'date': date, 'sha256': FILES[ARCHIVE][2],
            'areas': polygons(grids[key], transform, country),
        }
    return result


if __name__ == '__main__':
    result = build_ukraine()
    output = CACHE / 'viina.json'
    temporary = output.with_suffix('.tmp')
    temporary.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf8')
    os.replace(temporary, output)
    print('Aggregate changes in square kilometres', result['flow'])
