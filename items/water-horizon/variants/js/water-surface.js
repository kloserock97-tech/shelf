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
  float beam(float x, float y, float axis, float spread) {
    float width = spread + .044 * smoothstep(0.,1.,y);
    float feather = bump(x-axis,width);
    return feather * (.63 + .37 * bump(x-axis,width*.42));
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
    air += vec3(.045,.116,.138) * smoothstep(.58,1.13,y);
    float distanceFromCenter = length((p - vec2(.53,.43)) * vec2(1.1,.66));
    air *= 1. - .27 * smoothstep(.28,.76,distanceFromCenter);
    float angle = .39 + light * .17;
    float beamAxis = .89 - y * angle;
    float airyBeam = beam(x,y,beamAxis,.079) + .46*beam(x,y,beamAxis - .20,.041);
    float distantHaze = bump(x - .84 + .63 * y + .06 * sin(y * 6.),.36)
                      * smoothstep(.04,.80,y);
    air += vec3(.043,.095,.131) * distantHaze + vec3(.040,.114,.145) * airyBeam;

    float travel = max(depth, 0.);
    float slow = exp(-travel / 98.);
    float lens = exp(-travel / 30.);
    vec3 cyan = vec3(.005,.484,.644);
    vec3 bulk = mix(air * vec3(.90,1.09,1.14) + vec3(.012,.044,.061), cyan, .73 * slow);
    bulk = mix(bulk, vec3(.38,.60,.65), .48 * smoothstep(.63,1.22,ray));
    float shaft = bump(ray + .043 * sin(7. * x + t*.42) - 1.06 - light * .12,.11);
    float shaft2 = bump(ray - .70 + light * .07,.074);
    // Continue the same incident rays below the waterline with a new direction.
    // Snell's law for the air-to-water interface (n ≈ 1.333).
    float normalAngle = atan(clamp(normal, -1.8, 1.8));
    float refractedAngle = asin(sin(atan(-angle) - normalAngle) / 1.333) + normalAngle;
    float underwaterAxis = beamAxis + (travel / size.y) * (tan(refractedAngle) + angle);
    float opticalPath = travel / max(.43, cos(refractedAngle));
    float transmitted = beam(x,y,underwaterAxis,.064) + .39*beam(x,y,underwaterAxis - .20,.033);
    float waterLight = transmitted * exp(-opticalPath / 280.);
    float shade = bump(ray + .025 * cos(11. * x) - .91,.064);
    bulk += (shaft*.22 + shaft2*.071) * vec3(.65,.86,1.);
    bulk += vec3(.078,.180,.211) * waterLight;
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
    float fresnel = .0204 + .9796 * pow(1. - max(0.,cos(atan(-angle) - normalAngle)),5.);
    float specular = bump(normalAngle - light*.27 + .17,.24)
                   * pow(.5 + .5*sin(x*32. + rim*14. - t*.7),9.);
    float rimLight = bump(depth, 1.15) * (.093 + .16 * reflection + .38 * glint
                     + .24*specular + 1.2*fresnel);
    float softLight = exp(-travel / 10.) * (.065 + .18*glint) * smoothstep(0.,2.,depth);
    bulk += vec3(.34,.89,1.) * (rimLight + softLight);
    bulk += vec3(.19,.76,1.) * wall * lens * (.14 + .32*impact);
    bulk -= vec3(.01,.061,.078) * bump(depth-13.,8.) * (.45 + .55*(1.-reflection));

    float wet = smoothstep(-.6,.6,depth);
    vec3 color = mix(air,bulk,wet);
    color += vec3(.18,.49,.57) * rimLight * (1. - wet) * .27;
    // Sample the actual glyph mask through a curved air–water interface.
    // Near the lip successive pixels sample almost the same row of the glyph,
    // stretching its submerged strokes while the dry part remains registered.
    float slope = clamp(normal, -2., 2.);
    vec2 rayInWater = refract(vec2(0., 1.), normalize(vec2(slope, -1.)), 1./1.333);
    float roll = sin(27.*x - 1.3*t + 2.2*slope) + .36*sin(52.*x + .8*t);
    float footprint = 1. - exp(-travel / 9.);
    float nearRim = exp(-travel / 49.);
    float thickness = 26. + 14.*impact;
    vec2 bend = rayInWater * thickness / max(rayInWater.y,.4);
    float stretch = (1.-exp(-travel/32.)) * (24. + 6.*roll + 5.*impact);
    vec2 shift = vec2((bend.x + 5.*roll + 4.*clamp(curve,-1.,1.))*footprint,
                      -stretch + 3.*slope*roll*footprint) * nearRim;
    vec2 sampleAt = p + shift / size * wet * (1. - reduced);
    float label = texture(ink,sampleAt).a;
    vec3 lettering = mix(vec3(.96,.985,1.),vec3(.80,.924,.97),wet*(.53+.35*nearRim));
    color = mix(color,lettering,label);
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
      canvas.after(backup);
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
    const edges = [0, 1].map(side => ({ side, age: 2, energy: 0, previousY: NaN, lift: 0 }));
    const drops = [];
    let sprayWasVisible = false;
    function waterY(x) {
      const index = clamp(x / width, 0, 1) * (count - 1);
      const i = Math.min(count - 2, Math.floor(index));
      return height * (line[i] + (line[i + 1] - line[i]) * (index - i));
    }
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
                      Math.abs(target.light - light)*.05, impact*.01, Math.abs(pullTarget - pull)*.002, Math.abs(pullSpeed)*.0002);
    }

    function advanceSpray(dt) {
      for (const edge of edges) {
        const y = waterY(edge.side * width);
        const rise = Number.isFinite(edge.previousY) ? (edge.previousY - y) / dt : 0;
        edge.previousY = y;
        edge.age += dt;
        if (y < 8 || y > height - 4 || reduced || edge.age < .52 || rise < width * .24) continue;
        edge.age = 0;
        edge.energy = clamp(rise / (width * 1.4), .22, 1);
        edge.lift = Math.min(width * (.065 + .105 * edge.energy), y - 3);
        // The wall redirects the rising sheet inward. Spray tears off its tip.
        edge.emitted = false;
      }
      for (const edge of edges) {
        if (edge.age < .14 || edge.age > .45 || edge.emitted || !edge.energy) continue;
        edge.emitted = true;
        const tip = sheetTip(edge);
        for (let i = 0; i < 2 + Math.round(edge.energy * 6) && drops.length < 32; i++) {
          const direction = edge.side ? -1 : 1;
          drops.push({ x: tip.x, y: tip.y,
            vx: direction * width * (.04 + Math.random() * .24) * (.65 + edge.energy),
            vy: -width * (.08 + Math.random() * .29) * (.65 + edge.energy),
            r: width * (.0026 + Math.random() * .0045), age: 0 });
        }
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.age += dt;
        d.vy += width * 1.9 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.y + d.r >= waterY(d.x) && d.vy > 0) {
          impulse(clamp(d.x / width, 0, 1), .025 * d.r, .023);
          drops.splice(i, 1);
        } else if (d.age > 1.3 || d.x < 0 || d.x > width) drops.splice(i, 1);
      }
    }

    function sheetTip(edge) {
      const u = Math.min(1, edge.age / .55);
      const direction = edge.side ? -1 : 1;
      const x = edge.side * width + direction * edge.lift * (.13 + u * .98);
      const lift = edge.lift * Math.sin(Math.PI * u) * (1 - .30 * u);
      return { x, y: waterY(x) - lift, lift, direction };
    }

    function drawSpray(ctx) {
      for (const edge of edges) {
        if (edge.age >= .55 || !edge.energy) continue;
        const wallX = edge.side * width;
        const { x, y, lift, direction } = sheetTip(edge);
        const footX = x + direction * lift * .12;
        const baseY = waterY(wallX);
        // A thin, tapering sheet: the leading lip curls over the returning water.
        ctx.beginPath();
        ctx.moveTo(wallX, baseY - lift * .60);
        ctx.bezierCurveTo(wallX + direction * lift * .17, baseY - lift * 1.15,
                          x - direction * lift * .14, y - lift * .22, x, y);
        ctx.bezierCurveTo(x - direction * lift * .42, y - lift * .12,
                          x - direction * lift * .5, waterY(footX), footX, waterY(footX) + 2);
        ctx.lineTo(wallX, baseY + 2);
        ctx.closePath();
        const tint = ctx.createLinearGradient(0, y - 2, 0, Math.max(y + 1, baseY + 3));
        tint.addColorStop(0, 'rgba(159,225,237,.80)');
        tint.addColorStop(.22, 'rgba(51,161,190,.83)');
        tint.addColorStop(1, 'rgba(10,128,163,.18)');
        ctx.fillStyle = tint;
        ctx.fill();
      }
      for (const d of drops) {
        ctx.save();
        ctx.translate(d.x,d.y);
        ctx.rotate(Math.atan2(d.vy,d.vx));
        const elongation = 1 + Math.min(.6, Math.hypot(d.vx,d.vy)/width);
        ctx.scale(elongation, 1/Math.sqrt(elongation));
        ctx.beginPath();
        ctx.arc(0, 0, d.r, 0, Math.PI*2);
        ctx.fillStyle = 'rgba(94,183,206,.84)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(-d.r*.25, -d.r*.30, d.r*.33, 0, Math.PI*2);
        ctx.fillStyle = 'rgba(226,250,255,.9)';
        ctx.fill();
        ctx.restore();
      }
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
        const span = (x - pullEdge) / .088;
        const held = pull * Math.exp(-span * span);
        line[i] = reduced ? 0 : width * ((x - .5)*tilt + wave[i]) - (1.9 + impact*2.4)*wall + held;
        for (const edge of edges) {
          if (reduced || edge.age >= 1.2 || !edge.energy) continue;
          const distance = Math.abs(x-edge.side);
          const progress = (distance - .51*edge.age) / (.046 + .035*edge.age);
          const decay = Math.exp(-3.2*edge.age) * Math.min(1,edge.age*13);
          line[i] -= width*.10 * edge.energy * decay * (1-2*progress*progress)*Math.exp(-progress*progress);
        }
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
      if (fraction <= .0001) line.fill(1.01);
      return fraction;
    }

    function draw(dt = 0) {
      const fraction = geometry();
      const label = `${Math.round(fraction * 100)}%`;
      const top = Math.max(6, labelTop), bottom = Math.min(height - 6, labelBottom);
      const fontSize = Math.max(1, Math.min(76, width * .183, (bottom - top) * .75));
      // Reserve room for the descent and its refracted image at both extremes.
      const baseline = clamp(Math.round(waterY(width * .18) + fontSize * .58),
                             top + fontSize * .80, bottom - fontSize * .28);
      if (dt > 0) advanceSpray(dt);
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
      if (renderer) renderer.draw(width, height, line, clock, tilt, light, impact, reduced, inkChanged);
      else if (fallback) {
        fallback.setTransform(scale, 0, 0, scale, 0, 0);
        const air = fallback.createLinearGradient(0, 0, width, height);
        air.addColorStop(0, '#041f32');
        air.addColorStop(1, '#326879');
        fallback.fillStyle = air;
        fallback.fillRect(0, 0, width, height);
        fallback.drawImage(ink, 0, 0, width, height);
        fallback.beginPath();
        line.forEach((value, i) => fallback.lineTo(i * width / (count - 1), value * height));
        fallback.lineTo(width, height);
        fallback.lineTo(0, height);
        const water = fallback.createLinearGradient(0, Math.min(...line)*height, width*.25, height);
        water.addColorStop(0, '#0599bf');
        water.addColorStop(1, '#548795');
        fallback.fillStyle = water;
        fallback.fill();
        fallback.save();
        fallback.clip();
        if (reduced) fallback.drawImage(ink, 0, 0, width, height);
        else {
          // Project narrow strips of the same ink mask around the local waterline.
          const endX = Math.min(width, width*.058 + fontSize*3);
          for (let x = 0; x < endX; x += 3) {
            const rim = waterY(x + 1.5);
            const slope = (waterY(x + 3) - waterY(x)) / 3;
            const strength = Math.exp(-Math.abs(baseline - fontSize*.35 - rim) / 45);
            const stretch = 1 + .68 * strength;
            const sourceX = clamp(x + slope * 6 * strength, 0, width - 3);
            fallback.drawImage(ink, sourceX*scale, 0, 3*scale, ink.height,
                               x, rim*(1-stretch), 3, height*stretch);
          }
        }
        fallback.restore();
      }
      const hasSpray = drops.length > 0 || edges.some(edge => edge.age < .55 && edge.energy > 0);
      if (fallback && (hasSpray || sprayWasVisible)) {
        fallback.setTransform(scale, 0, 0, scale, 0, 0);
        if (renderer) fallback.clearRect(0, 0, width, height);
        if (hasSpray) drawSpray(fallback);
      }
      sprayWasVisible = hasSpray;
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
      draw(dt);
      if (activity > .00022 || sprayWasVisible) request();
      else last = accumulator = 0;
    }

    const resize = new ResizeObserver(() => {
      width = Math.max(1, canvas.clientWidth);
      height = Math.max(1, canvas.clientHeight);
      scale = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = ink.width = backup.width = Math.round(width * scale);
      canvas.height = ink.height = backup.height = Math.round(height * scale);
      previousLabel = '';
      for (const edge of edges) edge.previousY = NaN;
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
        drops.length = 0;
        edges.forEach(edge => { edge.age = 2; edge.energy = 0; edge.previousY = NaN; });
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
