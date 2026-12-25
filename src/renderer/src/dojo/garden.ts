import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { fbm, perlin, tileable } from "./relief.ts";

const smooth = THREE.MathUtils.smoothstep;

/** Jardín 3D detrás de la sala. `column` es la abertura donde tiene que caer el cerezo principal. */
export function createGarden(canvas: HTMLCanvasElement, column: Element, reduced: boolean) {
  let seed = 11; // siempre el mismo jardín
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const spread = (n: number) => (rnd() - 0.5) * 2 * n;

  // --- escena -----------------------------------------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: "low-power" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 90);
  const HAZE = new THREE.Color("#f3dfc0");
  scene.fog = new THREE.FogExp2(HAZE, 0.0125);

  const SUN = new THREE.Vector3(-9, 13, -3);
  const sun = new THREE.DirectionalLight("#ffe2b4", 4.2);
  sun.position.copy(SUN);
  sun.target.position.set(0, 0, -5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 45 });
  scene.add(sun, sun.target, new THREE.HemisphereLight("#d5e3f0", "#8a7a4c", 1.9));
  const fill = new THREE.DirectionalLight("#ffd9c4", 0.9); // rebote desde la sala
  fill.position.set(3, 4, 14);
  scene.add(fill);

  { // cielo
    const c = document.createElement("canvas"); c.width = 4; c.height = 256;
    const g = c.getContext("2d")!, grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, "#a9cbe0"); grad.addColorStop(0.32, "#dde4dc"); grad.addColorStop(0.5, "#f8e3c3");
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    scene.background = new THREE.CanvasTexture(c);
    scene.background.colorSpace = THREE.SRGBColorSpace;
  }

  function noiseTexture(size: number, fx: number, fy: number, repeat: [number, number]) {
    const data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const n = 128 + 250 * tileable((i % size) / size, Math.floor(i / size) / size, fx, fy, 5);
      data.set([n, n, n, 255], i * 4);
    }
    const texture = new THREE.DataTexture(data, size, size);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
    texture.magFilter = THREE.LinearFilter; texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true; texture.needsUpdate = true;
    return texture;
  }
  const grain = noiseTexture(256, 5, 5, [1, 1]);
  const grassBump = noiseTexture(256, 7, 7, [34, 30]);

  /** Empuja cada vértice por su normal según el ruido. */
  function displace(geometry: THREE.BufferGeometry, amount: number, scale: number, offset = 0) {
    geometry = mergeVertices(geometry.deleteAttribute("uv").deleteAttribute("normal"));
    const p = geometry.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(1 + amount * fbm(v.x * scale + offset, v.y * scale, v.z * scale, 5));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
    return geometry;
  }
  const cast = <T extends THREE.Mesh>(mesh: T) => { mesh.castShadow = mesh.receiveShadow = true; return mesh; };

  // terreno
  const shore = (x: number) => 0.5 + 1.1 * perlin.noise(x * 0.23, 3.3, 0) + 0.35 * perlin.noise(x * 0.9, 1.7, 0);
  function ground(x: number, z: number) {
    const inland = shore(x) - z;
    return -0.7 + 1.05 * smooth(inland, -0.7, 1) + 0.4 * smooth(inland, 1, 5) + 0.45 * fbm(x * 0.3, z * 0.3, 1) * smooth(inland, 0.4, 3)
      + smooth(inland, 9, 34) * (5.5 + 5 * perlin.noise(x * 0.09, z * 0.07, 7));
  }
  {
    const geometry = new THREE.PlaneGeometry(70, 50, 280, 200).rotateX(-Math.PI / 2).translate(0, 0, -20);
    const p = geometry.attributes.position, colors = new Float32Array(p.count * 3), c = new THREE.Color();
    const moss = new THREE.Color("#5c7a38"), dry = new THREE.Color("#8f9550"), earth = new THREE.Color("#5d4a33");
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = ground(x, z);
      p.setY(i, y + 0.05 * fbm(x * 2.5, z * 2.5, 5));
      c.copy(moss).lerp(dry, THREE.MathUtils.clamp(0.4 + 1.6 * fbm(x * 0.6, z * 0.6, 2), 0, 1)).lerp(earth, 1 - smooth(y, 0.02, 0.2));
      c.toArray(colors, i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const land = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, bumpMap: grassBump, bumpScale: 5 }));
    land.receiveShadow = true;
    scene.add(land);
  }

  // bosque del fondo y arbustos podados: esferas con el follaje empujado por ruido
  function foliage(count: number, place: () => number[], color: string[], amount: number) {
    const geometry = displace(new THREE.IcosahedronGeometry(1, 14), amount, 3.2, count);
    const mesh = cast(new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.9 }), count));
    const m = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const [x, z, s, sy = 1] = place();
      m.position.set(x, ground(x, z) + s * sy * 0.35, z);
      m.rotation.y = rnd() * 6; m.scale.set(s, s * sy, s); m.updateMatrix();
      mesh.setMatrixAt(i, m.matrix);
      mesh.setColorAt(i, c.set(color[Math.floor(rnd() * color.length)]).offsetHSL(spread(0.015), 0, spread(0.03)));
    }
    scene.add(mesh);
  }
  foliage(130, () => { const z = -15 - rnd() * 20; return [spread(17 + -z * 0.35), z, 1.1 + rnd() * 1.5, 1 + rnd() * 0.7]; }, ["#3c5a34", "#4c6d3a", "#31503a", "#637b3b"], 0.75);
  foliage(30, () => { const x = spread(13); return [x, shore(x) - 1.2 - rnd() * 6, 0.24 + rnd() * 0.42, 0.72]; }, ["#5d7d30", "#4a6b30", "#7b8f3c"], 0.4);

  // rocas en la orilla, con musgo arriba
  for (let i = 0; i < 26; i++) {
    const geometry = displace(new THREE.IcosahedronGeometry(1, 16), 1.15, 1.1, i * 7.3);
    const n = geometry.attributes.normal, colors = new Float32Array(n.count * 3), c = new THREE.Color();
    const stone = new THREE.Color("#8d8a80").offsetHSL(0, 0, spread(0.05)), moss = new THREE.Color("#6f8038");
    for (let j = 0; j < n.count; j++) {
      const p = geometry.attributes.position;
      c.copy(stone).lerp(moss, smooth(n.getY(j) + fbm(p.getX(j) * 3, p.getY(j) * 3, p.getZ(j) * 3), 0.55, 0.95) * 0.75).toArray(colors, j * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const rock = cast(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })));
    const x = -12.5 + i + spread(0.4), s = 0.16 + rnd() ** 2 * 0.5;
    rock.scale.set(s * 1.25, s * 0.85, s);
    rock.position.set(x, 0.05 + s * 0.1, shore(x) - 0.05 + spread(0.22));
    rock.rotation.y = rnd() * 6;
    scene.add(rock);
  }

  // cerezos
  const bark = new THREE.MeshStandardMaterial({ color: "#5a4034", roughness: 0.9, bumpMap: grain, bumpScale: 6 });
  const petal = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d")!; g.translate(64, 64);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate(i * Math.PI * 0.4);
      const grad = g.createRadialGradient(0, 0, 4, 0, -30, 44);
      grad.addColorStop(0, "#e58ea2"); grad.addColorStop(0.45, "#f8ccd4"); grad.addColorStop(1, "#fff3f1");
      g.fillStyle = grad; g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(-34, -20, -24, -60, -5, -60); g.lineTo(0, -51); g.lineTo(5, -60); g.bezierCurveTo(24, -60, 34, -20, 0, 0); g.fill(); g.restore();
    }
    g.fillStyle = "#e9c35a"; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    return texture;
  })();
  const blossom = new THREE.MeshStandardMaterial({ map: petal, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75, emissive: "#ff9fb4", emissiveMap: petal, emissiveIntensity: 0.34 });

  function cherry(scale: number, perTip: number) {
    const wood: THREE.BufferGeometry[] = [], tips: THREE.Vector3[] = [], up = new THREE.Vector3(0, 1, 0);
    const grow = (from: THREE.Vector3, dir: THREE.Vector3, length: number, radius: number, level: number) => {
      const to = from.clone().addScaledVector(dir, length);
      const g = new THREE.CylinderGeometry(radius * 0.72, radius, length * 1.04, level < 3 ? 12 : 5, level < 3 ? 6 : 1, true);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { // corteza irregular y rama torcida
        const y = p.getY(i) / length + 0.5, k = 1 + (level < 3 ? 0.5 * fbm(p.getX(i) / radius, y * 5, p.getZ(i) / radius + level) : 0);
        p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(...from.clone().add(to).multiplyScalar(0.5).toArray());
      wood.push(g);
      if (level >= 4) tips.push(to);
      if (level === 6) return;
      const n = level === 0 ? 3 : 2, turn = rnd() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * 6.28 + spread(0.5), tilt = level === 0 ? 0.75 : 0.62;
        const next = dir.clone().add(new THREE.Vector3(Math.cos(a) * tilt, 0.08 - level * 0.035, Math.sin(a) * tilt)).normalize();
        grow(to, next, length * (0.7 + rnd() * 0.18), radius * 0.66, level + 1);
      }
    };
    grow(new THREE.Vector3(0, -0.15, 0), new THREE.Vector3(0.22, 1, 0.05).normalize(), 1.05, 0.17, 0);
    const tree = new THREE.Group();
    tree.add(cast(new THREE.Mesh(mergeGeometries(wood), bark)));
    const flowers = cast(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), blossom, tips.length * perTip));
    const m = new THREE.Object3D(), c = new THREE.Color(), size = 0.115 * Math.sqrt(26 / perTip);
    let i = 0;
    for (const tip of tips) for (let k = 0; k < perTip; k++) {
      const d = new THREE.Vector3(spread(1), spread(0.8), spread(1)).multiplyScalar(0.27);
      m.position.copy(tip).add(d); m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); m.scale.setScalar(size * (0.75 + rnd() * 0.6)); m.updateMatrix();
      flowers.setMatrixAt(i, m.matrix);
      flowers.setColorAt(i++, c.set("#ffd9e0").lerp(new THREE.Color("#ffffff"), rnd() * 0.7).multiplyScalar(0.78 + 0.22 * smooth(d.y, -0.2, 0.2))); // más oscuro abajo del racimo
    }
    tree.add(flowers);
    tree.scale.setScalar(scale);
    scene.add(tree);
    return tree;
  }
  const main = cherry(0.94, 26), leftTree = cherry(1.15, 24), rightTree = cherry(1.1, 24);
  for (const [x, z, s] of [[-7.6, -9, 1.2], [-2.6, -10.5, 1.15], [1.5, -8.5, 1.1], [6.5, -11, 1.3], [-11, -12, 1.3], [11.5, -10, 1.2]]) {
    const tree = cherry(s, 9);
    tree.position.set(x, ground(x, z), z); tree.rotation.y = rnd() * 6;
  }

  // farol de piedra
  const lantern = cast(new THREE.Mesh(mergeGeometries([
    new THREE.CylinderGeometry(0.2, 0.24, 0.1, 6).translate(0, 0.05, 0), new THREE.CylinderGeometry(0.075, 0.1, 0.42, 10).translate(0, 0.3, 0),
    new THREE.CylinderGeometry(0.2, 0.11, 0.09, 6).translate(0, 0.55, 0), new THREE.CylinderGeometry(0.03, 0.31, 0.17, 6).translate(0, 0.87, 0),
    new THREE.SphereGeometry(0.05, 10, 8).translate(0, 0.98, 0),
    ...[0, 1, 2, 3, 4, 5].map((i) => new THREE.BoxGeometry(0.04, 0.2, 0.04).translate(Math.cos(i * 1.047) * 0.13, 0.69, Math.sin(i * 1.047) * 0.13)),
  ]), new THREE.MeshStandardMaterial({ color: "#a09c90", roughness: 0.9, bumpMap: grain, bumpScale: 4 })));
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10).translate(0, 0.68, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc56b").multiplyScalar(2.2) }));
  lantern.add(flame);
  scene.add(lantern);

  // agua con reflejo real y ondas por normales
  const waterNormals = (() => {
    const size = 256, data = new Uint8Array(size * size * 4), h = (x: number, y: number) => tileable((x % size) / size, (y % size) / size, 1.6, 1.6, 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const n = new THREE.Vector3((h(x, y) - h(x + 1, y)) * 7, (h(x, y) - h(x, y + 1)) * 7, 1).normalize();
      data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * size + x) * 4);
    }
    const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();
  const water = new Water(new THREE.PlaneGeometry(80, 40), {
    textureWidth: 768, textureHeight: 768, waterNormals, sunDirection: SUN.clone().normalize(), sunColor: "#ffe2b4", waterColor: "#3f7566", distortionScale: 0.9, fog: true,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.z = 4;
  water.material.uniforms.size.value = 13;
  scene.add(water);

  // pétalos cayendo
  const drift = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.075, 0.05), new THREE.MeshStandardMaterial({ color: "#ffd3dc", side: THREE.DoubleSide, emissive: "#ff9fb4", emissiveIntensity: 0.25 }), 90);
  drift.frustumCulled = false;
  const falling = Array.from({ length: 90 }, () => ({ x: spread(9), z: -4 + rnd() * 9, t: rnd() * 40, v: 0.22 + rnd() * 0.2, s: rnd() * 6 }));
  scene.add(drift);

  // --- mapa de profundidad: desenfoque lejano + haces de luz volumétricos -----------------
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
  const post = new THREE.ShaderMaterial({
    uniforms: { image: { value: target.texture }, depth: { value: target.depthTexture }, aspect: { value: 1 }, source: { value: new THREE.Vector2(0.02, 1.12) }, time: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }",
    fragmentShader: /* glsl */ `
      uniform sampler2D image, depth; uniform float aspect, time; uniform vec2 source; varying vec2 vUv;
      float dist(vec2 uv){ float z = texture2D(depth, uv).r * 2. - 1.; return 2. * 90. / (91. - z * 89.); } // near 1, far 90
      void main(){
        float d = dist(vUv), r = .0052 * smoothstep(19., 42., d);
        vec3 c = texture2D(image, vUv).rgb; float n = 1.;
        for (int i = 0; i < 18; i++) { // disco dorado; lo cercano no se derrama sobre lo lejano
          float a = float(i) * 2.39996, k = sqrt((float(i) + .5) / 18.);
          vec2 uv = vUv + vec2(cos(a) / aspect, sin(a)) * k * r;
          float w = step(17., dist(uv)); c += min(texture2D(image, uv).rgb, vec3(4.)) * w; n += w;
        }
        c /= n;
        vec2 stepUv = (source - vUv) / 40.; vec2 uv = vUv + stepUv * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float light = 0., decay = 1.;
        for (int i = 0; i < 40; i++) { // cuánto cielo ve este punto hacia el sol
          if (uv.y < 1. && uv.x > 0.) light += smoothstep(24., 60., dist(uv)) * decay; else light += .55 * decay;
          uv += stepUv; decay *= .965;
        }
        light /= 40.;
        vec2 toSun = (vUv - source) * vec2(aspect, 1.); float angle = atan(toSun.y, toSun.x);
        float shafts = .55 + .45 * sin(angle * 34. + sin(angle * 13.) * 2. + time * .05);
        c += vec3(1., .82, .52) * light * shafts * .4 * exp(-length(toSun) * .75) * smoothstep(4., 22., d);
        float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.22), 0.); c = .32 * pow(c / .32, vec3(1.16)); // color y contraste
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    depthTest: false, depthWrite: false,
  });
  const screen = new THREE.Scene(), flatCamera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post);
  quad.frustumCulled = false;
  screen.add(quad);

  // --- encuadre: cada cerezo se ubica detrás de su abertura --------------------------------
  const pointer = new THREE.Vector2(), eye = new THREE.Vector2();
  function aim() { camera.position.set(eye.x * 0.7, 2.6 - eye.y * 0.22, 14); camera.lookAt(eye.x * 0.12, 2.2, 0); }
  function worldX(px: number, z: number) { return (px / innerWidth * 2 - 1) * Math.tan(THREE.MathUtils.degToRad(17)) * camera.aspect * (14 - z); }
  function put(object: THREE.Object3D, px: number, z: number) { const x = worldX(px, z); object.position.set(x, ground(x, z), z); }
  function resize() {
    const ratio = Math.min(devicePixelRatio, 1.5);
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    target.setSize(Math.round(innerWidth * ratio), Math.round(innerHeight * ratio));
    camera.aspect = post.uniforms.aspect.value = innerWidth / innerHeight; camera.updateProjectionMatrix();
    const { left, width } = column.getBoundingClientRect();
    put(main, left + width * 0.62, -1.9);
    put(lantern, left + width * 0.24, -0.9);
    put(leftTree, innerWidth * 0.035, -2.4); put(rightTree, innerWidth * 0.945, -2.2);
    renderer.shadowMap.needsUpdate = true;
    draw(0);
  }
  let clock = 0;
  const dummy = new THREE.Object3D();
  function draw(dt: number) {
    clock += dt;
    eye.lerp(pointer, 1 - Math.exp(-dt * 3));
    aim();
    water.material.uniforms.time.value = clock * 0.16;
    post.uniforms.time.value = clock;
    falling.forEach((f, i) => {
      const t = clock + f.t, life = (t * f.v) % 5;
      dummy.position.set(f.x + life * 0.5 + Math.sin(t * 0.9 + f.s) * 0.25, 4.6 - life, f.z);
      dummy.rotation.set(t * 1.3 + f.s, t * 0.7, t); dummy.updateMatrix(); drift.setMatrixAt(i, dummy.matrix);
    });
    drift.instanceMatrix.needsUpdate = true;
    renderer.setRenderTarget(target); renderer.render(scene, camera);
    renderer.setRenderTarget(null); renderer.render(screen, flatCamera);
  }
  const events = new AbortController();
  const { signal } = events;
  addEventListener("resize", resize, { signal });
  resize();

  let last = 0, slow = 0, paused = false;
  if (!reduced) {
    addEventListener("pointermove", (event) => pointer.set((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1), { signal });
    renderer.setAnimationLoop((now) => { // 30 cuadros por segundo
      const gap = now - last;
      if (paused || gap < 32) return;
      last = now;
      // una placa que no llega se queda con el jardín quieto; más de 250 ms es la ventana tapada, no lentitud
      if (gap < 250) slow = gap > 70 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 30) return void renderer.setAnimationLoop(null);
      draw(Math.min(gap / 1000, 0.1));
    });
  }

  return {
    pause(value: boolean) { paused = value; },
    dispose() { events.abort(); renderer.setAnimationLoop(null); renderer.dispose(); },
  };
}
