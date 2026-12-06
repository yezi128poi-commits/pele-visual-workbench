
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window=dom.window; globalThis.document=dom.window.document; globalThis.HTMLElement=dom.window.HTMLElement; globalThis.SVGElement=dom.window.SVGElement; globalThis.getComputedStyle=dom.window.getComputedStyle; globalThis.DOMParser=dom.window.DOMParser; dom.window.HTMLCanvasElement.prototype.getContext=()=>null;
const pele = await import('./node_modules/pele/dist/pele.js');
const styles = ['radius: 9.5','radius: -1','radius: 0','color: #f00','color: #ff0000','stroke-color: #0f0','stroke-width: 3','stroke-width: 3px','stroke-width: 0','stroke-width: 3.5px'];
for (const s of styles) {
  const src='quadrantChart\n  A: [0.3, 0.6] '+s;
  try { const r=pele.render(src,{idPrefix:'p'}); const root=document.createElement('div'); root.innerHTML=r.svg; const p=root.querySelector('circle.pele-point'); console.log(JSON.stringify({s, ok:true, r:p&&p.getAttribute('r'), style:p&&p.getAttribute('style'), stroke:p&&p.getAttribute('stroke')})); }
  catch(e){ console.log(JSON.stringify({s, ok:false, err:String(e.message).split('\n')[0]})); }
}
