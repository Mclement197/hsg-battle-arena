"""Assert native editable cells and SVG retain the same semantic UML scene."""
import json
import sys
import xml.etree.ElementTree as E

p = json.load(sys.stdin)
xml, svg = E.fromstring(p['xml']), E.fromstring(p['svg'])
cells = {c.get('id'): c for c in xml.iter('mxCell')}
visual = {e.get('id'): e for e in svg.iter() if e.get('id')}
assert not list(xml.iter('image'))
def parent_offset(cell):
    x, y = 0, 0
    seen = set()
    parent = cell.get('parent')
    while parent in cells and parent not in seen:
        seen.add(parent)
        node = cells[parent]
        geometry = node.find('mxGeometry')
        if geometry is not None and node.get('vertex') == '1':
            x += float(geometry.get('x', 0))
            y += float(geometry.get('y', 0))
        parent = node.get('parent')
    return x, y

for s in p['scene']['shapes']:
    c, v = cells[s['id']], visual[s['id']]
    assert c.get('data-uml-primitive') == s['type'], s['id']
    if s['type'] == 'text':
        assert c.get('value') == s['text'] == v.text, s['id']
    elif s['type'] == 'line':
        style = c.get('style')
        assert ('dashed=1;' in style) == bool(s.get('dashed')), s['id']
        assert ('stroke-dasharray' in v.attrib) == bool(s.get('dashed')), s['id']
        assert 'endArrow=' + s.get('arrow', 'none') + ';' in style, s['id']
        assert 'startArrow=' + s.get('startArrow', 'none') + ';' in style, s['id']
        settings = dict(pair.split('=', 1) for pair in style.split(';') if '=' in pair)
        for end, point in [('source', s['points'][0]), ('target', s['points'][-1])]:
            if not c.get(end):
                continue
            vertex = cells[c.get(end)]
            vg = vertex.find('mxGeometry')
            ox, oy = parent_offset(vertex)
            prefix = 'exit' if end == 'source' else 'entry'
            x = ox + float(vg.get('x')) + float(settings[prefix+'X']) * float(vg.get('width'))
            y = oy + float(vg.get('y')) + float(settings[prefix+'Y']) * float(vg.get('height'))
            assert abs(x-point[0]) < .001 and abs(y-point[1]) < .001, s['id'] + ':' + end
        geo = c.find('mxGeometry')
        dx, dy = parent_offset(c)
        pts = [geo.find("mxPoint[@as='sourcePoint']"), *list(geo.find('Array')), geo.find("mxPoint[@as='targetPoint']")]
        assert len(pts) == len(s['points'])
        for a, b in zip(pts, s['points']):
            assert abs(float(a.get('x')) + dx - b[0]) < .001 and abs(float(a.get('y')) + dy - b[1]) < .001, s['id']
    else:
        geo = c.find('mxGeometry')
        dx, dy = parent_offset(c)
        assert float(geo.get('x')) + dx == s['x']
        assert float(geo.get('y')) + dy == s['y']
        assert float(geo.get('width')) == s['width']
        assert float(geo.get('height')) == s['height']
    if s.get('parentId'):
        assert c.get('parent') == s['parentId'], s['id']
    if s.get('sourceId'):
        assert c.get('source') == s['sourceId'] and c.get('target') == s['targetId'], s['id']
    if s.get('modelId'):
        assert c.get('data-model-id') == v.get('data-model-id') == s['modelId']
        assert json.loads(c.get('data-provenance')) == s['provenance']
print('equivalent', len(p['scene']['shapes']))
