import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { MOON_TEXTURE } from '../utils/moonUtils';

export default function MoonDetailModal({ moon, onClose }) {
  const mountRef = useRef(null);
  const frameRef = useRef(0);

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const w = mount.clientWidth;
    const h = mount.clientHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    camera.position.set(0, 0, 3.2);

    scene.add(new THREE.AmbientLight(0x101826, 0.3));

    const sunLight = new THREE.DirectionalLight(0xf9f4e8, 1.65);
    sunLight.position.set(
      Math.sin(moon.phaseAngle) * 4,
      0.45,
      -Math.cos(moon.phaseAngle) * 4
    );
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x324568, 0.42);
    rimLight.position.set(-2.2, 1.4, -2.5);
    scene.add(rimLight);

    // Star field
    const starGeo = new THREE.BufferGeometry();
    const pos = new Float32Array(1600 * 3);
    for (let i = 0; i < 1600; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 140;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 100;
      pos[i * 3 + 2] = -20 - Math.random() * 120;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const starField = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xbfd8ff, size: 0.18, transparent: true, opacity: 0.85, depthWrite: false,
    }));
    scene.add(starField);

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 128, 128),
      new THREE.MeshStandardMaterial({ map: MOON_TEXTURE, roughness: 0.96, metalness: 0 })
    );
    scene.add(mesh);

    // Pop-in animation
    mesh.scale.setScalar(0.05);
    gsap.to(mesh.scale, { x: 1, y: 1, z: 1, duration: 0.75, ease: 'back.out(1.5)' });

    // Drag-to-rotate
    const drag = { active: false, prevX: 0, prevY: 0, velX: 0, velY: 0, autoRotate: true };
    let autoTimer = null;

    const getXY = (e) => ({
      x: e.clientX ?? e.touches?.[0]?.clientX ?? 0,
      y: e.clientY ?? e.touches?.[0]?.clientY ?? 0,
    });

    const onDown = (e) => {
      drag.active = true;
      drag.autoRotate = false;
      clearTimeout(autoTimer);
      const { x, y } = getXY(e);
      drag.prevX = x; drag.prevY = y;
      drag.velX = 0; drag.velY = 0;
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onMove = (e) => {
      if (!drag.active) return;
      const { x, y } = getXY(e);
      drag.velX = (x - drag.prevX) * 0.013;
      drag.velY = (y - drag.prevY) * 0.013;
      mesh.rotation.y += drag.velX;
      mesh.rotation.x += drag.velY;
      drag.prevX = x; drag.prevY = y;
    };

    const onUp = () => {
      drag.active = false;
      renderer.domElement.style.cursor = 'grab';
      autoTimer = setTimeout(() => { drag.autoRotate = true; }, 2500);
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('mousedown', onDown);
    renderer.domElement.addEventListener('touchstart', onDown, { passive: true });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('touchmove', onMove, { passive: true });
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchend', onUp);

    const onResize = () => {
      const nw = mount.clientWidth, nh = mount.clientHeight;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const render = () => {
      if (!drag.active) {
        if (drag.autoRotate) {
          mesh.rotation.y += 0.004;
        } else {
          drag.velX *= 0.93;
          drag.velY *= 0.93;
          mesh.rotation.y += drag.velX;
          mesh.rotation.x += drag.velY;
        }
      }
      starField.rotation.z += 0.00015;
      renderer.render(scene, camera);
      frameRef.current = requestAnimationFrame(render);
    };
    render();

    return () => {
      cancelAnimationFrame(frameRef.current);
      clearTimeout(autoTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchend', onUp);
      renderer.domElement.removeEventListener('mousedown', onDown);
      renderer.domElement.removeEventListener('touchstart', onDown);
      gsap.killTweensOf(mesh.scale);
      mesh.geometry.dispose();
      mesh.material.dispose();
      starGeo.dispose();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, [moon]);

  return (
    <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-info-top">
        <div className="modal-date">{moon.dateLabel}</div>
        <div className="modal-phase-name">{moon.phaseName}</div>
        <div className="modal-illum">Illumination: {moon.illumination}</div>
      </div>
      <div className="modal-scene" ref={mountRef} />
      <div className="modal-bottom">
        <div className="modal-hint">Drag to rotate · Auto-resumes after 2.5 s · Press Esc to close</div>
        <button className="back-btn" onClick={onClose}>← Back to Default Moon</button>
      </div>
    </div>
  );
}
