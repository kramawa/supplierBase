const planet = document.querySelector('.planet');
const points = Array.from(planet.querySelectorAll('.point'));
const total = document.querySelector('#total');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d');
const radians = Math.PI / 180;
const tilt = 25 * radians;
const sinTilt = Math.sin(tilt);
const cosTilt = Math.cos(tilt);
const radius = 388;
function spherical(longitude, latitude) {
  const lon = (longitude - 5) * radians;
  const lat = latitude * radians;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}
const continents = globeLand.map(([lon, lat]) => spherical(lon, lat));
const markers = points.map((element, index) => {
  const x = (parseFloat(element.style.left) * 8.4 - 420) / radius;
  const y = (420 - parseFloat(element.style.top) * 8.4) / radius;
  const depth = Math.sqrt(Math.max(0, 1 - x*x - y*y));
  element.style.setProperty('--light', String(.5 + (index * 19 % 51) / 100));
  return [x, y * cosTilt + depth * sinTilt, depth * cosTilt - y * sinTilt];
});
const lines = [];
for (let lat = -80; lat <= 80; lat += 20) {
  lines.push(Array.from({length:181}, (_, i) => spherical(i*2-180, lat)));
}
for (let lon = -180; lon < 180; lon += 20) {
  lines.push(Array.from({length:91}, (_, i) => spherical(lon, i*2-90)));
}
function draw(angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  function project([x,y,z]) {
    const depth = z*c-x*s;
    return [420+radius*(x*c+z*s),420-radius*(y*cosTilt-depth*sinTilt),y*sinTilt+depth*cosTilt];
  }
  context.clearRect(0,0,840,840);
  const shade = context.createRadialGradient(280,230,15,420,420,radius);
  shade.addColorStop(0,'#243748'); shade.addColorStop(.84,'#101d2a'); shade.addColorStop(1,'#334657');
  context.fillStyle = shade;
  context.beginPath();context.arc(420,420,radius,0,2*Math.PI);context.fill();
  context.strokeStyle = '#283a49';
  context.beginPath();
  for (const line of lines) {
    let connected = false;
    for (const point of line) {
      const [x,y,z] = project(point);
      if(z<=0){connected=false;continue;}
      if(connected) context.lineTo(x,y); else context.moveTo(x,y);
      connected=true;
    }
  }
  context.stroke();
  context.fillStyle='#526879';context.beginPath();
  for(const point of continents){
    const [x,y,z]=project(point);
    if(z<=0) continue;
    context.moveTo(x+1.7,y);context.arc(x,y,1.7,0,2*Math.PI);
  }
  context.fill();
  markers.forEach((point,i)=>{
    const [x,y,z]=project(point);
    points[i].hidden=z<=0;
    points[i].style.left=x/8.4+'%';points[i].style.top=y/8.4+'%';
  });
}
const card = document.querySelector('#profile-card');
const loginLink = card.querySelector('.locked-link');
let selected = null;

function closeCard(restoreFocus = false) {
  if (!selected) return;
  selected.setAttribute('aria-expanded', 'false');
  if (restoreFocus && !selected.hidden) selected.focus({preventScroll:true});
  card.hidden = true;
  selected = null;
}

function positionCard() {
  if (!selected) return;
  if (selected.hidden) {
    closeCard();
    return;
  }
  const left = selected.offsetLeft - card.offsetWidth / 2;
  const top = selected.offsetTop - card.offsetHeight - 14;
  card.style.left = Math.max(0, Math.min(left, planet.clientWidth - card.offsetWidth)) + 'px';
  card.style.top = (top >= 0 ? top : selected.offsetTop + 14) + 'px';
}

for (const point of points) {
  point.setAttribute('aria-haspopup','dialog');
  point.setAttribute('aria-controls',card.id);
  point.setAttribute('aria-expanded','false');
}
planet.addEventListener('click', event => {
  let point = event.target.closest('.point');
  if (!point) return;
  event.preventDefault();
  if (event.detail > 0) {
    // Enlarged touch targets can overlap. Choose the closest visible marker.
    const box = planet.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    let nearest = Infinity;
    for (const candidate of points) {
      if (candidate.hidden) continue;
      const distance = Math.hypot(candidate.offsetLeft-x, candidate.offsetTop-y);
      if (distance < nearest) { nearest = distance; point = candidate; }
    }
  }
  const toggleOff = selected === point;
  closeCard(toggleOff);
  if (toggleOff) return;
  selected = point;
  point.setAttribute('aria-expanded','true');
  card.querySelector('.profile-kind').textContent = point.dataset.role + ' profile';
  card.hidden = false;
  positionCard();
  loginLink.focus({preventScroll:true});
});
card.querySelector('.dismiss').addEventListener('click', () => closeCard(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeCard(true);
});
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('#profile-card, .point')) closeCard();
});
card.addEventListener('focusout', event => {
  if (event.relatedTarget && !card.contains(event.relatedTarget)) closeCard();
});

if (context) {
  canvas.width = canvas.height = 840;
  canvas.setAttribute('aria-hidden','true');
  planet.prepend(canvas);
  const origin = points.map(point => [point.style.left,point.style.top]);
  let previous = -1;
  let lastPulse = -Infinity;
  let nextMarker = 0;
  function pulseMarker() {
    if (performance.now() - lastPulse < 380) return;
    const visible = points.filter(point => !point.hidden);
    if (!visible.length) return;
    const marker = visible[nextMarker % visible.length];
    nextMarker += 7;
    marker.classList.add('pulse');
    lastPulse = performance.now();
  }
  planet.addEventListener('animationend', event => {
    if (event.animationName === 'marker-pulse') event.target.classList.remove('pulse');
  });
  let pending = false;
  let countStarted = false;
  function count(time, start) {
    const progress = reducedMotion.matches ? 1 : Math.min(1,(time-start)/1350);
    total.textContent = String(Math.round(points.length * (1-(1-progress)**3)));
    if (progress < 1) requestAnimationFrame(next => count(next,start));
  }
  function update() {
    pending = false;
    const distance = Math.max(260, planet.getBoundingClientRect().bottom + scrollY - innerHeight * .55);
    const progress = reducedMotion.matches ? 0 : Math.min(1,Math.max(0,scrollY/distance));
    if (progress !== previous) {
      const moved = previous >= 0 && !reducedMotion.matches;
      canvas.hidden = progress === 0;
      if (progress > 0) draw(58*radians*(1-(1-progress)**2));
      else points.forEach((point,i) => {
        point.hidden = false;
        [point.style.left,point.style.top] = origin[i];
      });
      if (moved) pulseMarker();
      previous = progress;
    }
    positionCard();
    if (!countStarted && (scrollY > 0 || reducedMotion.matches)) {
      countStarted = true;
      const start = performance.now();
      count(start,start);
    }
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }
  total.textContent = '0';
  addEventListener('scroll',schedule,{passive:true});
  addEventListener('resize',schedule);
  reducedMotion.addEventListener('change',schedule);
  update();
}
