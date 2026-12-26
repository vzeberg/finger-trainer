"use strict";

// Standard tuning, indexed from the thin first string.
const tuning = [null,64,59,55,50,45,40];
const frequencyAt = (string,fret)=>440 * 2 ** ((tuning[string]+fret-69)/12);

/* Plucked string with a fractional delay. Allow for the half-sample delay
   in the averaging filter so changing the sample rate doesn't detune it. */
function guitarBuffer(ctx,n,freq){
  const sr = ctx.sampleRate, size = Math.round(sr*1.72);
  const buffer = ctx.createBuffer(1,size,sr), data = buffer.getChannelData(0);
  const period = sr/freq;
  const length = Math.floor(period-.5), fraction = period-.5-length;
  const loop = new Float32Array(length);
  const pluck = .165+n*.009;
  // A rounded triangular pluck with a short, softer pick transient.
  for(let i=0;i<length;i++){
    const t = i/length;
    const wave = t<pluck ? t/pluck : (1-t)/(1-pluck);
    loop[i] = 2*wave-1;
  }
  let previous = loop[length-1], filtered = (previous+loop[length-2])*.5;
  let brightness=0, pick=0, peak=0;
  const loss = Math.exp(-(2.15+freq*.0012)/freq);
  const transient = Math.exp(-1/(.012*sr));
  let attack = 1;
  for(let i=0, j=0;i<size;i++){
    const sample = loop[j], avg = .5*(sample+previous);
    loop[j] = loss*(avg+(filtered-avg)*fraction);
    // Bridge response and the short noise of a fingertip leaving the string.
    brightness += .46*((sample-previous)*period*.072-brightness);
    if(attack>.0001) pick = .68*pick+.32*(2*Math.random()-1);
    const tap = attack>.0001 ? .16*pick + .12*Math.sin(2*Math.PI*196*i/sr) : 0;
    const value = (sample*.65+brightness+tap*attack)*Math.min(1,i/(.002*sr),(size-1-i)/(.085*sr));
    data[i] = value;
    peak = Math.max(peak,Math.abs(value));
    attack *= transient;
    previous = sample;
    filtered = avg;
    if(++j===length) j=0;
  }
  for(let i=0;i<size;i++) data[i] /= peak;
  return buffer;
}

function showSound(sound){
  const $ = id => document.getElementById(id);
  $("sound").setAttribute("aria-pressed",sound);
  $("sound").title = sound ? "Выключить звук" : "Включить звук";
  $("soundWaves").setAttribute("d",sound ? "M16 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13" : "m16 9 6 6m0-6-6 6");
}

document.addEventListener("keydown",e=>{
  if(e.code!=="Space" || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if(e.target.closest("a,button,input,select,textarea,[contenteditable]") && e.target!==document.getElementById("start")) return;
  e.preventDefault();
  if(!e.repeat) document.getElementById("start").click();
});
if(document.fullscreenEnabled){
  const expand = document.getElementById("expand");
  expand.hidden = false;
  expand.onclick = ()=>{
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    request.catch(()=>{ expand.hidden = true; });
  };
  document.addEventListener("fullscreenchange",()=>{
    const full = !!document.fullscreenElement;
    expand.title = full ? "Выйти из полноэкранного режима" : "На весь экран";
    expand.setAttribute("aria-label",expand.title);
    expand.querySelector("use").setAttribute("href",full ? "#i-shrink" : "#i-expand");
  });
}
