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
  varying vec3 vWorldPos;
  void main() {
    float h = clamp(normalize(vWorldPos).y * 0.5 + 0.5, 0.0, 1.0);
    vec3 col = mix(uBottomColor, uTopColor, smoothstep(0.35, 0.92, h));
    gl_FragColor = vec4(col, 1.0);
  }
`;

export function createSkyMaterial(topHex: string, bottomHex: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(topHex) },
      uBottomColor: { value: new THREE.Color(bottomHex) }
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
