import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { MOON_TEXTURE } from '../utils/moonUtils';

export default function MiniMoon({ phaseAngle, hemisphereFactor, spinOffset }) {
  const mountRef = useRef(null);
  const frameRef = useRef(0);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const resizeRenderer = () => {
      const size = Math.max(34, Math.min(mount.clientWidth || 56, mount.clientHeight || 56));
      renderer.setSize(size, size);
    };

    resizeRenderer();
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.set(0, 0, 2.1);
    scene.add(new THREE.AmbientLight(0x18203c, 0.28));

    const sunLight = new THREE.DirectionalLight(0xf9f4e8, 1.55);
    const x = Math.sin(phaseAngle) * hemisphereFactor * 2.6;
    const z = -Math.cos(phaseAngle) * 2.6;
    sunLight.position.set(x, 0.36, z);
    scene.add(sunLight);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.62, 64, 64),
      new THREE.MeshStandardMaterial({ map: MOON_TEXTURE, roughness: 0.97, metalness: 0 })
    );
    scene.add(mesh);

    gsap.to(mesh.rotation, {
      y: mesh.rotation.y + Math.PI * 2,
      duration: 32 + spinOffset,
      repeat: -1,
      ease: 'none',
    });

    const render = () => {
      renderer.render(scene, camera);
      frameRef.current = requestAnimationFrame(render);
    };
    render();

    const ro = new ResizeObserver(() => resizeRenderer());
    ro.observe(mount);

    return () => {
      ro.disconnect();
      cancelAnimationFrame(frameRef.current);
      gsap.killTweensOf(mesh.rotation);
      mesh.geometry.dispose();
      mesh.material.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [phaseAngle, hemisphereFactor, spinOffset]);

  return <div className="mini-wrap" ref={mountRef} />;
}
