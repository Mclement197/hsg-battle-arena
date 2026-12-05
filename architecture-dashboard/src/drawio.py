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
for view in model['views']:
    graph = ir_to_graph(model, view['nodes'])
    if not view['nodes']:
        graph['nodes'], graph['edges'] = [], []
    for node in graph['nodes']:
        source = next(n for n in model['nodes'] if n['id'] == node['id'])
        node['link'] = '../../' + source['provenance']['path']
    height, positions, edges = 0, {}, {}
    for line in payload['plain'][view['id']].splitlines():
        tokens = shlex.split(line)
        if not tokens:
            continue
        if tokens[0] == 'graph':
            height = float(tokens[3])
        elif tokens[0] == 'node':
            positions[tokens[1]] = (float(tokens[2]), float(tokens[3]))
        elif tokens[0] == 'edge':
            edges[(tokens[1], tokens[2])] = [(float(tokens[4 + 2 * i]), float(tokens[5 + 2 * i])) for i in range(int(tokens[3]))]
    page = ET.fromstring(wrap_page(page_cells(graph, height, positions, edges), page_id=view['id'], name=view['name']))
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
