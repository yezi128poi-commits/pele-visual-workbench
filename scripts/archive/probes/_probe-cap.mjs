
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.SVGElement = dom.window.SVGElement;
globalThis.getComputedStyle = dom.window.getComputedStyle;
globalThis.DOMParser = dom.window.DOMParser;
dom.window.HTMLCanvasElement.prototype.getContext = () => null;
const pele = await import('./node_modules/pele/dist/pele.js');
const cases = {
  timelineScale: `---
config:
  themeVariables:
    cScale0: "#ff0000"
    cScale1: "#00aa00"
---
timeline
  title T
  2020 : A
  2021 : B
`,
  quadrantFill: `---
config:
  themeVariables:
    quadrant1Fill: "#ff0000"
    quadrant2Fill: "#00aa00"
---
quadrantChart
  x-axis Low --> High
  y-axis Low --> High
  quadrant-1 Q1
  quadrant-2 Q2
  A: [0.3, 0.6]
`,
  kanban: `kanban
  todo[Todo]
    card1[One]
`,
  radar: `radar-beta
  axis A, B, C
  curve c1{1,2,3}
`
};
for (const [name, src] of Object.entries(cases)) {
  const out = { name, supports: pele.supports(src) };
  try {
    const r = pele.render(src, {idPrefix:'probe'});
    const root = document.createElement('div'); root.innerHTML = r.svg;
    const svg = root.querySelector('svg');
    out.cls = svg ? svg.getAttribute('class') : null;
    const all = Array.from(root.querySelectorAll('*'));
    out.elements = all.slice(0, 60).map(el => ({ tag: el.tagName, cls: el.getAttribute('class'), fill: el.getAttribute('fill'), stroke: el.getAttribute('stroke') })).filter(x=>x.cls||x.fill||x.stroke);
    out.len = r.svg.length;
  } catch (e) { out.error = String(e && e.message || e); }
  console.log(JSON.stringify(out));
}
