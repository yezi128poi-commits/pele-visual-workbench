import { parse, register } from 'pele';
import mindmap from 'pele/diagrams/mindmap';
register(mindmap);
const bt = String.fromCharCode(96);
const cases = [
  ['plain-shape-root', ['mindmap','  ((Hawaii))','    History'].join('\n')],
  ['plain-brackets-root', ['mindmap','  [Plain root]','    [Child]'].join('\n')],
  ['plain-round-root', ['mindmap','  (Plain round)','    Child'].join('\n')],
  ['multiline-no-prefix', ['mindmap','  ["' + bt + 'line one','line two' + bt + '"]'].join('\n')],
  ['root-shape', ['mindmap','  root((Hawaii))','    History'].join('\n')],
  ['ids', ['mindmap','  id1((Hawaii))','    id2[History]'].join('\n')],
  ['plain-label-root', ['mindmap','  Hawaii','    History'].join('\n')],
];
for (const [name, src] of cases) {
  const m = parse(src);
  console.log(name, JSON.stringify(m.nodes.map(n => ({id:n.nodeId, descr:n.descr, type:n.type, isRoot:n.isRoot, level:n.level}))));
}
