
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
  quadrantPoint: `quadrantChart
  title Risk
  x-axis Low --> High
  y-axis Low --> High
  quadrant-1 Q1
  quadrant-2 Q2
  quadrant-3 Q3
  quadrant-4 Q4
  A: [0.3, 0.6] radius: 9, color: #ff0000, stroke-color: #00ff00, stroke-width: 3px
  B: [0.7, 0.2] color: #0000ff
`,
  timelineDirection: `timeline TD
  title T
  2020 : A
  2021 : B
`,
  xychartPalette: `---
config:
  themeVariables:
    xyChart:
      plotColorPalette: "#ff0000, #00aa00"
---
xychart
  title T
  x-axis [A, B]
  y-axis 0 --> 10
  bar [3, 7]
`
};
for (const [name, src] of Object.entries(cases)) {
  const out = { name, supports: pele.supports(src) };
  try {
    const r = pele.render(src, {idPrefix:'probe'});
    const root = document.createElement('div'); root.innerHTML = r.svg;
    const svg = root.querySelector('svg');
    out.cls = svg ? svg.getAttribute('class') : null;
    out.len = r.svg.length;
    out.marks = Array.from(root.querySelectorAll('circle,rect,path')).map(el => ({ tag: el.tagName, cls: el.getAttribute('class'), fill: el.getAttribute('fill'), stroke: el.getAttribute('stroke'), sw: el.getAttribute('stroke-width') })).filter(x=>x.fill||x.stroke).slice(0,30);
  } catch (e) { out.error = String(e && e.message || e); }
  console.log(JSON.stringify(out));
}
