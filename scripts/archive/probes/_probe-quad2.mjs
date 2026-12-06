
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window = dom.window; globalThis.document = dom.window.document;
globalThis.HTMLElement = dom.window.HTMLElement; globalThis.SVGElement = dom.window.SVGElement;
globalThis.getComputedStyle = dom.window.getComputedStyle; globalThis.DOMParser = dom.window.DOMParser;
dom.window.HTMLCanvasElement.prototype.getContext = () => null;
const pele = await import('./node_modules/pele/dist/pele.js');
const src = `quadrantChart
  A: [0.3, 0.6] radius: 9, color: #ff0000, stroke-color: #00ff00, stroke-width: 3px
  B: [0.7, 0.2] color: #0000ff
  C: [0.2, 0.2] radius: 20
  D: [0.8, 0.8] stroke-width: 5px
`;
const r = pele.render(src, {idPrefix:'p'});
const root = document.createElement('div'); root.innerHTML = r.svg;
for (const el of root.querySelectorAll('circle.pele-point')) {
  console.log(JSON.stringify({ id: el.getAttribute('data-id'), cls: el.getAttribute('class'), r: el.getAttribute('r'), fill: el.getAttribute('fill'), stroke: el.getAttribute('stroke'), sw: el.getAttribute('stroke-width'), style: el.getAttribute('style') }));
}
console.log('--- raw circles ---');
console.log(Array.from(root.querySelectorAll('circle')).map(e=>e.outerHTML.slice(0,300)).join('\n'));
