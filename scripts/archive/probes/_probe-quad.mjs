
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement; globalThis.SVGElement = dom.window.SVGElement;
globalThis.getComputedStyle = dom.window.getComputedStyle; globalThis.DOMParser = dom.window.DOMParser;
dom.window.HTMLCanvasElement.prototype.getContext = () => null;
const pele = await import('./node_modules/pele/dist/pele.js');
const cases = {
  styles: `quadrantChart
  A: [0.3, 0.6] radius: 9, color: #ff0000, stroke-color: #00ff00, stroke-width: 3px
  B: [0.7, 0.2] color: #0000ff
  C: [0.2, 0.2] radius: 20
  D: [0.8, 0.8] stroke-width: 5px
`,
  labelWords: `quadrantChart
  color: red: [0.3, 0.6]
  radius: 9: [0.7, 0.2]
`,
  stylePxRadius: `quadrantChart
  A: [0.3, 0.6] radius: 9px
`,
  unknownStyle: `quadrantChart
  A: [0.3, 0.6] foo: bar
`,
  quoted: `quadrantChart
  "Campaign A": [0.3, 0.6]
`,
  semicolon: `quadrantChart
  A: [0.3, 0.6] radius: 9; color: #ff0000
`,
};
for (const [name, src] of Object.entries(cases)) {
  const out = { name };
  try {
    out.supports = pele.supports(src);
    const r = pele.render(src, {idPrefix:'p'});
    const root = document.createElement('div'); root.innerHTML = r.svg;
    out.points = Array.from(root.querySelectorAll('circle.pele-point')).map(el => ({
      r: el.getAttribute('r'), fill: el.getAttribute('fill') || el.style.fill,
      stroke: el.getAttribute('stroke') || el.style.stroke,
      sw: el.getAttribute('stroke-width') || el.style.strokeWidth
    }));
  } catch (e) { out.error = String(e && e.message || e).split('\n')[0]; }
  console.log(JSON.stringify(out));
}
