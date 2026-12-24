(function(){if(window.__jnav)return;window.__jnav=1;
document.addEventListener('keydown',function(e){if(e.target&&/INPUT|TEXTAREA/.test(e.target.tagName))return;var id=e.key==='ArrowRight'?'knext':e.key==='ArrowLeft'?'kprev':null;if(!id)return;var a=document.getElementById(id);if(a){e.preventDefault();a.click();}});
document.addEventListener('click',function(e){var s=e.target.closest&&e.target.closest('.story');if(s){s.style.display='none';}});
})();
/* fit each fixed-size screen to the window: scales down (or up, max 1.6x) and centres it */
(function(){if(window.__jfit)return;window.__jfit=1;
function fit(){var r=document.querySelector('.r');if(!r)return false;
 var w=r.offsetWidth,h=r.offsetHeight,W=window.innerWidth,H=window.innerHeight;if(!w||!h)return false;
 var s=Math.min(W/w,H/h,1.6);if(Math.abs(W-w)<3&&Math.abs(H-h)<3)s=1;
 r.style.transformOrigin='0 0';r.style.transform=s===1?'':'scale('+s+')';
 r.style.marginLeft=Math.max(0,(W-w*s)/2)+'px';r.style.marginTop=Math.max(0,(H-h*s)/2)+'px';
 var b=document.body;b.style.overflow='hidden';b.style.margin='0';b.style.height='100vh';
 var bg=r.style.background||r.style.backgroundColor;b.style.background=(w<500)?'#E8E8E8':(bg||'#F2F2F2');document.documentElement.style.background=b.style.background;
 return true;}
var n=0;(function wait(){if(!fit()&&n++<200)setTimeout(wait,50);else setTimeout(fit,300);})();
window.addEventListener('resize',fit);
if(window.MutationObserver){var mo=new MutationObserver(function(){if(document.querySelector('.r')){fit();}});mo.observe(document.documentElement,{childList:true,subtree:true});setTimeout(function(){mo.disconnect();},4000);}
})();
/* page transitions: colour expand for chapter moves, crossfade elsewhere, none when the same screen just changes state */
(function(){if(window.__jtr)return;window.__jtr=1;
var K='jr_tr',D=520,E='cubic-bezier(.7,0,.2,1)';
function ss(k,v){try{if(v===undefined)return sessionStorage.getItem(k);if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);}catch(e){return null;}}
function rm(){return !!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);}
function sig(){var r=document.querySelector('.r');if(!r)return '';var h=r.querySelector('header')||r.querySelector('nav');return r.offsetWidth+'|'+(h?h.textContent.replace(/\s+/g,' ').trim():'');}
var st=document.createElement('style');st.textContent='html.jr-soft .in,html.jr-soft .in2,html.jr-soft .in3,html.jr-soft .in4,html.jr-soft .fade,html.jr-soft .grow,html.jr-soft .rise{animation:none!important}html.jr-soft .story{display:none!important}html.jr-fadein .r{animation:jrfin .34s cubic-bezier(.2,0,0,1) backwards}@keyframes jrfin{from{opacity:0;transform:translateY(8px)}}';
(document.head||document.documentElement).appendChild(st);
/* arrival */
var raw=ss(K),o=null;if(raw){ss(K,null);try{o=JSON.parse(raw);}catch(e){}}
var cover=null;
if(o&&o.t==='color'&&!rm()){cover=document.createElement('div');cover.setAttribute('aria-hidden','true');cover.style.cssText='position:fixed;inset:0;z-index:99999;pointer-events:none;background:'+o.c;document.documentElement.appendChild(cover);}
function ready(cb){var n=0;(function w(){var r=document.querySelector('.r');if(r&&r.offsetWidth&&r.children.length>1)cb(r);else if(n++<200)setTimeout(w,30);else cb(null);})();}
if(o)ready(function(r){
 if(cover){document.documentElement.classList.add('jr-fadein');requestAnimationFrame(function(){cover.style.transition='opacity '+(D-120)+'ms ease, transform '+D+'ms '+E;cover.style.opacity='0';cover.style.transform='scale(1.04)';setTimeout(function(){cover.remove();},D+40);});setTimeout(function(){document.documentElement.classList.remove('jr-fadein');},800);return;}
 if(o.s&&o.s===sig()){document.documentElement.classList.add('jr-soft');setTimeout(function(){document.documentElement.classList.remove('jr-soft');},1800);}
 else if(!rm()){document.documentElement.classList.add('jr-fadein');setTimeout(function(){document.documentElement.classList.remove('jr-fadein');},800);}
});
/* leaving */
document.addEventListener('click',function(e){if(window.__jtrgo){window.__jtrgo=0;return;}
 var a=e.target.closest&&e.target.closest('a[href]');if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey)return;var h=a.getAttribute('href');if(!/\.dc\.html/.test(h))return;
 var tr=a.getAttribute('data-tr');
 if(!tr||rm()){ss(K,JSON.stringify({t:'nav',s:sig()}));return;}
 e.preventDefault();e.stopPropagation();
 var b=a.getBoundingClientRect(),c=tr==='self'?getComputedStyle(a).backgroundColor:tr,W0=innerWidth,H0=innerHeight;
 var pre=a.getAttribute('data-tr-from'),pe=pre&&a.closest(pre),T0=0;
 if(pe){var pr=pe.getBoundingClientRect(),pcs=getComputedStyle(pe),pd=document.createElement('div');pd.setAttribute('aria-hidden','true');
  pd.style.cssText='position:fixed;z-index:99998;pointer-events:none;left:0;top:0;width:'+W0+'px;height:'+H0+'px;background:'+pcs.backgroundColor+';border-radius:'+pcs.borderTopLeftRadius+';transform-origin:0 0;transform:translate('+pr.left+'px,'+pr.top+'px) scale('+(pr.width/W0)+','+(pr.height/H0)+');transition:transform 420ms cubic-bezier(.6,0,.2,1),border-radius 420ms';
  document.body.appendChild(pd);pd.getBoundingClientRect();requestAnimationFrame(function(){pd.style.transform='none';pd.style.borderRadius='0';});
  var ar=a.getBoundingClientRect(),sx=W0/pr.width,sy=H0/pr.height,yc=document.createElement('div');
  yc.style.cssText='position:absolute;border-radius:50%;background:'+c+';left:'+((ar.left-pr.left)*sx)+'px;top:'+((ar.top-pr.top)*sy)+'px;width:'+(ar.width*sx)+'px;height:'+(ar.height*sy)+'px;transition:left 420ms cubic-bezier(.6,0,.2,1),top 420ms cubic-bezier(.6,0,.2,1),width 420ms cubic-bezier(.6,0,.2,1),height 420ms cubic-bezier(.6,0,.2,1)';
  pd.style.overflow='hidden';pd.appendChild(yc);
  var nl=W0-ar.width*0.62,nt=H0-ar.height*0.62;requestAnimationFrame(function(){yc.style.left=nl+'px';yc.style.top=nt+'px';yc.style.width=ar.width+'px';yc.style.height=ar.height+'px';});
  b={left:nl,top:nt,width:ar.width,height:ar.height};T0=440;}
 var cx=b.left+b.width/2,cy=b.top+b.height/2,W=innerWidth,H=innerHeight,R=Math.hypot(Math.max(cx,W-cx),Math.max(cy,H-cy))+20;
 var d=document.createElement('div');d.setAttribute('aria-hidden','true');d.style.cssText='position:fixed;z-index:99999;pointer-events:none;border-radius:50%;background:'+c+';left:'+(cx-R)+'px;top:'+(cy-R)+'px;width:'+(2*R)+'px;height:'+(2*R)+'px;transform:scale('+(Math.max(b.width,b.height)/(2*R))+');transition:transform '+D+'ms '+E;
 setTimeout(function(){document.body.appendChild(d);d.getBoundingClientRect();requestAnimationFrame(function(){d.style.transform='scale(1)';});},T0);
 ss(K,JSON.stringify({t:'color',c:c}));
 setTimeout(function(){window.__jtrgo=1;a.click();},D+T0);
},true);
})();
