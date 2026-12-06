(() => {
  'use strict';

  const count = 96;
  const step = 1 / 240;
  const headspace = .223;
  const bottomInset = 13;
  const fillScale = .995;
  const labelReferenceFill = .45;
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
  const fragment = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 pixel;
  uniform vec2 size;
  uniform float crest[96];
  uniform sampler2D ink;
  uniform float t, light, impact, reduced;

  float surface(float x) {
    float p = clamp(x, 0., 1.) * 95.;
    int i = min(int(p), 94);
    return mix(crest[i], crest[i + 1], p - float(i));
  }
  float bump(float x, float width) {
    return exp(-x*x/(width*width));
  }
  vec3 environment(vec2 p, float incidence) {
    float side = p.x + .42*p.y;
    vec3 sky = mix(vec3(.026,.132,.203), vec3(.20,.51,.67), smoothstep(.16,1.27,side));
    float window = bump(p.x + p.y*.43 - .90 - incidence*.12,.19);
    float windowEdge = bump(p.x + p.y*.43 - 1.04 - incidence*.12,.054);
    return sky + window*vec3(.14,.29,.35) + windowEdge*vec3(.12,.22,.24);
  }

  // Three crossing wave trains provide derivatives below the height-field resolution.
  vec2 microGradient(vec2 p, float time) {
    return vec2(.94,.34)*sin(dot(p,vec2(31.,15.))-time*2.2)
         + vec2(-.43,.90)*sin(dot(p,vec2(-23.,42.))+time*1.7)*.62
         + vec2(.57,-.81)*sin(dot(p,vec2(69.,-51.))-time*3.5)*.27;
  }

  vec2 refractedInkUV(vec2 p, float rim, float depth, vec3 rayBend, vec2 detail, float time) {
    // Map the contact line to itself, then gradually return to screen coordinates.
    float growth = 1.-exp(-depth/11.);
    float envelope = bump(depth,53.);
    float ripple = sin(29.*p.x + 17.*rim - 1.9*time + 3.5*detail.y);
    float lateral = clamp(54.*rayBend.x + 25.*detail.x + 5.*ripple,-14.,14.);
    float stretch = (.80+.09*ripple)*bump(depth,45.);
    float sampleX = p.x + lateral*growth*envelope/size.x;
    float sampleY = surface(sampleX) + (p.y-rim)*(1.-stretch);
    return vec2(sampleX,sampleY);
  }

  void main() {
    vec2 p = vec2(uv.x,1.-uv.y);
    float x = p.x;
    float rim = surface(x);
    float dx = 1./95.;
    float slope = (surface(x+dx)-surface(x-dx))*size.y/(2.*dx*size.x);
    float signedDepth = (p.y-rim)*size.y*inversesqrt(1.+slope*slope);
    float depth = max(0.,signedDepth);
    float wet = smoothstep(-.65,.65,signedDepth);
    float edge = min(x,1.-x);
    float wall = exp(-edge*56.);
    float time = t*(1.-reduced);

    vec3 air = environment(p,light)*.52;
    air *= .72+.28*bump(x-.53,.57);
    if (wet <= 0.) {
      pixel = vec4(mix(air,vec3(.96,.985,1.),texture(ink,p).a),1.);
      return;
    }

    // The surface, near wall and deeper body share a continuously changing normal.
    float bend = exp(-depth/(16.+7.*abs(slope)));
    vec2 projected = vec2(x,(p.y-rim)*size.y/size.x) + vec2(0.,rim*.35);
    vec2 detail = microGradient(projected,time) * (.04+.09*impact) * (1.-reduced);
    vec3 normal = normalize(vec3(-slope*bend + detail.x,
                                  mix(.035,.96,bend)+detail.y*bend,
                                  mix(1.,.29,bend)));
    vec3 view = normalize(vec3((x-.5)*.45,.17,1.));
    vec3 incoming = -view;
    vec3 reflection = reflect(incoming,normal);
    vec3 transmission = refract(incoming,normal,1./1.333);
    float facing = max(0.,dot(normal,view));
    float fresnel = .0204 + .9796*pow(1.-facing,5.);

    // Trace a short optical path through the depth of the vessel.
    float path = (31.+depth*.76)/max(.31,-transmission.z);
    vec2 through = p + transmission.xy*path/size;
    vec3 back = environment(through,light);
    vec3 extinction = exp(-vec3(.0091,.0036,.0019)*path);
    vec3 scatter = vec3(.024,.216,.269);
    vec3 body = back*extinction + scatter*(1.-extinction);
    body *= .92 + .10*bump(depth/size.y-.22,.39);

    // Perturbed normals focus light into broad, depth-softened caustics.
    vec2 focusUV = through + detail*depth/size;
    float phaseA = dot(focusUV,vec2(43.,-27.)) + time*.63;
    float phaseB = dot(focusUV,vec2(-37.,51.)) - time*.82;
    float folds = abs(cos(phaseA)+.91*cos(phaseB)+.32*sin(phaseA*1.64+phaseB));
    float focus = 1.-smoothstep(.025,.22+depth*.0025,folds);
    float beam = bump(through.x+through.y*.43-.92-light*.12,.22);
    body += vec3(.05,.22,.27)*focus*beam*exp(-depth/126.)*(.16+.25*impact);

    vec2 reflectedUV = vec2(.5+reflection.x*.57,1.-reflection.y*.79);
    vec3 mirror = environment(reflectedUV,light);
    vec3 halfVector = normalize(view+normalize(vec3(-.32+light*.32,.77,.56)));
    float highlight = pow(max(0.,dot(normal,halfVector)),37.);
    body = mix(body,mirror,clamp(fresnel*.93,0.,1.));
    body += vec3(.36,.62,.70)*highlight*(.22+.22*bend)*(.66+.34*beam);
    body += vec3(.020,.072,.087)*wall*bend*(.25+impact*.75);
    vec3 color = mix(air,body,wet);
    // Only the submerged ink sees the curved interface. The texture stays fixed.
    vec2 inkUV = p;
    if (depth > 0. && reduced < .5) {
      inkUV = refractedInkUV(p,rim,depth,transmission-incoming,detail,time);
    }
    float label = texture(ink,inkUV).a;
    vec3 dryInk = vec3(.96,.985,1.);
    vec3 wetInk = mix(vec3(.83,.944,.99),dryInk,.42*bend+.18*highlight);
    pixel = vec4(mix(clamp(color,0.,1.),mix(dryInk,wetInk,wet),label),1.);
  }`;

  function makeRenderer(canvas, ink) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
    if (!gl) return null;
    const shaders = [];
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `#version 300 es
      out vec2 uv;
      void main() {
        vec2 p = vec2(float((gl_VertexID << 1) & 2),float(gl_VertexID & 2));
        uv = p;
        gl_Position = vec4(p * 2. - 1.,0.,1.);
      }`],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      shaders.push(shader);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    shaders.forEach(shader => gl.deleteShader(shader));
    gl.useProgram(program);
    const uniforms = Object.fromEntries(['size','crest[0]','ink','t','light','impact','reduced']
      .map(name => [name, gl.getUniformLocation(program,name)]));
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(uniforms.ink, 0);

    return {
      draw(width, height, line, time, light, impact, reduced, inkChanged) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniforms.size, width, height);
        gl.uniform1fv(uniforms['crest[0]'], line);
        gl.uniform1f(uniforms.t, time);
        gl.uniform1f(uniforms.light, light);
        gl.uniform1f(uniforms.impact, impact);
        gl.uniform1f(uniforms.reduced, Number(reduced));
        if (inkChanged) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      destroy() {
        gl.deleteTexture(texture);
        gl.deleteProgram(program);
      }
    };
  }

  window.createWaterSurface = function createWaterSurface(canvas, initialFill) {
    const ink = document.createElement('canvas');
    const text = ink.getContext('2d');
    const backup = document.createElement('canvas');
    backup.setAttribute('aria-hidden', 'true');
    backup.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    const fallback = backup.getContext('2d');
    let renderer = null;
    function connectRenderer() {
      try { renderer = makeRenderer(canvas, ink); }
      catch { renderer = null; }
      canvas.dataset.renderer = renderer ? 'webgl2' : 'canvas';
      if (renderer) backup.remove();
      else canvas.after(backup);
    }
    connectRenderer();
    const wave = new Float32Array(count);
    const speed = new Float32Array(count);
    const next = new Float32Array(count);
    const line = new Float32Array(count);
    const target = { fill: initialFill, tilt: 0, force: 0, light: 0 };
    let fill = initialFill, levelSpeed = 0;
    let tilt = 0, tiltSpeed = 0, light = 0, impact = 0;
    let clock = 0, last = 0, accumulator = 0, frame = 0;
    let reduced = false, active = true, width = 1, height = 1, scale = 1;
    let previousLabel = '', previousLabelY = 0;
    let labelTop = 0, labelBottom = Infinity;
    let gesture, onInteract, pullEdge = 0, pullTarget = 0, pull = 0, pullSpeed = 0;
    const pointerEvents = new AbortController();

    function impulse(center, strength, width) {
      for (let i = 0; i < count; i++) {
        const offset = (i / (count - 1) - center) / width;
        speed[i] += strength * Math.exp(-offset * offset);
      }
    }

    function advance() {
      levelSpeed += ((target.fill - fill)*161 - levelSpeed*18) * step;
      fill += levelSpeed * step;
      tiltSpeed += ((target.tilt - tilt)*150 - tiltSpeed*17) * step;
      tilt += tiltSpeed * step;
      light += (target.light - light) * step * 9;
      pullSpeed += ((pullTarget - pull) * 940 - pullSpeed * 41) * step;
      pull += pullSpeed * step;
      const drive = clamp(tiltSpeed * 3.4 - target.force * 9.6, -19, 19);
      impact *= Math.exp(-step * 4.2);
      // Zero-gradient boundary conditions reflect each packet back into the tank.
      // The edge drive is confined to the meniscus so it launches from the wall.
      const stiffness = 82 * 82;
      for (let i = 0; i < count; i++) {
        const left = wave[i === 0 ? 1 : i - 1];
        const right = wave[i === count - 1 ? count - 2 : i + 1];
        const edgeDrive = drive * (Math.exp(-i / 3.2) - Math.exp(-(count - 1 - i) / 3.2));
        const damping = i === 0 || i === count - 1 ? 3.4 : 2.45;
        speed[i] += ((left + right - 2 * wave[i]) * stiffness - damping * speed[i] + edgeDrive) * step;
        next[i] = wave[i] + speed[i] * step;
      }
      const mean = next.reduce((sum, value) => sum + value, 0) / count;
      let activity = 0;
      for (let i = 0; i < count; i++) {
        wave[i] = clamp(next[i] - mean, -.093, .093);
        activity = Math.max(activity, Math.abs(wave[i]), Math.abs(speed[i]) * .018);
      }
      impact = Math.max(impact, Math.min(1, Math.abs(speed[0] - speed[count - 1]) * 1.7));
      return Math.max(activity, Math.abs(tiltSpeed)*.03, Math.abs(levelSpeed)*.03,
                      Math.abs(target.fill - fill), Math.abs(target.tilt - tilt)*.1,
                      Math.abs(target.light - light)*.05, impact*.01, Math.abs(pullTarget - pull)*.002, Math.abs(pullSpeed)*.0002);
    }

    function geometry() {
      const top = height * headspace;
      const bottom = Math.max(top, height - bottomInset);
      const capacity = bottom - top;
      const fraction = clamp(reduced ? target.fill : fill, 0, 1);
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < count; i++) {
        const x = i / (count - 1);
        const wall = Math.exp(-x * 43) + Math.exp(-(1 - x) * 43);
        const span = (x - pullEdge) / .088;
        const held = pull * Math.exp(-span * span);
        line[i] = reduced ? 0 : width * ((x - .5)*tilt + wave[i]) - (1.9 + impact*2.4)*wall + held;
        min = Math.min(min, line[i]);
        max = Math.max(max, line[i]);
      }
      // Keep a visible surface at full. The headspace is part of the tank.
      const volume = capacity * fraction * fillScale;
      let low = top - max, high = bottom - min;
      for (let iteration = 0; iteration < 16; iteration++) {
        const middle = (low + high) * .5;
        let area = 0;
        for (let i = 0; i < count; i++) {
          area += clamp(bottom - middle - line[i], 0, capacity) * (i === 0 || i === count - 1 ? .5 : 1);
        }
        if (area / (count - 1) > volume) low = middle;
        else high = middle;
      }
      for (let i = 0; i < count; i++) line[i] = ((low + high) * .5 + line[i]) / height;
      if (fraction <= .0001) line.fill(1.01);
    }

    function draw() {
      geometry();
      const label = `${Math.round(target.fill * 100)}%`;
      const top = Math.max(6, labelTop), bottom = Math.min(height - 6, labelBottom);
      const fontSize = Math.max(1, Math.min(76, width * .183, (bottom - top) * .75));
      // Use a fixed design fill for registration, independent of the live surface.
      const restLine = (height - bottomInset) * (1 - labelReferenceFill * fillScale)
        + height * headspace * labelReferenceFill * fillScale;
      const baseline = clamp(restLine + fontSize * .39, top + fontSize * .78, bottom - fontSize * .19);
      const inkChanged = label !== previousLabel || baseline !== previousLabelY;
      if (inkChanged) {
        text.setTransform(scale, 0, 0, scale, 0, 0);
        text.clearRect(0, 0, width, height);
        text.font = `400 ${fontSize}px system-ui`;
        text.letterSpacing = `${-fontSize * .06}px`;
        text.fillStyle = '#ffffff';
        text.fillText(label, width * .058, baseline);
        previousLabel = label;
        previousLabelY = baseline;
      }
      if (renderer) renderer.draw(width, height, line, clock, light, impact, reduced, inkChanged);
      else if (fallback) {
        fallback.setTransform(scale, 0, 0, scale, 0, 0);
        const air = fallback.createLinearGradient(0, 0, width, height);
        air.addColorStop(0, '#041f32');
        air.addColorStop(1, '#326879');
        fallback.fillStyle = air;
        fallback.fillRect(0, 0, width, height);
        fallback.beginPath();
        line.forEach((value, i) => fallback.lineTo(i * width / (count - 1), value * height));
        fallback.lineTo(width, height);
        fallback.lineTo(0, height);
        const water = fallback.createLinearGradient(0, Math.min(...line)*height, width*.25, height);
        water.addColorStop(0, '#0599bf');
        water.addColorStop(1, '#548795');
        fallback.fillStyle = water;
        fallback.fill();
        fallback.drawImage(ink, 0, 0, width, height);
      }
    }

    function contextLost(event) {
      event.preventDefault();
      renderer = null;
      canvas.dataset.renderer = 'canvas';
      canvas.after(backup);
      draw();
    }

    function contextRestored() {
      connectRenderer();
      fallback?.clearRect(0, 0, width, height);
      previousLabel = '';
      draw();
    }

    canvas.addEventListener('webglcontextlost', contextLost);
    canvas.addEventListener('webglcontextrestored', contextRestored);

    function request() {
      if (active && !frame && !reduced) frame = requestAnimationFrame(tick);
    }

    function tick(now) {
      frame = 0;
      if (!active || reduced) return;
      const dt = last ? Math.min(.045, (now - last) / 1000) : step;
      accumulator += dt;
      last = now;
      let activity = 1;
      while (accumulator >= step) {
        activity = advance();
        accumulator -= step;
        clock += step;
      }
      draw();
      if (activity > .00022) request();
      else last = accumulator = 0;
    }

    const resize = new ResizeObserver(() => {
      width = Math.max(1, canvas.clientWidth);
      height = Math.max(1, canvas.clientHeight);
      scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = ink.width = backup.width = Math.round(width * scale);
      canvas.height = ink.height = backup.height = Math.round(height * scale);
      previousLabel = '';
      draw();
    });
    resize.observe(canvas);

    function applyMotion(slope, force, incidence) {
      const nextTilt = clamp(slope, -1.65, 1.65);
      const delta = nextTilt - target.tilt;
      if (!reduced && Math.abs(delta) > .27) {
        impulse(delta > 0 ? .04 : .96, delta * .31, .044);
      }
      target.tilt = nextTilt;
      target.force = clamp(force, -1, 1);
      target.light = clamp(incidence, -1, 1);
      request();
    }

    let automaticMotion = [0, 0, 0];

    function moveGesture(event) {
      if (gesture?.id !== event.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      if (gesture.edge !== undefined) {
        const dy = event.clientY - gesture.y;
        const inward = (event.clientX - gesture.x) * (gesture.edge === 0 ? 1 : -1);
        pullTarget = clamp(-17 + dy * .94 - inward * .36, -58, 48);
        request();
      } else {
        const input = clamp((event.clientX - rect.left) / rect.width - .5, -.5, .5) * 2.6;
        applyMotion(input, 0, input * .55);
      }
    }

    function endGesture(event) {
      if (gesture?.id !== event.pointerId) return;
      if (gesture.edge !== undefined) {
        if (!reduced) {
          // A quick tap still lifts the edge even if it ended between frames.
          if (Math.abs(pull) < 6) pull = -12;
          const release = -clamp(pull / 53, -.9, .9);
          impulse(pullEdge, release, .062);
          impact = Math.max(impact, Math.min(.85, Math.abs(release) * 1.4));
        }
        pullTarget = 0;
        request();
      } else {
        applyMotion(...automaticMotion);
      }
      gesture = undefined;
    }

    const events = { signal: pointerEvents.signal };
    canvas.addEventListener('pointerdown', event => {
      if (gesture || reduced || !active || event.button !== 0 || !event.isPrimary) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const side = x < rect.width / 2 ? 0 : 1;
      const edgeHeight = line[side * (count - 1)] * rect.height;
      const nearWall = Math.min(x, rect.width - x) <= Math.min(54, rect.width * .18);
      const nearWater = Math.abs(event.clientY - rect.top - edgeHeight) <= 78;
      const edge = nearWall && nearWater && target.fill > 0 ? side : undefined;
      onInteract?.();
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, edge };
      if (edge !== undefined) {
        if (pullEdge !== edge) pull = pullSpeed = 0;
        pullEdge = edge;
        pullTarget = -17;
        impact = Math.max(impact, .22);
      }
      canvas.setPointerCapture(event.pointerId);
      moveGesture(event);
    }, events);
    canvas.addEventListener('pointermove', moveGesture, events);
    canvas.addEventListener('pointerup', endGesture, events);
    canvas.addEventListener('pointercancel', endGesture, events);
    canvas.addEventListener('lostpointercapture', endGesture, events);

    return {
      setLabelBounds(top, bottom) {
        labelTop = top;
        labelBottom = bottom;
        previousLabel = '';
        draw();
      },
      onInteract(handler) { onInteract = handler; },
      setFill(value) {
        const nextFill = clamp(value, 0, 1);
        if (nextFill === target.fill) return;
        const impulseStrength = (nextFill - target.fill) * 2.0;
        target.fill = nextFill;
        if (reduced) {
          fill = nextFill;
          draw();
        } else {
          impulse(.24,.95*impulseStrength,.062);
          impulse(.13,-.58*impulseStrength,.056);
          request();
        }
      },
      setMotion(slope, force = 0, incidence = 0) {
        automaticMotion = [slope, force, incidence];
        if (!gesture || gesture.edge !== undefined) applyMotion(slope, force, incidence);
      },
      setReduced(value) {
        reduced = !!value;
        fill = target.fill;
        tilt = tiltSpeed = levelSpeed = impact = last = accumulator = 0;
        gesture = undefined;
        pull = pullTarget = pullSpeed = 0;
        wave.fill(0);
        speed.fill(0);
        cancelAnimationFrame(frame);
        frame = 0;
        draw();
        request();
      },
      setActive(value) {
        active = value;
        if (!active) {
          cancelAnimationFrame(frame);
          frame = last = accumulator = 0;
        } else request();
      },
      destroy() {
        active = false;
        cancelAnimationFrame(frame);
        resize.disconnect();
        pointerEvents.abort();
        canvas.removeEventListener('webglcontextlost', contextLost);
        canvas.removeEventListener('webglcontextrestored', contextRestored);
        backup.remove();
        renderer?.destroy();
      }
    };
  };
})();
