import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { gsap } from 'gsap';
import MiniMoon from './components/MiniMoon';
import MoonDetailModal from './components/MoonDetailModal';
import {
  MS_PER_DAY,
  SPARKLE_DOTS,
  getMoonData,
  phaseNameFromAge,
  formatDay,
} from './utils/moonUtils';
import './App.css';

export default function App() {
  const mountRef = useRef(null);
  const infoRef = useRef(null);
  const titleRef = useRef(null);
  const futureRef = useRef(null);
  const sunLightRef = useRef(null);
  const starFieldRef = useRef(null);
  const hemiFactorRef = useRef(1);
  const frameRef = useRef(0);

  const sparkleDots = useMemo(() => SPARKLE_DOTS, []);
  const [hemisphereFactor, setHemisphereFactor] = useState(1);
  const [nowTs, setNowTs] = useState(Date.now());
  const [moonState, setMoonState] = useState({
    phaseName: '-',
    illumination: '-',
    moonAge: '-',
    daysToFull: '-',
  });
  const [region, setRegion] = useState('detecting...');
  const [selectedMoon, setSelectedMoon] = useState(null);
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef(null);

  const futurePhases = useMemo(() => {
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(nowTs + i * MS_PER_DAY);
      const m = getMoonData(d);
      return {
        dateLabel: formatDay(d),
        phaseName: phaseNameFromAge(m.age),
        illumination: `${(m.illumination * 100).toFixed(0)}%`,
        phaseAngle: m.phaseAngle,
        floatDelay: `${(i * 0.18).toFixed(2)}s`,
      };
    });
  }, [nowTs]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, 3.2);

    scene.add(new THREE.AmbientLight(0x101826, 0.26));

    const sunLight = new THREE.DirectionalLight(0xf9f4e8, 1.65);
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    const rimLight = new THREE.DirectionalLight(0x324568, 0.42);
    rimLight.position.set(-2.2, 1.4, -2.5);
    scene.add(rimLight);

    const starGeometry = new THREE.BufferGeometry();
    const starCount = 2100;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 100;
      positions[i * 3 + 2] = -20 - Math.random() * 120;
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const starMaterial = new THREE.PointsMaterial({
      color: 0xbfd8ff,
      size: 0.16,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const starField = new THREE.Points(starGeometry, starMaterial);
    scene.add(starField);
    starFieldRef.current = starField;

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1, 128, 128),
      new THREE.MeshStandardMaterial({
        map: new THREE.TextureLoader().load(
          'https://threejs.org/examples/textures/planets/moon_1024.jpg',
          (tex) => { tex.colorSpace = THREE.SRGBColorSpace; }
        ),
        roughness: 0.96,
        metalness: 0,
      })
    );
    scene.add(moon);

    gsap.to(moon.rotation, { y: moon.rotation.y + Math.PI * 2, duration: 120, repeat: -1, ease: 'none' });
    gsap.to(moon.position, { y: 0.09, duration: 3.8, repeat: -1, yoyo: true, ease: 'sine.inOut' });
    gsap.to(moon.rotation, { x: 0.07, duration: 9, repeat: -1, yoyo: true, ease: 'sine.inOut' });

    if (infoRef.current) {
      gsap.fromTo(infoRef.current, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 1.3, ease: 'power2.out' });
      gsap.to(infoRef.current, {
        boxShadow: '0 14px 54px rgba(0,0,0,0.48), inset 0 0 36px rgba(130,180,255,0.2)',
        duration: 2.9,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }
    if (titleRef.current) {
      gsap.to(titleRef.current, {
        textShadow: '0 0 16px rgba(195,225,255,0.9), 0 0 24px rgba(125,175,255,0.55)',
        duration: 2.2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };
    window.addEventListener('resize', onResize);

    const render = () => {
      if (starFieldRef.current) {
        starFieldRef.current.rotation.z += 0.00015;
        starFieldRef.current.rotation.y += 0.00008;
      }
      renderer.render(scene, camera);
      frameRef.current = requestAnimationFrame(render);
    };
    render();

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local time';
    setRegion(tz);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          const { latitude, longitude } = coords;
          const hemi = latitude < 0 ? -1 : 1;
          hemiFactorRef.current = hemi;
          setHemisphereFactor(hemi);
          setRegion(`${tz} (${latitude.toFixed(2)}, ${longitude.toFixed(2)})`);
        },
        () => setRegion(`${tz} (location denied)`),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 3600000 }
      );
    }

    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener('resize', onResize);
      gsap.killTweensOf([moon.rotation, moon.position, infoRef.current, titleRef.current]);
      moon.geometry.dispose();
      moon.material.dispose();
      starGeometry.dispose();
      starMaterial.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => {
    if (!futureRef.current) return undefined;
    const cards = futureRef.current.querySelectorAll('.future-card');
    gsap.fromTo(cards, { y: 22, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.9, ease: 'power3.out' });
    return () => gsap.killTweensOf(cards);
  }, [futurePhases]);

  useEffect(() => {
    const updateMoonState = () => {
      const now = new Date();
      const { age, phaseAngle, illumination, daysToFull } = getMoonData(now);
      const sunLight = sunLightRef.current;

      if (sunLight) {
        const targetX = Math.sin(phaseAngle) * hemiFactorRef.current * 4;
        const targetZ = -Math.cos(phaseAngle) * 4;
        gsap.to(sunLight.position, { x: targetX, z: targetZ, y: 0.45, duration: 1.2, ease: 'sine.out', overwrite: true });
      }

      setMoonState({
        phaseName: phaseNameFromAge(age),
        illumination: `${(illumination * 100).toFixed(1)}%`,
        moonAge: `${age.toFixed(2)} days`,
        daysToFull: `${daysToFull.toFixed(2)} days`,
      });
      setNowTs(now.getTime());
    };

    updateMoonState();
    const timer = setInterval(updateMoonState, 60000);
    return () => clearInterval(timer);
  }, []);

  // Ambient space sound (Web Audio API)
  useEffect(() => {
    if (soundOn) {
      if (!audioRef.current) {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const master = ctx.createGain();
        master.gain.setValueAtTime(0, ctx.currentTime);
        master.connect(ctx.destination);

        // Beating drone pair + harmonics
        [[40, 0.36], [40.7, 0.36], [80, 0.13], [160, 0.06]].forEach(([freq, vol]) => {
          const o = ctx.createOscillator();
          o.type = 'sine';
          o.frequency.value = freq;
          const g = ctx.createGain();
          g.gain.value = vol;
          o.connect(g);
          g.connect(master);
          o.start();
        });

        // Space noise layer
        const bufLen = ctx.sampleRate * 4;
        const nBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const nd = nBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) nd[i] = Math.random() * 2 - 1;
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = nBuf;
        nSrc.loop = true;
        const nFilt = ctx.createBiquadFilter();
        nFilt.type = 'bandpass';
        nFilt.frequency.value = 120;
        nFilt.Q.value = 0.35;
        const nGain = ctx.createGain();
        nGain.gain.value = 0.022;
        nSrc.connect(nFilt);
        nFilt.connect(nGain);
        nGain.connect(master);
        nSrc.start();

        audioRef.current = { ctx, master };
      }
      audioRef.current.ctx.resume();
      audioRef.current.master.gain.setTargetAtTime(0.55, audioRef.current.ctx.currentTime, 1.5);
    } else if (audioRef.current) {
      audioRef.current.master.gain.setTargetAtTime(0, audioRef.current.ctx.currentTime, 0.9);
    }
  }, [soundOn]);

  const prevSelectedRef = useRef(null);

  useEffect(() => {
    // Re-run entry animations when modal is dismissed
    if (prevSelectedRef.current !== null && selectedMoon === null) {
      if (infoRef.current) {
        gsap.fromTo(infoRef.current,
          { y: 28, opacity: 0 },
          { y: 0, opacity: 1, duration: 1.1, ease: 'power2.out' }
        );
      }
      if (titleRef.current) {
        gsap.fromTo(titleRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.9, ease: 'power2.out' }
        );
      }
      if (futureRef.current) {
        const cards = futureRef.current.querySelectorAll('.future-card');
        gsap.fromTo(cards,
          { y: 18, opacity: 0 },
          { y: 0, opacity: 1, stagger: 0.05, duration: 0.75, ease: 'power3.out' }
        );
      }
    }
    prevSelectedRef.current = selectedMoon;
  }, [selectedMoon]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try { audioRef.current.ctx.close(); } catch (_) {}
        audioRef.current = null;
      }
    };
  }, []);

  return (
    <>
    <div className="app">
      <div className="nebula nebula-a" />
      <div className="nebula nebula-b" />
      <div className="sparkles">
        {sparkleDots.map((sparkle, i) => (
          <span
            key={i}
            className="sparkle"
            style={{
              left: sparkle.left,
              top: sparkle.top,
              width: sparkle.size,
              height: sparkle.size,
              '--dur': sparkle.dur,
              '--delay': sparkle.delay,
            }}
          />
        ))}
        <span className="shooting-star s1" />
        <span className="shooting-star s2" />
        <span className="shooting-star s3" />
        <span className="shooting-star s4" />
        <span className="shooting-star s5" />
      </div>
      <div className="scene" ref={mountRef} />
      <section className="info" ref={infoRef} aria-live="polite">
        <div className="topline">
          <div className="title" ref={titleRef}>Live 3D Moon Calendar</div>
          <div className="subtle">Region: {region}</div>
          <button
            className={`sound-btn${soundOn ? ' active' : ''}`}
            onClick={() => setSoundOn((s) => !s)}
            aria-label={soundOn ? 'Mute ambient sound' : 'Play ambient sound'}
          >
            {soundOn ? '🔊 Sound On' : '🔇 Sound Off'}
          </button>
        </div>
        <div className="stats">
          <div><span className="label">Phase:</span><span className="value">{moonState.phaseName}</span></div>
          <div><span className="label">Illumination:</span><span className="value">{moonState.illumination}</span></div>
          <div><span className="label">Moon age:</span><span className="value">{moonState.moonAge}</span></div>
          <div><span className="label">Days to full moon:</span><span className="value">{moonState.daysToFull}</span></div>
        </div>
        <h3 className="future-title">Next 30 days 3D moon phases</h3>
        <div className="future-strip" ref={futureRef}>
          {futurePhases.map((item, i) => (
            <article
              key={`${item.dateLabel}-${i}`}
              className="future-card"
              style={{ '--float-delay': item.floatDelay }}
              onClick={() => setSelectedMoon(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && setSelectedMoon(item)}
            >
              <div className="future-date">{item.dateLabel}</div>
              <MiniMoon phaseAngle={item.phaseAngle} hemisphereFactor={hemisphereFactor} spinOffset={i * 1.8} />
              <div className="future-phase">{item.phaseName}</div>
              <div className="future-illum">Illumination: {item.illumination}</div>
            </article>
          ))}
        </div>
      </section>
    </div>
    {selectedMoon && (
      <MoonDetailModal moon={selectedMoon} onClose={() => setSelectedMoon(null)} />
    )}
    </>
  );
}
