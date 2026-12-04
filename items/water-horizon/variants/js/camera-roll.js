// Estimate image-plane roll relative to a fixed view of the room. Only small
// grayscale patches are sampled; the centre is excluded to avoid following a face.
const width = 144, height = 108;
const median = values => values.sort((a,b) => a-b)[Math.floor(values.length / 2)];

function landmarks(frame) {
  const points = [];
  for (let y = 10; y < height - 9; y += 12) {
    for (let x = 10; x < width - 9; x += 12) {
      if (Math.abs(x - width/2) < 28 && Math.abs(y - height/2) < 33) continue;
      let xx = 0, yy = 0, xy = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
        const k = (y+j)*width+x+i;
        const dx = frame[k+1] - frame[k-1], dy = frame[k+width] - frame[k-width];
        xx += dx*dx; yy += dy*dy; xy += dx*dy;
      }
      const score = xx*yy - xy*xy;
      if (score / Math.max(1, xx+yy) > 420) points.push({x, y, score});
    }
  }
  return points.sort((a,b) => b.score-a.score).slice(0,36);
}

function estimate(ref, current, points, pose) {
  const c = Math.cos(pose.angle), s = Math.sin(pose.angle);
  const offsets = [];
  for (let j = -4; j <= 4; j+=2) for (let i = -4; i <= 4; i+=2) {
    const rx=c*i-s*j, ry=s*i+c*j, ix=Math.floor(rx), iy=Math.floor(ry);
    offsets.push({src:j*width+i, dst:iy*width+ix, fx:rx-ix, fy:ry-iy});
  }
  const matches = [];
  for (const {x,y} of points) {
    const a = x-width/2, b = y-height/2, src = y*width+x;
    const px = Math.round(width/2+c*a-s*b+pose.dx), py = Math.round(height/2+s*a+c*b+pose.dy);
    let best = Infinity, mx, my;
    for (let v = Math.max(6,py-6); v <= Math.min(height-7,py+6); v++) {
      for (let u = Math.max(6,px-6); u <= Math.min(width-7,px+6); u++) {
        let sum = 0, squares = 0;
        for (const sample of offsets) {
          const k=v*width+u+sample.dst;
          const upper=current[k]+sample.fx*(current[k+1]-current[k]);
          const lower=current[k+width]+sample.fx*(current[k+width+1]-current[k+width]);
          const d = ref[src+sample.src] - (upper+sample.fy*(lower-upper));
          sum += d; squares += d*d;
        }
        const error = squares/offsets.length - (sum / offsets.length)**2;
        if (error < best) { best = error; mx = u; my = v; }
      }
    }
    if (best < 240) matches.push({a,b,u:mx-width/2,v:my-height/2});
  }
  if (matches.length < 6) return null;
  // Distant pairs estimate roll independently of camera translation. A median
  // and a spatial consensus reject foreground movement and ambiguous patches.
  const angles = [];
  for (let i = 0; i < matches.length; i++) for (const q of matches.slice(i+1)) {
    const p = matches[i], ax=q.a-p.a, ay=q.b-p.b, bx=q.u-p.u, by=q.v-p.v;
    if (ax*ax+ay*ay > 36*36) angles.push(Math.atan2(ax*by-ay*bx,ax*bx+ay*by));
  }
  if (angles.length < 6) return null;
  const angle = median(angles), cs=Math.cos(angle), sn=Math.sin(angle);
  const xs = matches.map(p=>p.u-cs*p.a+sn*p.b);
  const ys = matches.map(p=>p.v-sn*p.a-cs*p.b);
  const dx=median([...xs]), dy=median([...ys]);
  const inliers=matches.filter((p,i)=>Math.hypot(xs[i]-dx,ys[i]-dy)<2.8);
  if (inliers.length < Math.max(6,matches.length*.55)) return null;
  return {angle, dx, dy};
}

export async function startCameraRoll(onRoll, onStatus, signal) {
  const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{width:320,height:240,facingMode:'user'}});
  const video = document.createElement('video');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  let frame = 0, ref, points, pose, last = -Infinity;
  const stop = () => {
    cancelAnimationFrame(frame);
    for (const track of stream.getTracks()) track.stop();
    video.pause();
    video.srcObject = null;
    ref = points = null;
  };
  if (signal.aborted) { stop(); return; }
  signal.addEventListener('abort', stop, {once:true});
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try { await video.play(); } catch (error) { stop(); throw error; }
  if (signal.aborted) return;
  stream.getVideoTracks()[0].addEventListener('ended', () => onStatus('ended'), {signal});
  function sample(now) {
    if (signal.aborted) return;
    frame = requestAnimationFrame(sample);
    if (now-last < 64 || video.readyState < 2) return;
    last = now;
    ctx.drawImage(video,0,0,width,height);
    const data = ctx.getImageData(0,0,width,height).data;
    const gray = new Uint8Array(width*height);
    const luma = new Uint8Array(gray.length);
    for (let i=0;i<luma.length;i++) luma[i]=(data[4*i]*3+data[4*i+1]*6+data[4*i+2])/10;
    for (let i=width+1;i<gray.length-width-1;i++) {
      gray[i]=(luma[i]*4+luma[i-1]+luma[i+1]+luma[i-width]+luma[i+width])/8;
    }
    if (!ref) {
      points = landmarks(gray);
      if (points.length < 8) { onStatus('lost'); return; }
      ref = gray;
      pose = {angle:0,dx:0,dy:0};
      onStatus('tracking');
      return;
    }
    const next = estimate(ref,gray,points,pose);
    if (!next) { onStatus('lost'); return; }
    pose = next;
    onStatus('tracking');
    onRoll(Math.tan(next.angle)*2.2);
  }
  frame = requestAnimationFrame(sample);
}
