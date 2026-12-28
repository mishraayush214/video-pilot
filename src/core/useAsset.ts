import {useEffect, useState} from 'react';
import {staticFile, useDelayRender} from 'remotion';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/examples/jsm/loaders/RGBELoader.js';

// Manual loaders + delayRender gates.
// Why not drei useGLTF/useTexture + delayRender in the same component?
// Those hooks suspend; React discards and remounts the component, creating
// a NEW delayRender handle on every attempt while the old handles leak and
// are never released -> render timeout with many open handles (reproduced
// locally). Manual loaders never suspend: one handle, released in an
// effect AFTER the loaded asset has committed to the scene.

export const useGlb = (file: string | null): THREE.Group | null => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [handle] = useState(() => delayRender(`load ${file}`, {timeoutInMilliseconds: 90000}));
  const [scene, setScene] = useState<THREE.Group | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!file) { continueRender(handle); return; }
    let alive = true;
    new GLTFLoader().load(
      staticFile(file),
      (gltf) => {
        if (!alive) return;
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        setScene(gltf.scene);
        invalidate();
      },
      undefined,
      (err) => cancelRender(err instanceof Error ? err : new Error(`GLB load failed: ${file}`)),
    );
    return () => { alive = false; };
  }, [file, invalidate, cancelRender, continueRender, handle]);
  useEffect(() => {
    if (scene) continueRender(handle);
  }, [scene, handle, continueRender]);
  return scene;
};

export const useTextures = (files: string[]): THREE.Texture[] | null => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [handle] = useState(() => delayRender(`load textures ${files.join(',')}`, {timeoutInMilliseconds: 90000}));
  const [textures, setTextures] = useState<THREE.Texture[] | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const key = files.join('|');
  useEffect(() => {
    let alive = true;
    const loader = new THREE.TextureLoader();
    Promise.all(key.split('|').map((f) => loader.loadAsync(staticFile(f))))
      .then((loaded) => {
        if (!alive) return;
        setTextures(loaded);
        invalidate();
      })
      .catch((err) => cancelRender(err instanceof Error ? err : new Error('texture load failed')));
    return () => { alive = false; };
  }, [key, invalidate, cancelRender]);
  useEffect(() => {
    if (textures) continueRender(handle);
  }, [textures, handle, continueRender]);
  return textures;
};

export const useHdriEnvironment = (file: string, intensity = 0.35): void => {
  const {delayRender, continueRender, cancelRender} = useDelayRender();
  const [handle] = useState(() => delayRender(`load ${file}`, {timeoutInMilliseconds: 90000}));
  const [ready, setReady] = useState(false);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let alive = true;
    new RGBELoader().load(
      staticFile(file),
      (texture) => {
        if (!alive) return;
        const pmrem = new THREE.PMREMGenerator(gl);
        const env = pmrem.fromEquirectangular(texture).texture;
        scene.environment = env;
        scene.environmentIntensity = intensity;
        // Rotate the HDRI bright area toward the sun azimuth so clearcoat
        // highlights agree with the visible sky.
        scene.environmentRotation = new THREE.Euler(0, Math.PI * 0.75, 0);
        texture.dispose();
        pmrem.dispose();
        setReady(true);
        invalidate();
      },
      undefined,
      (err) => cancelRender(err instanceof Error ? err : new Error(`HDRI load failed: ${file}`)),
    );
    return () => { alive = false; };
  }, [file, gl, scene, invalidate, cancelRender, intensity]);
  useEffect(() => {
    if (ready) continueRender(handle);
  }, [ready, handle, continueRender]);
};
