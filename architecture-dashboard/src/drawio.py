"""Bridge Graphviz WASM plain geometry to the vendored drawio-skill writer."""
import json
import shlex
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'vendor' / 'drawio'))
from autolayout import page_cells, wrap_page
from diagram_ir import ir_to_graph, _annotate_page

payload = json.load(sys.stdin)
model = payload['model']
result = {}
combined = ET.Element('mxfile', {'host': 'local-architecture', 'agent': 'drawio-skill-3.4.3'})
def scene_page(view, scene):
    page = ET.Element('diagram', {'id': view['id'], 'name': view['name']})
    mx = ET.SubElement(page, 'mxGraphModel', {'pageWidth': str(scene['width']), 'pageHeight': str(scene['height']), 'grid': '0'})
    root = ET.SubElement(mx, 'root')
    ET.SubElement(root, 'mxCell', {'id': '0'})
    ET.SubElement(root, 'mxCell', {'id': '1', 'parent': '0'})
    shapes = scene['shapes']
    primary = {s['id']: s for s in shapes if s['type'] == 'rect' and s.get('modelId') == s['id']}
    anchors = {s['id']: s for s in shapes if s['type'] in ('rect', 'ellipse')}
    relations = {e['id']: e for e in model['edges']}
    for shape in shapes:
        kind = shape['type']
        attrs = {'id': shape['id'], 'parent': '1', 'data-uml-primitive': kind}
        mid = shape.get('modelId')
        if mid:
            attrs['data-model-id'] = mid
            attrs['data-provenance'] = json.dumps(shape['provenance'])
            attrs['link'] = '../../' + shape['provenance']['path']
        parent = anchors.get(shape.get('parentId')) or (primary.get(mid) if mid != shape['id'] else None)
        if parent:
            attrs['parent'] = parent['id']
        dx, dy = (parent['x'], parent['y']) if parent else (0, 0)
        common = 'html=0;rounded=0;fontFamily=Arial;strokeColor=#29786c;fontColor=#17312d;'
        if kind == 'line':
            attrs['edge'] = '1'
            attrs['value'] = ''
            attrs['style'] = common + 'endArrow=' + shape.get('arrow', 'none') + ';startArrow=' + shape.get('startArrow', 'none') + ';startFill=1;endFill=1;' + ('dashed=1;' if shape.get('dashed') else '')
            points = [(x-dx, y-dy) for x,y in shape['points']]
            relation = relations.get(shape['id'])
            if shape.get('sourceId') and shape.get('targetId'):
                relation = {'source': shape['sourceId'], 'target': shape['targetId']}
            if relation and relation['source'] in anchors and relation['target'] in anchors:
                for end, point in [('source', shape['points'][0]), ('target', shape['points'][-1])]:
                    target = anchors[relation[end]]
                    attrs[end] = target['id']
                    prefix = 'exit' if end == 'source' else 'entry'
                    attrs['style'] += prefix + 'X=' + str((point[0]-target['x'])/target['width']) + ';' + prefix + 'Y=' + str((point[1]-target['y'])/target['height']) + ';' + prefix + 'Perimeter=0;'
            cell = ET.SubElement(root, 'mxCell', attrs)
            geo = ET.SubElement(cell, 'mxGeometry', {'relative': '1', 'as': 'geometry'})
            for name, point in [('sourcePoint', points[0]), ('targetPoint', points[-1])]:
                ET.SubElement(geo, 'mxPoint', {'x': str(point[0]), 'y': str(point[1]), 'as': name})
            waypoints = ET.SubElement(geo, 'Array', {'as': 'points'})
            for x,y in points[1:-1]:
                ET.SubElement(waypoints, 'mxPoint', {'x': str(x), 'y': str(y)})
        else:
            attrs['vertex'] = '1'
            attrs['value'] = shape.get('text', '')
            if kind == 'text':
                attrs['style'] = common + 'text;strokeColor=none;fillColor=' + shape.get('background', 'none') + ';align=' + shape.get('align', 'left') + ';verticalAlign=top;spacing=0;whiteSpace=wrap;fontSize=' + str(shape['size']) + ';' + ('fontStyle=1;' if shape.get('bold') else '')
            else:
                attrs['style'] = common + ('ellipse;' if kind == 'ellipse' else '') + 'fillColor=' + shape['fill'] + ';'
            cell = ET.SubElement(root, 'mxCell', attrs)
            ET.SubElement(cell, 'mxGeometry', {'x': str(shape['x']-dx), 'y': str(shape['y']-dy), 'width': str(shape['width']), 'height': str(shape['height']), 'as': 'geometry'})
    return page

for view in model['views']:
    if view['id'] in payload.get('scenes', {}):
        page = scene_page(view, payload['scenes'][view['id']])
    else:
        graph = ir_to_graph(model, view['nodes'])
        if not view['nodes']:
            graph['nodes'], graph['edges'] = [], []
        for node in graph['nodes']:
            source = next(n for n in model['nodes'] if n['id'] == node['id'])
            node['link'] = '../../' + source['provenance']['path']
        height, width, positions, edges = 0, 0, {}, {}
        for line in payload['plain'][view['id']].splitlines():
            tokens = shlex.split(line)
            if not tokens:
                continue
            if tokens[0] == 'graph':
                width, height = float(tokens[2]), float(tokens[3])
            elif tokens[0] == 'node':
                positions[tokens[1]] = (float(tokens[2]), float(tokens[3]))
            elif tokens[0] == 'edge':
                edges[(tokens[1], tokens[2])] = [(float(tokens[4 + 2 * i]), float(tokens[5 + 2 * i])) for i in range(int(tokens[3]))]
        page = ET.fromstring(wrap_page(page_cells(graph, height, positions, edges), page_id=view['id'], name=view['name']))
        # The reused writer snaps to a 10 px grid and reconnects at node centres.
        # For a shared Graphviz layout those changes can introduce crossings
        # absent in the SVG. Keep its native cells, but retain exact geometry
        # and pin the original boundary ports instead of re-routing the edges.
        cells = {c.get('id') or parent.get('id'): c
                 for parent in page.iter() for c in list(parent) if c.tag == 'mxCell'}
        rects = {}
        for node in graph['nodes']:
            xc, yc = positions[node['id']]
            w, h = node['width'], node['height']
            x, y = max(0, xc * 72 - w / 2), max(0, (height - yc) * 72 - h / 2)
            rects[node['id']] = (x, y, w, h)
            geo = cells[node['id']].find('mxGeometry')
            geo.set('x', str(x)); geo.set('y', str(y))
        for i, edge in enumerate(graph['edges']):
            cell = cells['e' + str(i)]
            points = [(x * 72, (height - y) * 72) for x, y in edges[(edge['source'], edge['target'])]]
            for end, point in [('source', points[0]), ('target', points[-1])]:
                x, y, w, h = rects[edge[end]]
                vx, vy = point[0] - (x + w/2), point[1] - (y + h/2)
                scale = max(abs(vx)/(w/2), abs(vy)/(h/2)) or 1
                fx, fy = .5 + vx/(w*scale), .5 + vy/(h*scale)
                prefix = 'exit' if end == 'source' else 'entry'
                cell.set('style', cell.get('style') + prefix + 'X=' + str(fx) + ';' + prefix + 'Y=' + str(fy) + ';' + prefix + 'Perimeter=0;')
            geo = cell.find('mxGeometry')
            for child in list(geo): geo.remove(child)
            waypoints = ET.SubElement(geo, 'Array', {'as': 'points'})
            for x, y in points[1:-1]: ET.SubElement(waypoints, 'mxPoint', {'x': str(x), 'y': str(y)})
        page.find('mxGraphModel').set('pageWidth', str(max(850, int(width * 72 + 36))))
        page.find('mxGraphModel').set('pageHeight', str(max(1100, int(height * 72 + 36))))
        _annotate_page(page, model, selected=view['nodes'])
        for cell in page.iter('mxCell'):
            eid = cell.get('data-model-id')
            edge = next((e for e in model['edges'] if e['id'] == eid), None)
            if edge:
                cell.set('data-provenance', json.dumps(edge['provenance']))
    single = ET.Element('mxfile', {'host': 'local-architecture', 'agent': 'drawio-skill-3.4.3'})
    single.append(page)
    ET.indent(single, space='  ')
    result[view['id']] = ET.tostring(single, encoding='unicode')
    combined.append(page)
ET.indent(combined, space='  ')
result['all'] = ET.tostring(combined, encoding='unicode')
json.dump(result, sys.stdout)
