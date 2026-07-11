import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { gsap } from "gsap";
import MiniMoon from "./components/MiniMoon";
import MoonDetailModal from "./components/MoonDetailModal";
import {
  MS_PER_DAY,
  SPARKLE_DOTS,
  getMoonData,
  phaseNameFromAge,
  formatDay,
} from "./utils/moonUtils";
import "./App.css";

// Rim-glow atmosphere shader
const GLOW_VERT = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const GLOW_FRAG = `
  varying vec3 vNormal;
  void main() {
    float i = pow(0.72 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.4);
    gl_FragColor = vec4(0.50, 0.68, 1.0, 1.0) * i * 0.52;
  }
`;

export default function App() {
  const appRef        = useRef(null);
  const mountRef      = useRef(null);
  const infoRef       = useRef(null);
  const titleRef      = useRef(null);
  const futureRef     = useRef(null);
  const sunLightRef   = useRef(null);
  const starFieldRef  = useRef(null);
  const hemiFactorRef = useRef(1);
  const frameRef      = useRef(0);
  // Modal scene-control refs (no second renderer needed)
  const moonMeshRef      = useRef(null);
  const moonTweensRef    = useRef([]);
  const modalActiveRef   = useRef(false);
  const prevSelectedRef  = useRef(null);
  const dragRef          = useRef({ active: false, prevX: 0, prevY: 0, velX: 0, velY: 0 });
  const dragHandlersRef  = useRef(null);
  const timeoutsRef      = useRef([]);

  const sparkleDots = useMemo(() => SPARKLE_DOTS, []);
  const [hemisphereFactor, setHemisphereFactor] = useState(1);
  const [phaseIllumination, setPhaseIllumination] = useState(0.5);
  const [nowTs, setNowTs]     = useState(Date.now());
  const [moonState, setMoonState] = useState({
    phaseName: "-", illumination: "-", moonAge: "-", daysToFull: "-",
  });
  const [region, setRegion]         = useState("detecting...");
  const [selectedMoon, setSelectedMoon] = useState(null);
  const [soundOn, setSoundOn]           = useState(false);
  const [flareEvent, setFlareEvent]     = useState(null);
  const [cometEvent, setCometEvent]     = useState(null);
  const [nebulaPulse, setNebulaPulse]   = useState(false);
  const audioRef = useRef(null);

  const futurePhases = useMemo(() => {
    return Array.from({ length: 30 }, (_, i) => {
      const d = new Date(nowTs + i * MS_PER_DAY);
      const m = getMoonData(d);
      return {
        dateLabel:   formatDay(d),
        phaseName:   phaseNameFromAge(m.age),
        illumination:`${(m.illumination * 100).toFixed(0)}%`,
        phaseAngle:  m.phaseAngle,
        floatDelay: `${(i * 0.18).toFixed(2)}s`,
      };
    });
  }, [nowTs]);

  // -- Main Three.js scene ----------------------------------------------------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping         = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    mount.appendChild(renderer.domElement);

    const scene  = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.set(0, 0, 3.2);

    // Lighting
    scene.add(new THREE.AmbientLight(0x0c1420, 0.16));

    const sunLight = new THREE.DirectionalLight(0xfff0d8, 2.0);
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    // Earthshine: faint blue fill from viewer side
    const earthshine = new THREE.DirectionalLight(0x1a3d70, 0.20);
    earthshine.position.set(0.0, 0.2, 3.5);
    scene.add(earthshine);

    // Rim light
    const rimLight = new THREE.DirectionalLight(0x182840, 0.32);
    rimLight.position.set(-2.5, 1.6, -2.8);
    scene.add(rimLight);

    // ── Photo-realistic galaxy system ────────────────────────────────────────
    // Resources tracked for cleanup
    const disposeList = [];

    // Stellar colour by spectral class
    const spectralColor = (r) => {
      if (r < 0.04) return [0.42, 0.55, 1.00]; // O/B hot blue
      if (r < 0.18) return [0.72, 0.82, 1.00]; // A  blue-white
      if (r < 0.46) return [0.96, 0.97, 1.00]; // F  white
      if (r < 0.70) return [1.00, 0.95, 0.76]; // G  solar yellow
      if (r < 0.88) return [1.00, 0.76, 0.48]; // K  orange
      return               [1.00, 0.52, 0.32];  // M  red giant
    };

    // Layer 1 – random background stars on a large sphere
    {
      const n   = 12000;
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(n * 3);
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        const r  = 175 + Math.random() * 25;
        pos[i*3]   = r * Math.sin(ph) * Math.cos(th);
        pos[i*3+1] = r * Math.sin(ph) * Math.sin(th);
        pos[i*3+2] = r * Math.cos(ph);
        const c = spectralColor(Math.random());
        col[i*3]=c[0]; col[i*3+1]=c[1]; col[i*3+2]=c[2];
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
      disposeList.push(geo);
      const bgStars = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.11, transparent: true, opacity: 0.58, depthWrite: false,
        vertexColors: true, blending: THREE.AdditiveBlending,
      }));
      scene.add(bgStars);
      starFieldRef.current = bgStars;
    }

    // Layer 2 – Milky Way galaxy arms (spiral, tilted)
    let milkyWay;
    {
      const n      = 34000;
      const geo    = new THREE.BufferGeometry();
      const pos    = new Float32Array(n * 3);
      const col    = new Float32Array(n * 3);
      const tiltX  = Math.PI * 0.30;
      const tiltZ  = Math.PI * 0.12;
      for (let i = 0; i < n; i++) {
        const arm   = i % 2;
        const t     = Math.random();
        const r     = 10 + t * 135;
        const angle = arm * Math.PI + t * Math.PI * 2.9 + (Math.random() - 0.5) * 2.4;
        const h     = (Math.random() - 0.5) * (2.5 + t * 11);
        // Local galaxy coords
        let x = r * Math.cos(angle);
        let y = h;
        let z = r * Math.sin(angle);
        // Tilt around X
        const y1 = y * Math.cos(tiltX) - z * Math.sin(tiltX);
        const z1 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
        // Tilt around Z
        const x2 = x * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
        const y2 = x * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
        pos[i*3]   = x2;
        pos[i*3+1] = y2;
        pos[i*3+2] = z1 - 100 - t * 55;
        // Colour: warm core → blue-white arms
        const core = Math.max(0, 1 - r / 75);
        let cr, cg, cb;
        if (core > 0.65)      { cr=1.0; cg=0.91; cb=0.68; }
        else if (core > 0.32) { cr=1.0; cg=0.98; cb=0.88; }
        else if (Math.random() < 0.22) { cr=0.48; cg=0.64; cb=1.00; }
        else                  { cr=0.86; cg=0.91; cb=1.00; }
        col[i*3]=cr; col[i*3+1]=cg; col[i*3+2]=cb;
      }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color',    new THREE.BufferAttribute(col, 3));
      disposeList.push(geo);
      milkyWay = new THREE.Points(geo, new THREE.PointsMaterial({
        size: 0.09, transparent: true, opacity: 0.48, depthWrite: false,
        vertexColors: true, blending: THREE.AdditiveBlending,
      }));
      scene.add(milkyWay);
    }

    // Layer 3 – Nebula gas clouds (James-Webb palette)
    for (const [cp, cc, sp, n] of [
      [[-68,  34,-122], [0.88, 0.18, 0.38], [30, 14,  8], 950],  // crimson
      [[ 85, -24,-138], [0.16, 0.38, 0.96], [24, 13,  7], 750],  // cobalt blue
      [[-32, -58,-108], [0.20, 0.84, 0.58], [22, 11,  5], 650],  // teal
      [[ 48,  62,-148], [0.70, 0.22, 0.96], [34, 17, 10], 880],  // violet
      [[-94, -35,-128], [0.96, 0.50, 0.12], [20, 10,  4], 550],  // amber
      [[ 30, -70,-118], [0.20, 0.78, 0.90], [18,  9,  5], 480],  // cyan
    ]) {
      const geo = new THREE.BufferGeometry();
      const p   = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        p[i*3]   = cp[0] + (Math.random()-0.5)*sp[0];
        p[i*3+1] = cp[1] + (Math.random()-0.5)*sp[1];
        p[i*3+2] = cp[2] + (Math.random()-0.5)*sp[2];
      }
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      disposeList.push(geo);
      scene.add(new THREE.Points(geo, new THREE.PointsMaterial({
        color: new THREE.Color(...cc), size: 1.5,
        transparent: true, opacity: 0.065,
        depthWrite: false, blending: THREE.AdditiveBlending,
      })));
    }

    // Layer 4 – Bright star sprites with lens-glow halos
    {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const ctx2 = cv.getContext('2d');
      const grd  = ctx2.createRadialGradient(32,32,0, 32,32,32);
      grd.addColorStop(0,    'rgba(255,255,255,1.0)');
      grd.addColorStop(0.08, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.35, 'rgba(200,218,255,0.28)');
      grd.addColorStop(0.65, 'rgba(160,190,255,0.06)');
      grd.addColorStop(1,    'rgba(0,0,0,0)');
      ctx2.fillStyle = grd; ctx2.fillRect(0,0,64,64);
      const glowTex = new THREE.CanvasTexture(cv);
      disposeList.push(glowTex);
      const haloColors = [0xffffff, 0xbbd8ff, 0xfff0dd, 0xffcc88, 0x99ccff, 0xffaaaa];
      for (let i = 0; i < 320; i++) {
        const th = Math.random() * Math.PI * 2;
        const ph = Math.acos(2 * Math.random() - 1);
        const r  = 65 + Math.random() * 90;
        const x  = r * Math.sin(ph) * Math.cos(th);
        const y  = r * Math.sin(ph) * Math.sin(th);
        const z  = r * Math.cos(ph);
        if (z > 8) continue;
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({
          map: glowTex,
          color: haloColors[Math.floor(Math.random()*haloColors.length)],
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.52 + Math.random() * 0.48,
          depthWrite: false,
        }));
        sp.scale.setScalar(0.35 + Math.random() * 1.6);
        sp.position.set(x, y, z);
        scene.add(sp);
      }
    }

    // Moon - realistic material with bump mapping
    const loader   = new THREE.TextureLoader();
    const moonUrl  = "https://threejs.org/examples/textures/planets/moon_1024.jpg";
    const colorTex = loader.load(moonUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; });
    const bumpTex  = loader.load(moonUrl);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1, 256, 256),
      new THREE.MeshStandardMaterial({
        map:       colorTex,
        bumpMap:   bumpTex,
        bumpScale: 0.024,
        roughness: 0.98,
        metalness: 0.0,
      })
    );
    scene.add(moon);
    moonMeshRef.current = moon;

    // Atmospheric rim glow
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(1.15, 64, 64),
      new THREE.ShaderMaterial({
        vertexShader:   GLOW_VERT,
        fragmentShader: GLOW_FRAG,
        side:        THREE.FrontSide,
        blending:    THREE.AdditiveBlending,
        transparent: true,
        depthWrite:  false,
      })
    );
    scene.add(glow);

    // Moon animations - store tweens so we can pause/resume for modal
    const t1 = gsap.to(moon.rotation, { y: moon.rotation.y + Math.PI * 2, duration: 120, repeat: -1, ease: "none" });
    const t2 = gsap.to(moon.position, { y: 0.09, duration: 3.8, repeat: -1, yoyo: true, ease: "sine.inOut" });
    const t3 = gsap.to(moon.rotation, { x: 0.07, duration: 9,   repeat: -1, yoyo: true, ease: "sine.inOut" });
    moonTweensRef.current = [t1, t2, t3];

    // UI entry animations
    if (infoRef.current) {
      gsap.fromTo(infoRef.current, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 1.3, ease: "power2.out" });
      gsap.to(infoRef.current, {
        boxShadow: "0 14px 54px rgba(0,0,0,0.48), inset 0 0 36px rgba(130,180,255,0.2)",
        duration: 2.9, repeat: -1, yoyo: true, ease: "sine.inOut",
      });
    }
    if (titleRef.current) {
      gsap.to(titleRef.current, {
        textShadow: "0 0 16px rgba(195,225,255,0.9), 0 0 24px rgba(125,175,255,0.55)",
        duration: 2.2, repeat: -1, yoyo: true, ease: "sine.inOut",
      });
    }

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const setPointer = (cx, cy) => {
      pointer.tx = ((cx / window.innerWidth) - 0.5) * 2;
      pointer.ty = ((cy / window.innerHeight) - 0.5) * 2;
    };
    const onMouseMove = (e) => setPointer(e.clientX, e.clientY);
    const onTouchMove = (e) => {
      if (e.touches?.[0]) setPointer(e.touches[0].clientX, e.touches[0].clientY);
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMouseMove, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });

    const render = () => {
      pointer.x += (pointer.tx - pointer.x) * 0.05;
      pointer.y += (pointer.ty - pointer.y) * 0.05;
      camera.position.x = pointer.x * 0.16;
      camera.position.y = -pointer.y * 0.10;
      camera.lookAt(0, 0, 0);

      if (appRef.current) {
        appRef.current.style.setProperty("--mx", pointer.x.toFixed(4));
        appRef.current.style.setProperty("--my", pointer.y.toFixed(4));
      }

      if (starFieldRef.current) {
        starFieldRef.current.rotation.z += 0.00011 + pointer.x * 0.00002;
        starFieldRef.current.rotation.y += 0.00006 + pointer.y * 0.00002;
      }
      if (milkyWay) {
        milkyWay.rotation.z += 0.00007 + pointer.x * 0.00001;
        milkyWay.rotation.y += 0.00004 + pointer.y * 0.00001;
      }

      // Modal drag inertia
      if (modalActiveRef.current && !dragRef.current.active) {
        const d = dragRef.current;
        d.velX *= 0.93;
        d.velY *= 0.93;
        if (Math.abs(d.velX) > 0.00005 || Math.abs(d.velY) > 0.00005) {
          moon.rotation.y += d.velX;
          moon.rotation.x += d.velY;
        }
      }
      renderer.render(scene, camera);
      frameRef.current = requestAnimationFrame(render);
    };
    render();

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
    setRegion(tz);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          const hemi = coords.latitude < 0 ? -1 : 1;
          hemiFactorRef.current = hemi;
          setHemisphereFactor(hemi);
          setRegion(`${tz} (${coords.latitude.toFixed(2)}, ${coords.longitude.toFixed(2)})`);
        },
        () => setRegion(`${tz} (location denied)`),
        { enableHighAccuracy: false, timeout: 6000, maximumAge: 3600000 }
      );
    }

    return () => {
      cancelAnimationFrame(frameRef.current);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("touchmove", onTouchMove);
      moonTweensRef.current.forEach((t) => t.kill());
      gsap.killTweensOf([infoRef.current, titleRef.current]);
      moon.geometry.dispose();
      moon.material.dispose();
      colorTex.dispose();
      bumpTex.dispose();
      glow.geometry.dispose();
      glow.material.dispose();
      disposeList.forEach((d) => { try { d.dispose(); } catch (_) {} });
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
    };
  }, []);

  // -- Future cards stagger ---------------------------------------------------
  useEffect(() => {
    if (!futureRef.current) return undefined;
    const cards = futureRef.current.querySelectorAll(".future-card");
    gsap.fromTo(cards, { y: 22, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.9, ease: "power3.out" });
    return () => gsap.killTweensOf(cards);
  }, [futurePhases]);

  // -- Live moon-state update -------------------------------------------------
  useEffect(() => {
    const updateMoonState = () => {
      if (modalActiveRef.current) return; // don't fight the modal sun-light tween
      const now = new Date();
      const { age, phaseAngle, illumination, daysToFull } = getMoonData(now);
      if (sunLightRef.current) {
        gsap.to(sunLightRef.current.position, {
          x: Math.sin(phaseAngle) * hemiFactorRef.current * 4,
          z: -Math.cos(phaseAngle) * 4,
          y: 0.45, duration: 1.2, ease: "sine.out", overwrite: true,
        });
      }
      setPhaseIllumination(illumination);
      setMoonState({
        phaseName:    phaseNameFromAge(age),
        illumination: `${(illumination * 100).toFixed(1)}%`,
        moonAge:      `${age.toFixed(2)} days`,
        daysToFull:   `${daysToFull.toFixed(2)} days`,
      });
      setNowTs(now.getTime());
    };
    updateMoonState();
    const timer = setInterval(updateMoonState, 60000);
    return () => clearInterval(timer);
  }, []);

  // -- Dynamic color grade from moon phase -----------------------------------
  useEffect(() => {
    if (!appRef.current) return;
    const light = 0.45 + phaseIllumination * 0.95;
    const sat = 1.0 + phaseIllumination * 0.32;
    const hue = -12 + phaseIllumination * 24;
    appRef.current.style.setProperty("--phase-light", light.toFixed(3));
    appRef.current.style.setProperty("--phase-sat", sat.toFixed(3));
    appRef.current.style.setProperty("--phase-hue", `${hue.toFixed(1)}deg`);
  }, [phaseIllumination]);

  // -- Occasional deep-space events ------------------------------------------
  useEffect(() => {
    const addTimeout = (fn, delay) => {
      const id = window.setTimeout(fn, delay);
      timeoutsRef.current.push(id);
    };

    const triggerFlare = () => {
      const e = {
        id: `${Date.now()}-flare`,
        x: `${12 + Math.random() * 76}%`,
        y: `${8 + Math.random() * 38}%`,
        scale: (0.8 + Math.random() * 1.2).toFixed(2),
      };
      setFlareEvent(e);
      addTimeout(() => setFlareEvent(null), 1800);
    };

    const triggerComet = () => {
      const e = {
        id: `${Date.now()}-comet`,
        top: `${8 + Math.random() * 54}%`,
        rot: `${-23 + Math.random() * 18}deg`,
        dur: `${3.8 + Math.random() * 2.4}s`,
      };
      setCometEvent(e);
      addTimeout(() => setCometEvent(null), 5200);
    };

    const triggerPulse = () => {
      setNebulaPulse(true);
      addTimeout(() => setNebulaPulse(false), 2200);
    };

    const tick = () => {
      const r = Math.random();
      if (r < 0.18) triggerFlare();
      else if (r < 0.30) triggerComet();
      else if (r < 0.45) triggerPulse();
    };

    const startJitter = window.setTimeout(tick, 2500);
    const interval = window.setInterval(tick, 6500);

    return () => {
      window.clearTimeout(startJitter);
      window.clearInterval(interval);
      timeoutsRef.current.forEach((id) => window.clearTimeout(id));
      timeoutsRef.current = [];
    };
  }, []);

  // -- Modal: drag controls + sun-light + tween pause/resume -----------------
  useEffect(() => {
    const isOpen  = selectedMoon !== null;
    const wasOpen = prevSelectedRef.current !== null;
    prevSelectedRef.current = selectedMoon;
    modalActiveRef.current  = isOpen;

    if (isOpen) {
      // Transition sun to selected moon phase
      if (sunLightRef.current) {
        gsap.to(sunLightRef.current.position, {
          x: Math.sin(selectedMoon.phaseAngle) * hemiFactorRef.current * 4,
          z: -Math.cos(selectedMoon.phaseAngle) * 4,
          y: 0.45, duration: 0.85, ease: "sine.out", overwrite: true,
        });
      }
      moonTweensRef.current.forEach((t) => t.pause());
      dragRef.current = { active: false, prevX: 0, prevY: 0, velX: 0, velY: 0 };

      const canvas = mountRef.current?.querySelector("canvas");
      if (canvas) {
        const xy = (e) => ({
          x: e.touches ? (e.touches[0]?.clientX ?? 0) : e.clientX,
          y: e.touches ? (e.touches[0]?.clientY ?? 0) : e.clientY,
        });
        const onDown = (e) => {
          const { x, y } = xy(e);
          dragRef.current = { active: true, prevX: x, prevY: y, velX: 0, velY: 0 };
          canvas.style.cursor = "grabbing";
        };
        const onMove = (e) => {
          if (!dragRef.current.active) return;
          const { x, y } = xy(e);
          const vx = (x - dragRef.current.prevX) * 0.013;
          const vy = (y - dragRef.current.prevY) * 0.013;
          dragRef.current.velX = vx;
          dragRef.current.velY = vy;
          dragRef.current.prevX = x;
          dragRef.current.prevY = y;
          if (moonMeshRef.current) {
            moonMeshRef.current.rotation.y += vx;
            moonMeshRef.current.rotation.x += vy;
          }
        };
        const onUp = () => { dragRef.current.active = false; canvas.style.cursor = "grab"; };

        canvas.style.cursor = "grab";
        canvas.addEventListener("mousedown",  onDown);
        canvas.addEventListener("touchstart", onDown, { passive: true });
        window.addEventListener("mousemove",  onMove);
        window.addEventListener("touchmove",  onMove, { passive: true });
        window.addEventListener("mouseup",    onUp);
        window.addEventListener("touchend",   onUp);
        dragHandlersRef.current = { canvas, onDown, onMove, onUp };
      }
    } else {
      // Remove drag handlers
      if (dragHandlersRef.current) {
        const { canvas, onDown, onMove, onUp } = dragHandlersRef.current;
        canvas.removeEventListener("mousedown",  onDown);
        canvas.removeEventListener("touchstart", onDown);
        window.removeEventListener("mousemove",  onMove);
        window.removeEventListener("touchmove",  onMove);
        window.removeEventListener("mouseup",    onUp);
        window.removeEventListener("touchend",   onUp);
        canvas.style.cursor = "";
        dragHandlersRef.current = null;
      }
      // Resume moon animations
      moonTweensRef.current.forEach((t) => t.play());

      // Restore sun to today
      if (sunLightRef.current) {
        const { phaseAngle } = getMoonData(new Date());
        gsap.to(sunLightRef.current.position, {
          x: Math.sin(phaseAngle) * hemiFactorRef.current * 4,
          z: -Math.cos(phaseAngle) * 4,
          y: 0.45, duration: 1.0, ease: "sine.out", overwrite: true,
        });
      }

      // Replay entry animations only when closing (not on first mount)
      if (wasOpen) {
        if (infoRef.current)
          gsap.fromTo(infoRef.current, { y: 28, opacity: 0 }, { y: 0, opacity: 1, duration: 1.1, ease: "power2.out" });
        if (titleRef.current)
          gsap.fromTo(titleRef.current, { opacity: 0 }, { opacity: 1, duration: 0.9, ease: "power2.out" });
        if (futureRef.current) {
          const cards = futureRef.current.querySelectorAll(".future-card");
          gsap.fromTo(cards, { y: 18, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.05, duration: 0.75, ease: "power3.out" });
        }
      }
    }
  }, [selectedMoon]);

  // -- Ambient space sound ----------------------------------------------------
  useEffect(() => {
    if (soundOn) {
      if (!audioRef.current) {
        const ctx    = new (window.AudioContext || window.webkitAudioContext)();
        const master = ctx.createGain();
        master.gain.setValueAtTime(0, ctx.currentTime);
        master.connect(ctx.destination);
        [[40, 0.36], [40.7, 0.36], [80, 0.13], [160, 0.06]].forEach(([freq, vol]) => {
          const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = freq;
          const g = ctx.createGain(); g.gain.value = vol;
          o.connect(g); g.connect(master); o.start();
        });
        const bufLen = ctx.sampleRate * 4;
        const nBuf   = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const nd     = nBuf.getChannelData(0);
        for (let i = 0; i < bufLen; i++) nd[i] = Math.random() * 2 - 1;
        const nSrc  = ctx.createBufferSource(); nSrc.buffer = nBuf; nSrc.loop = true;
        const nFilt = ctx.createBiquadFilter(); nFilt.type = "bandpass"; nFilt.frequency.value = 120; nFilt.Q.value = 0.35;
        const nGain = ctx.createGain(); nGain.gain.value = 0.022;
        nSrc.connect(nFilt); nFilt.connect(nGain); nGain.connect(master); nSrc.start();
        audioRef.current = { ctx, master };
      }
      audioRef.current.ctx.resume();
      audioRef.current.master.gain.setTargetAtTime(0.55, audioRef.current.ctx.currentTime, 1.5);
    } else if (audioRef.current) {
      audioRef.current.master.gain.setTargetAtTime(0, audioRef.current.ctx.currentTime, 0.9);
    }
  }, [soundOn]);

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
      <div className="app" ref={appRef}>
        <div className={`cinematic-bg${nebulaPulse ? " pulse-active" : ""}`} aria-hidden="true">
          <div className="bg-image bg-image-1" />
          <div className="bg-image bg-image-2" />
          <div className="bg-vignette" />
          <div className="bg-cloud bg-cloud-a" />
          <div className="bg-cloud bg-cloud-b" />
          <div className="bg-aurora bg-aurora-a" />
          <div className="bg-aurora bg-aurora-b" />
          <div className="bg-dust bg-dust-a" />
          <div className="bg-dust bg-dust-b" />
          <div className="bg-scanlines" />
          {flareEvent && (
            <span
              key={flareEvent.id}
              className="event-flare"
              style={{ "--fx": flareEvent.x, "--fy": flareEvent.y, "--fscale": flareEvent.scale }}
            />
          )}
          {cometEvent && (
            <span
              key={cometEvent.id}
              className="event-comet"
              style={{ "--ctop": cometEvent.top, "--crot": cometEvent.rot, "--cdur": cometEvent.dur }}
            />
          )}
        </div>
        <div className="sparkles">
          {sparkleDots.map((sparkle, i) => (
            <span key={i} className="sparkle" style={{
              left: sparkle.left, top: sparkle.top,
              width: sparkle.size, height: sparkle.size,
              "--dur": sparkle.dur, "--delay": sparkle.delay,
            }} />
          ))}
          <span className="shooting-star s1" />
          <span className="shooting-star s2" />
          <span className="shooting-star s3" />
          <span className="shooting-star s4" />
          <span className="shooting-star s5" />
          <span className="shooting-star s6" />
          <span className="shooting-star s7" />
          <span className="shooting-star s8" />
          <span className="shooting-star s9" />
          <span className="shooting-star s10" />
        </div>
        <div className="scene" ref={mountRef} />
        <section className="info" ref={infoRef} aria-live="polite">
          <div className="topline">
            <div className="title" ref={titleRef}>Live 3D Moon Calendar</div>
            <div className="subtle">Region: {region}</div>
            <button
              className={`sound-btn${soundOn ? " active" : ""}`}
              onClick={() => setSoundOn((s) => !s)}
              aria-label={soundOn ? "Mute ambient sound" : "Play ambient sound"}
            >
              {soundOn ? "Sound On" : "Sound Off"}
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
                style={{ "--float-delay": item.floatDelay }}
                onClick={() => setSelectedMoon(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && setSelectedMoon(item)}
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
