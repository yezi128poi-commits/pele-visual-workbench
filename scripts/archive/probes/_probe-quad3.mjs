
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true });
globalThis.window=dom.window; globalThis.document=dom.window.document; globalThis.HTMLElement=dom.window.HTMLElement; globalThis.SVGElement=dom.window.SVGElement; globalThis.getComputedStyle=dom.window.getComputedStyle; globalThis.DOMParser=dom.window.DOMParser; dom.window.HTMLCanvasElement.prototype.getContext=()=>null;
const pele = await import('./node_modules/pele/dist/pele.js');
for (const src of [
  'quadrantChart\n  "Campaign A": [0.3, 0.6]',
  'quadrantChart\n  A B: [0.3, 0.6]',
  'quadrantChart\n  A: [0.3, 0.6] radius: 9, color: #ff0000',
  'quadrantChart\n  A: [0.3, 0.6] radius: 9,color: #ff0000',
  'quadrantChart\n  A: [0.3, 0.6] radius: 9 , color: #ff0000',
  'quadrantChart\n  A: [0.3,0.6] radius: 9',
  'quadrantChart\n  A: [0.3, 0.6] color: red',
]) {
  try { const r=pele.render(src,{idPrefix:'p'}); const root=document.createElement('div'); root.innerHTML=r.svg; const p=root.querySelector('circle.pele-point'); const labels=Array.from(root.querySelectorAll('text')).map(t=>t.textContent).slice(0,4); console.log(JSON.stringify({src:src.split('\n')[1], ok:true, label:labels, r:p&&p.getAttribute('r'), style:p&&p.getAttribute('style')})); }
  catch(e){ console.log(JSON.stringify({src:src.split('\n')[1], ok:false, err:String(e.message).split('\n')[0]})); }
}
