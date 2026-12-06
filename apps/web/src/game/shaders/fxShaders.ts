import * as THREE from 'three';

export const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform vec3 uSunDir;
  uniform float uTime;
  varying vec3 vWorldPos;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p *= 2.04;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = clamp(dir.y, -0.2, 1.0);
    float skyBlend = smoothstep(-0.04, 0.65, h);
    vec3 col = mix(uBottomColor, uTopColor, skyBlend);

    // Horizon warm atmospheric scatter band
    float horizonGlow = exp(-abs(dir.y) * 9.5);
    col += mix(uBottomColor, vec3(1.0, 0.78, 0.55), 0.35) * horizonGlow * 0.42;

    // Soft drifting sky clouds
    if (dir.y > 0.02) {
      vec2 uv = dir.xz / (dir.y + 0.22) * 1.4 + vec2(uTime * 0.008, uTime * 0.004);
      float c = fbm(uv);
      float cloudMask = smoothstep(0.48, 0.82, c) * smoothstep(0.02, 0.22, dir.y);
      col = mix(col, mix(uBottomColor, vec3(0.96, 0.98, 1.0), 0.7), cloudMask * 0.48);
    }

    // Sun disc + Mie halo
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    col += vec3(1.0, 0.88, 0.68) * pow(sunDot, 22.0) * 0.45;
    col += vec3(1.0, 0.96, 0.88) * smoothstep(0.9985, 0.9996, sunDot) * 1.6;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyMaterial(topHex: string, bottomHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(topHex) },
      uBottomColor: { value: new THREE.Color(bottomHex) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.48, 0.42).normalize() },
      uTime: { value: 0 }
    },
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER
  });
}

export const OUTLINE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

export const OUTLINE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uOutlineColor;
  uniform float uIntensity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float fresnel = pow(1.0 - clamp(abs(dot(vNormal, vViewDir)), 0.0, 1.0), 2.2);
    gl_FragColor = vec4(uOutlineColor * (0.4 + fresnel * uIntensity), fresnel * 0.85);
  }
`;

export function createRimOutlineMaterial(hex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOutlineColor: { value: new THREE.Color(hex) },
      uIntensity: { value: 2.2 }
    },
    vertexShader: OUTLINE_VERTEX_SHADER,
    fragmentShader: OUTLINE_FRAGMENT_SHADER
  });
}
