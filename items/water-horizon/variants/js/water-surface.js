(() => {
  'use strict';

  const count = 96;
  const step = 1 / 240;
  const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
  const fragment = `#version 300 es
  precision highp float;
  in vec2 uv;
  out vec4 pixel;
  uniform vec2 size;
  uniform float crest[96];
  uniform sampler2D ink;
  uniform float t, tilt, light, impact, reduced;

  float surface(float x) {
    float p = clamp(x, 0., 1.) * 95.;
    int i = min(int(p), 94);
    return mix(crest[i], crest[i + 1], p - float(i));
  }
  float bump(float x, float width) {
    return exp(-x*x/(width*width));
  }
  void main() {
    vec2 p = vec2(uv.x, 1. - uv.y);
    float x = p.x;
    float y = p.y;
    float rim = surface(x);
    float depth = (y - rim) * size.y;
    float dx = 1. / 95.;
    float left = surface(x - dx);
    float right = surface(x + dx);
    float normal = (right - left) * size.y / (2. * dx * size.x);
    float curve = (left + right - 2. * rim) * size.y;
    float wall = exp(-x * 70.) + exp(-(1. - x) * 70.);
    float ray = y + .38 * x + tilt * .04;
    vec3 air = mix(vec3(.016,.116,.184), vec3(.018,.302,.403), smoothstep(-.03,.86,ray));
    air += vec3(.036,.105,.124) * bump(ray - .78,.16);
    air += vec3(.064,.147,.162) * smoothstep(.58,1.13,y);

    float travel = max(depth, 0.);
    float slow = exp(-travel / 98.);
    float lens = exp(-travel / 30.);
    vec3 cyan = vec3(.005,.484,.644);
    vec3 bulk = mix(air * vec3(.90,1.09,1.14) + vec3(.012,.044,.061), cyan, .73 * slow);
    bulk = mix(bulk, vec3(.38,.60,.65), .48 * smoothstep(.63,1.22,ray));
    float shaft = bump(ray + .043 * sin(7. * x + t*.42) - 1.06 - light * .12,.11);
    float shaft2 = bump(ray - .70 + light * .07,.074);
    float shade = bump(ray + .025 * cos(11. * x) - .91,.064);
    bulk += (shaft*.22 + shaft2*.071) * vec3(.65,.86,1.);
    bulk *= 1. - shade*.16;

    // A second projected line forms the visible thickness of the rolled crest.
    float facet = sin(x*28. + normal*3. + t*.62) + .45*sin(x*61. - t*.8);
    float lip = (3.4 + 3.7 * abs(normal) + 8. * abs(curve)) * (1. + facet*.19);
    float rolled = bump(depth - lip, 1.8 + lip*.22);
    float focus = .46 + .54 * bump(facet - .24,.59);
    float lensBand = bump(depth - lip*.59, lip*.76);
    bulk += vec3(.11,.55,.78) * lensBand * (.20 + impact*.12) * focus;
    bulk += vec3(.40,.83,.98) * rolled * focus * (.09 + impact*.13);
    float refractedRay = 46.*x + 5.*sin(x*9. + normal*2.) + travel*.106 + 2.*t + curve*3.;
    float caustic = bump(sin(refractedRay) + .31*sin(refractedRay*.43 + 4.),.23);
    bulk += vec3(.23,.64,.81) * caustic * exp(-travel/18.) * smoothstep(lip*.5,lip+5.,depth)
        * focus * (.035 + impact*.095);

    float shimmer = .5 + .5 * sin(19. * x + t * 1.6 + 13. * rim + normal * 2.9);
    float glint = pow(shimmer, 6.) * (.28 + .72 * clamp(abs(curve)*3.5 + impact*.5 + abs(normal)*.24,0.,1.));
    float reflection = bump(normal - tilt * .58 - .08 - light * .34,.35);
    float rimLight = bump(depth, 1.2) * (.10 + .18 * reflection + .39 * glint);
    float softLight = exp(-travel / 10.) * (.065 + .18*glint) * smoothstep(0.,2.,depth);
    bulk += vec3(.34,.89,1.) * (rimLight + softLight);
    bulk += vec3(.19,.76,1.) * wall * lens * (.14 + .32*impact);
    bulk -= vec3(.01,.061,.078) * bump(depth-13.,8.) * (.45 + .55*(1.-reflection));

    float wet = smoothstep(-.6,.6,depth);
    vec3 color = mix(air,bulk,wet);
    color += vec3(.18,.49,.57) * rimLight * (1. - wet) * .27;
    float ripple = sin(x * 32. + rim * 18. + t * .92);
    float gradient = (1. - exp(-travel / 25.)) * lens;
    vec2 displacement = vec2(
      (clamp(normal, -1.8, 1.8)*9. + ripple*4. + clamp(curve,-1.,1.)*6.) * gradient * 2.5,
      -(18. + ripple*4. + glint*4.) * gradient
    ) / size;
    vec2 sampleAt = p + displacement * wet * (1. - reduced);
    float label = texture(ink,sampleAt).a;
    color = mix(color, mix(vec3(.94,.98,1.), vec3(.78,.95,1.),wet*.77),label);
    pixel = vec4(clamp(color,0.,1.),1.);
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
    const uniforms = Object.fromEntries(['size','crest[0]','ink','t','tilt','light','impact','reduced']
      .map(name => [name, gl.getUniformLocation(program,name)]));
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(uniforms.ink, 0);

    return {
      draw(width, height, line, time, tilt, light, impact, reduced, inkChanged) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(uniforms.size, width, height);
        gl.uniform1fv(uniforms['crest[0]'], line);
        gl.uniform1f(uniforms.t, time);
        gl.uniform1f(uniforms.tilt, tilt);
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
      const drive = clamp(tiltSpeed * 2.45 - target.force * 7.8, -13, 13);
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
        wave[i] = clamp(next[i] - mean, -.056, .056);
        activity = Math.max(activity, Math.abs(wave[i]), Math.abs(speed[i]) * .018);
      }
      impact = Math.max(impact, Math.min(1, Math.abs(speed[0] - speed[count - 1]) * 1.7));
      return Math.max(activity, Math.abs(tiltSpeed)*.03, Math.abs(levelSpeed)*.03,
                      Math.abs(target.fill - fill), Math.abs(target.tilt - tilt)*.1,
                      Math.abs(target.light - light)*.05, impact*.01);
    }

    function geometry() {
      const top = height * .223;
      const bottom = height - 13;
      const capacity = bottom - top;
      const fraction = clamp(reduced ? target.fill : fill, 0, 1);
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < count; i++) {
        const x = i / (count - 1);
        const wall = Math.exp(-x * 43) + Math.exp(-(1 - x) * 43);
        line[i] = reduced ? 0 : width * ((x - .5)*tilt + wave[i]) - (1.9 + impact*2.4)*wall;
        min = Math.min(min, line[i]);
        max = Math.max(max, line[i]);
      }
      // Keep a visible surface at full. The headspace is part of the tank.
      const volume = capacity * fraction * .995;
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
      return fraction;
    }

    function draw() {
      const fraction = geometry();
      const label = `${Math.round(fraction * 100)}%`;
      const fontSize = Math.min(72, width * .174, height * .175);
      const baseline = clamp(Math.round(line[Math.round(count * .225)] * height + fontSize * .56), height * .30, height - 82);
      const inkChanged = label !== previousLabel || baseline !== previousLabelY;
      if (inkChanged) {
        text.setTransform(scale, 0, 0, scale, 0, 0);
        text.clearRect(0, 0, width, height);
        text.font = `400 ${fontSize}px system-ui`;
        text.letterSpacing = '-.06em';
        text.fillStyle = '#ffffff';
        text.fillText(label, width * .068, baseline);
        previousLabel = label;
        previousLabelY = baseline;
      }
      if (renderer) renderer.draw(width, height, line, clock, tilt, light, impact, reduced, inkChanged);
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
      accumulator += last ? Math.min(.045, (now - last) / 1000) : step;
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

    return {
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
        const nextTilt = clamp(slope, -1.65, 1.65);
        const delta = nextTilt - target.tilt;
        if (!reduced && Math.abs(delta) > .27) {
          impulse(delta > 0 ? .04 : .96, delta * .31, .044);
        }
        target.tilt = nextTilt;
        target.force = clamp(force, -1, 1);
        target.light = clamp(incidence, -1, 1);
        request();
      },
      setReduced(value) {
        reduced = !!value;
        fill = target.fill;
        tilt = tiltSpeed = levelSpeed = impact = last = accumulator = 0;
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
        canvas.removeEventListener('webglcontextlost', contextLost);
        canvas.removeEventListener('webglcontextrestored', contextRestored);
        backup.remove();
        renderer?.destroy();
      }
    };
  };
})();
