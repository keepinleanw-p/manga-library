/**
 * Una hoja de papel: un solo mesh con frente y dorso, curvado en el vertex shader.
 * Adaptado de Beyond the Frame (src/book/PageMesh.js) para un lomo a la derecha.
 */
import * as THREE from "three";
import { pageGeometry } from "./geometry.ts";

const UNIFORMS = /* glsl */ `
uniform float uCurl;    // 0 = plana, 1 = en pleno giro
uniform float uWidth;
uniform float uBow;     // altura del arco principal
uniform float uSag;     // caída del canto libre
uniform float uBend;    // cos(ángulo): el arco apunta hacia arriba a ambos lados del lomo
`;

const POSITION = /* glsl */ `
  #include <begin_vertex>
  {
    float pt = clamp(-position.x / uWidth, 0.0, 1.0);
    transformed.y += (sin(pt * PI) * uBow - pt * pt * pt * uSag) * uCurl * uBend;
    transformed.x += pt * pt * uWidth * 0.045 * uCurl;
  }
`;

const NORMAL = /* glsl */ `
  #include <beginnormal_vertex>
  {
    float pt = clamp(-position.x / uWidth, 0.0, 1.0);
    float slope = uBend * uCurl * (cos(pt * PI) * PI * uBow - 3.0 * pt * pt * uSag) / uWidth;
    objectNormal = normalize(vec3(slope, 1.0, 0.0));
  }
`;

// El dorso se ve desde atrás: hay que invertir u para que no salga espejado.
const TWO_SIDED = /* glsl */ `
  diffuseColor *= gl_FrontFacing
    ? texture2D(map, vMapUv)
    : texture2D(uBackMap, vec2(1.0 - vMapUv.x, vMapUv.y));
  diffuseColor.rgb *= mix(0.72, 1.0, smoothstep(0.0, 0.09, 1.0 - vMapUv.x)); // sombra del lomo
`;

export interface PageMesh {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshLambertMaterial>;
  setFaces(front: THREE.Texture, back: THREE.Texture): void;
  /** progress: 0 = a la izquierda, 1 = volteada a la derecha */
  setTurn(progress: number): void;
}

export function createPageMesh(width: number, height: number, blank: THREE.Texture): PageMesh {
  const uniforms = {
    uCurl: { value: 0 },
    uWidth: { value: width },
    uBow: { value: height * 0.085 },
    uSag: { value: height * 0.045 },
    uBend: { value: 1 },
    uBackMap: { value: blank },
  };

  const inject = (material: THREE.Material, printed: boolean) => {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = UNIFORMS + shader.vertexShader.replace("#include <begin_vertex>", POSITION);
      if (!printed) return;
      shader.vertexShader = shader.vertexShader.replace("#include <beginnormal_vertex>", NORMAL);
      shader.fragmentShader =
        "uniform sampler2D uBackMap;\n" + shader.fragmentShader.replace("#include <map_fragment>", TWO_SIDED);
    };
    material.customProgramCacheKey = () => (printed ? "page" : "page-depth");
  };

  const material = new THREE.MeshLambertMaterial({ map: blank, side: THREE.DoubleSide });
  inject(material, true);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  inject(depth, false);

  const mesh = new THREE.Mesh(pageGeometry(width, height, -1, 34, 1), material);
  mesh.customDepthMaterial = depth;
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false; // la curva sale de la esfera envolvente

  return {
    mesh,
    setFaces(front, back) {
      material.map = front;
      uniforms.uBackMap.value = back;
    },
    setTurn(progress) {
      mesh.rotation.z = -Math.PI * progress;
      uniforms.uBend.value = Math.cos(Math.PI * progress);
      uniforms.uCurl.value = Math.sin(Math.PI * progress);
    },
  };
}
