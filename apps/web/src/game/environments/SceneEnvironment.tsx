import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function SceneEnvironment({ intensity = 0.85 }: { intensity?: number }) {
  const { gl, scene } = useThree();

  useEffect(() => {
    if (!gl || !scene || typeof (gl as THREE.WebGLRenderer).compile !== 'function') return;
    const renderer = gl as THREE.WebGLRenderer;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = intensity;

    return () => {
      scene.environment = null;
      envRT.dispose();
      roomEnv.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, intensity]);

  return null;
}
