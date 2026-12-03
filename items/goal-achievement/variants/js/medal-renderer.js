import { createMedalMesh } from './medal-mesh.js';

const vertexSource = `#version 300 es
layout(location=0) in vec3 aPosition;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aMaterial;
uniform mat3 uRotation;
uniform vec2 uProjection;
out vec3 vLocal;
out vec3 vWorld;
out vec3 vNormal;
out float vBevel;
flat out float vMaterial;

void main() {
  vec3 world = uRotation * aPosition;
  float depth = 6.0 - world.z;
  gl_Position = vec4(world.xy * uProjection, 1.04 * depth - 0.52, depth);
  vLocal = aPosition;
  vWorld = world;
  vNormal = uRotation * aNormal;
  vBevel = length(aNormal.xy);
  vMaterial = aMaterial;
}`;

const fragmentSource = `#version 300 es
precision highp float;
in vec3 vLocal;
in vec3 vWorld;
in vec3 vNormal;
in float vBevel;
flat in float vMaterial;
out vec4 outColor;

float lightBand(float value, float center, float width) {
  float offset = (value - center) / width;
  return exp(-offset * offset);
}

float softbox(vec3 reflection, vec3 direction, float focus) {
  return pow(max(0.0, dot(reflection, normalize(direction))), focus);
}

vec3 enamel(vec2 p, vec3 reflection) {
  float x = p.x;
  float y = p.y;
  vec3 green = mix(vec3(0.012, 0.135, 0.090), vec3(0.018, 0.31, 0.19), 1.0 - smoothstep(0.0, 1.24, abs(y + 0.09)));

  // The fan of dark emerald panels and the scalloped waves are in the metal's local space.
  float leftSeam = x + 0.40 + (y - 0.62) * 0.31;
  float rightSeam = x - 0.48 - (y - 0.62) * 0.30;
  float seamMask = smoothstep(-0.03, 0.42, y);
  green *= 1.0 - 0.24 * seamMask * (smoothstep(-0.02, 0.01, leftSeam) - smoothstep(-0.01, 0.02, rightSeam));
  green += vec3(0.13, 0.50, 0.32) * seamMask *
    (lightBand(leftSeam, 0.0, 0.010) + lightBand(rightSeam, 0.0, 0.009)) * 0.70;

  float leftFold = y - (0.44 - 1.38 * (x + 0.93) - 0.43 * pow(x + 0.89, 2.0));
  float rightFold = y - (0.34 - 1.48 * (0.93 - x));
  float fold = x < 0.0 ? leftFold : rightFold;
  vec3 glow = vec3(0.047, 0.88, 0.49);
  green += glow * (1.0 - smoothstep(-0.024, 0.004, fold)) *
    (0.24 + lightBand(x, x < 0.0 ? -0.89 : 0.87, 0.27) * lightBand(fold, -0.13, 0.26) * 0.59);
  green += vec3(0.15, 0.61, 0.39) * lightBand(fold, 0.0, 0.014) * (0.20 + abs(x) * 0.45);

  float leftWave = y - (-0.56 - 0.78 * pow(x + 0.87, 2.0));
  float rightWave = y - (-0.31 - 0.92 * pow(x - 0.95, 2.0));
  float wave = min(leftWave, rightWave);
  float centerWave = y - (-0.73 - 0.91 * pow(x + 0.06, 2.0));
  float bottomWave = y - (-0.58 - 0.71 * pow(x - 0.89, 2.0));
  vec3 line = vec3(0.38, 0.91, 0.68);
  green = mix(green, vec3(0.019, 0.27, 0.16) + glow * lightBand(y + 0.12 * x, -1.04, 0.24) * 0.28,
    1.0 - smoothstep(-0.018, 0.012, wave));
  green += line * lightBand(wave, 0.0, 0.012) * 0.58;
  green = mix(green, vec3(0.018, 0.30, 0.19) + glow * lightBand(x + y, -1.1, 0.28) * 0.52,
    1.0 - smoothstep(-0.015, 0.02, centerWave));
  green += line * lightBand(centerWave, 0.0, 0.010) * 0.69;
  green = mix(green, vec3(0.025, 0.38, 0.235) + glow * lightBand(x - y, 1.26, 0.21) * 0.60,
    1.0 - smoothstep(-0.016, 0.018, bottomWave));
  green += line * lightBand(bottomWave, 0.0, 0.013) * 0.77;

  float bezel = smoothstep(0.005, 0.28, vBevel);
  green *= 1.0 - 0.46 * bezel;
  green += glow * bezel * (0.17 + 0.89 * softbox(reflection, vec3(-0.23, 0.82, 1.0), 5.0));
  float sweep = lightBand(reflection.x - 0.42 * reflection.y, -0.42, 0.18);
  return green + vec3(0.046, 0.21, 0.13) * sweep * 0.74;
}

void main() {
  vec3 normal = normalize(vNormal);
  vec3 view = normalize(vec3(0.0, 0.0, 6.0) - vWorld);
  vec3 reflection = reflect(-view, normal);
  vec2 p = vLocal.xy;
  float key = softbox(reflection, vec3(-0.72, 0.97, 0.84), 5.0);
  float fill = softbox(reflection, vec3(0.9, -0.13, 0.52), 7.0);
  float rim = lightBand(reflection.y + 0.38 * reflection.x, 0.72, 0.19);
  float stripe = lightBand(reflection.x - 0.24 * reflection.y, -0.57, 0.21);
  vec3 color;

  if (vMaterial == 0.0) {
    float ground = 0.19 + 0.19 * (normal.y * 0.5 + 0.5);
    float edgeGrain = sin(1350.0 * vLocal.z + 0.9 * p.y) * 0.016;
    color = vec3(0.91, 0.95, 0.94) * (ground + edgeGrain + 0.80 * key + 0.64 * fill + 0.58 * rim + 0.41 * stripe);
  } else if (vMaterial == 1.0) {
    color = enamel(p, reflection);
  } else if (vMaterial == 2.0) {
    float spin = atan(p.y, p.x + 0.0001);
    float brushed = sin(865.0 * length(p) + sin(spin * 19.0) * 0.8) * 0.025;
    float angle = spin + 0.35 * reflection.x;
    float grain = pow(0.5 + 0.5 * cos(6.0 * angle - 0.31), 4.0) * 0.40
      + pow(0.5 + 0.5 * cos(2.0 * angle - 0.06), 5.0) * 0.21;
    color = vec3(0.93, 0.95, 0.94) * (0.43 + grain + brushed + rim * 0.13);
  } else if (vMaterial == 5.0) {
    float diffuse = max(0.0, dot(normal, normalize(vec3(-0.58, 0.70, 1.0))));
    color = vec3(0.97, 0.98, 0.92) * (0.44 + 0.39 * diffuse + 0.20 * key + 0.12 * rim + 0.10 * fill);
  } else {
    float ribbon = lightBand(p.x + 0.66 * p.y, 0.03 + 0.39 * reflection.x, 0.16);
    float satin = lightBand(p.y - 0.30 * p.x, -0.56 + 0.27 * reflection.y, 0.11);
    float face = max(0.0, dot(normal, normalize(vec3(-0.42, 0.56, 1.0))));
    float relief = vMaterial == 3.0 ? 0.36 * ribbon + 0.37 * satin : 0.23 * ribbon;
    float silver = 0.20 + 0.41 * face + relief + 0.47 * key + 0.27 * fill + 0.25 * rim + 0.29 * stripe;
    color = vec3(0.97, 0.985, 0.95) * silver;
  }
  outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

export function createMedalRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) return null;

  const mesh = createMedalMesh();
  const program = gl.createProgram();
  const shaders = [];
  try {
    shaders.push(compile(gl, gl.VERTEX_SHADER, vertexSource));
    shaders.push(compile(gl, gl.FRAGMENT_SHADER, fragmentSource));
    shaders.forEach((shader) => gl.attachShader(program, shader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (error) {
    gl.deleteProgram(program);
    throw error;
  } finally {
    shaders.forEach((shader) => gl.deleteShader(shader));
  }

  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  const stride = 7 * Float32Array.BYTES_PER_ELEMENT;
  for (const [index, length, offset] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, length, gl.FLOAT, false, stride, offset);
  }
  gl.useProgram(program);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const rotation = gl.getUniformLocation(program, 'uRotation');
  const projection = gl.getUniformLocation(program, 'uProjection');
  const matrix = new Float32Array(9);

  return {
    resize(width, height) {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const scale = Math.min(canvas.height / 2.85, canvas.width / 2.36);
      gl.uniform2f(projection, 12 * scale / canvas.width, 12 * scale / canvas.height);
    },
    draw(yaw, pitch) {
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cx = Math.cos(pitch);
      const sx = Math.sin(pitch);
      matrix[0] = cy; matrix[1] = sx * sy; matrix[2] = -cx * sy;
      matrix[3] = 0; matrix[4] = cx; matrix[5] = sx;
      matrix[6] = sy; matrix[7] = -sx * cy; matrix[8] = cx * cy;
      gl.uniformMatrix3fv(rotation, false, matrix);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(indices);
      gl.deleteProgram(program);
    },
  };
}
