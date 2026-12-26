"use strict";

/* Static neck and movable markings use the same coordinates on both screen sizes. */
const narrow = matchMedia("(max-width:680px), (max-height:500px) and (orientation:landscape)");
const visibleFrets = 4;
let fretboardGeometry;

function buildFretboard(neck,first,keys,showFretLabels){
  const narrowBoard = narrow.matches;
  const width = narrowBoard ? 424 : 660;
  const start = narrowBoard ? 36 : 38;
  const top = showFretLabels ? 36 : 0, pitch = narrowBoard ? 34 : 36;
  const y = n => top + 23 + (n-1)*pitch;
  const height = y(6)+23;
  const cell = (width-start)/visibleFrets;
  const x = n => start + (n-first)*cell;
  const center = n => x(n)+cell*.5;
  const fingerX = n => x(n)+cell*.71;
  keys.forEach((key,i)=>{
    key.style.top = (y(i+1)-pitch/2)*100/(height+2)+"%";
    key.style.height = pitch*100/(height+2)+"%";
  });
  neck.setAttribute("viewBox","0 0 "+width+" "+(height+2));
  let svg = `
    <defs>
      <linearGradient id="wood" x2="0%" y2="100%">
        <stop stop-color="#613f2c"/><stop offset=".14" stop-color="#533525"/>
        <stop offset=".55" stop-color="#472e22"/><stop offset=".8" stop-color="#543627"/>
        <stop offset="1" stop-color="#392218"/>
      </linearGradient>
      <linearGradient id="metal">
        <stop stop-color="#75685c"/><stop offset=".26" stop-color="#c5b9ab"/><stop offset=".46" stop-color="#ede9df"/>
        <stop offset=".71" stop-color="#aba299"/><stop offset="1" stop-color="#65594d"/>
      </linearGradient>
      <linearGradient id="wire" x2="0%" y2="100%">
        <stop stop-color="#81766b"/><stop offset=".28" stop-color="#f8f2dd"/>
        <stop offset=".6" stop-color="#cabca7"/><stop offset="1" stop-color="#857666"/>
      </linearGradient>
      <linearGradient id="pearl" x2="100%" y2="60%">
        <stop stop-color="#b6a48b"/><stop offset=".5" stop-color="#e1d7c6"/><stop offset="1" stop-color="#ac9a84"/>
      </linearGradient>
      <linearGradient id="press" x2="0%" y2="100%">
        <stop stop-color="#ffc766"/><stop offset="1" stop-color="#ffa830"/>
      </linearGradient>
      <clipPath id="board"><rect x="${start}" y="${top}" width="${width-start}" height="${height-top}" rx="7"/></clipPath>
    </defs>
    <g clip-path="url(#board)">
    <rect x="${start}" y="${top}" width="${width-start}" height="${height-top}" fill="url(#wood)"/>`;
  // Fine, deterministic grain, redrawn only on changes of position or layout.
  let seed = 59;
  function noise(){ seed = (seed*16807)%2147483647; return seed/2147483647; }
  for(let i=0;i<320;i++){
    const sx = Math.round(noise()*width)-90, sy = Math.round(top+noise()*(height-top));
    const dx = Math.round(25+noise()*260);
    svg += `<path d="M${sx} ${sy} q${dx*.5} ${Math.round(noise()*7-3)} ${dx} ${Math.round(noise()*4-2)}" fill="none" stroke="${i%3 ? "#1b0e05" : "#df9a5c"}" stroke-opacity="${(.035+noise()*.135).toFixed(2)}" stroke-width="${(.35+noise()*1.25).toFixed(2)}"/>`;
  }
  svg += `<path d="M${start} ${top+1}H${width}M${start} ${height-1}H${width}" stroke="#aa8162" stroke-width="2" opacity=".8"/>`;
  svg += `<rect id="fretHighlight" y="${top}" width="${cell}" height="${height-top}" fill="#fdaa3c" opacity=".13"/>`;
  for(let i=first;i<first+visibleFrets;i++){
    if([3,5,7,9].includes(i)){
      svg += `<circle cx="${center(i)-(narrowBoard ? 5 : 0)}" cy="${(y(3)+y(4))/2}" r="8" fill="url(#pearl)" opacity=".84"/>`;
    }
  }
  for(let i=first;i<=first+visibleFrets;i++){
    const at = x(i), nut = i===1;
    svg += `<rect x="${at-4}" y="${top}" width="10" height="${height-top}" fill="#120b06" opacity=".55"/>
      <rect x="${at-3}" y="${top}" width="${nut ? 10 : 6}" height="${height-top}" fill="${nut ? "#f5e8cb" : "url(#metal)"}"/>`;
  }
  for(let n=1;n<=6;n++){
    const thickness = [0,1.3,1.7,2.1,3.2,4.1,5.1][n];
    svg += `<path d="M${start} ${y(n)+2}H${width}" stroke="#160c06" stroke-opacity=".68" stroke-width="${thickness+1}"/>
      <rect x="${start}" y="${y(n)-thickness/2}" height="${thickness}" width="${width-start}" fill="${n<4 ? "#e5ded2" : "url(#wire)"}"/>`;
    if(n>=4) svg += `<path d="M${start} ${y(n)}H${width}" stroke="#3b291e" opacity=".36" stroke-dasharray=".65 1.65" stroke-width="${thickness}"/>`;
  }
  neck.innerHTML = svg + '</g>'+
    (showFretLabels ? '<g id="fretLabels" text-anchor="middle" font-size="17"></g>' : '')+
    '<g id="marks" text-anchor="middle" font-size="17" font-weight="690"></g>';
  return {neck, first, narrowBoard, showFretLabels, x, center, fingerX, y, start, width};
}

/* Fingers are [finger number, fret, string, optional last string for a barre].
   The first string is at the top. A zero highlight or pick clears that cue. */
function drawFretboard({first, highlight, fingers, activeStrings, pick=0, label, keys=[], showFretLabels=true}){
  const neck = document.getElementById("neck");
  if(!fretboardGeometry || fretboardGeometry.neck!==neck ||
     fretboardGeometry.first!==first || fretboardGeometry.narrowBoard!==narrow.matches ||
     fretboardGeometry.showFretLabels!==showFretLabels){
    fretboardGeometry = buildFretboard(neck,first,keys,showFretLabels);
  }
  const {x,center,fingerX,y,start,width} = fretboardGeometry;
  if(fretboardGeometry.highlight!==highlight){
    fretboardGeometry.highlight = highlight;
    // The clipping path hides the highlight to the left when highlight is zero.
    neck.querySelector("#fretHighlight").setAttribute("x",x(highlight));
    if(showFretLabels){
      let labels = "";
      for(let i=first;i<first+visibleFrets;i++){
        labels += `<text x="${center(i)}" y="21" fill="${i===highlight ? "#ffb44d" : "#b2b1b8"}" font-weight="${i===highlight ? 760 : 540}">${i}</text>`;
      }
      neck.querySelector("#fretLabels").innerHTML = labels;
    }
  }
  let markup = "";
  for(let n=1;n<=6;n++){
    const on = activeStrings.includes(n);
    if(n===pick){
      markup += `<circle cx="14" cy="${y(n)}" r="13" fill="#ffb44d"/>
        <path d="M${start} ${y(n)}H${width}" stroke="#ffb44d" stroke-width="10" opacity=".24"/>
        <path d="M${start} ${y(n)}H${width}" stroke="#ffd184" stroke-width="3"/>`;
    }
    markup += `<text x="14" y="${y(n)+6}" fill="${n===pick ? "#22170c" : on ? "#ffb44d" : "#adaeb7"}">${n}</text>`;
  }
  for(const [num,fret,string,last=string] of fingers){
    const px=fingerX(fret), py=y(string), h=y(last)-py;
    markup += `<rect x="${px-15}" y="${py-12}" width="30" height="${h+30}" rx="15" fill="#170c05" opacity=".54"/>
      <rect x="${px-15}" y="${py-15}" width="30" height="${h+30}" rx="15" fill="url(#press)" stroke="#ffd186" stroke-width="1.5"/>
      <text x="${px}" y="${py+h/2+6}" font-weight="760" fill="#2b1907">${num}</text>`;
  }
  neck.querySelector("#marks").innerHTML = markup;
  neck.setAttribute("aria-label",label);
}
