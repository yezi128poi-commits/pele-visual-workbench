import { JSDOM } from "jsdom";
import * as pele from "pele";
const dom=new JSDOM("<!doctype html><html><body></body></html>",{pretendToBeVisual:true});
const {window}=dom;
for (const key of ["window","document","HTMLElement","SVGElement","Element","Node","DOMParser","XMLSerializer"]) globalThis[key]=window[key];
Object.defineProperty(globalThis,"navigator",{value:window.navigator,configurable:true});
globalThis.getComputedStyle=window.getComputedStyle.bind(window);
globalThis.requestAnimationFrame=(cb)=>setTimeout(()=>cb(Date.now()),0);
globalThis.cancelAnimationFrame=(id)=>clearTimeout(id);
window.HTMLCanvasElement.prototype.getContext=()=>null;
const sources={
 duplicate:'pie title 重复\n    "甲" : 40\n    "甲" : 60',
 nine:'pie title 九片\n    "一" : 1\n    "二" : 2\n    "三" : 3\n    "四" : 4\n    "五" : 5\n    "六" : 6\n    "七" : 7\n    "八" : 8\n    "九" : 9',
 colonLabel:'pie title 冒号\n    "甲: 乙" : 40\n    "丙" : 60',
};
for (const [name,src] of Object.entries(sources)){
 try{
  const res=pele.render(src);
  const svg=new JSDOM(res.svg).window.document.querySelector("svg");
  const slices=Array.from(svg.querySelectorAll("path.pele-slice")).map(p=>({id:p.getAttribute("data-id"),fill:p.getAttribute("fill")}));
  const texts=Array.from(svg.querySelectorAll("text")).map(t=>t.textContent);
  console.log(name,JSON.stringify({slices,texts,legend:Array.from(svg.querySelectorAll(".pele-legend-item")).map(x=>x.textContent)}));
 }catch(e){console.log(name,"ERR",String(e).slice(0,200));}
}
