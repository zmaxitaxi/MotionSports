import * as T from 'three';
import { playerStrikeTick, radius, rivalStrikeTick, type DuelView } from './duel.ts';

const material = (color: number, roughness = 0.76) => new T.MeshStandardMaterial({ color, roughness });
const pi = Math.PI;
const waterY = -1.85;

export function createScene(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0xa8e2f4);
  scene.fog = new T.FogExp2(0xb6e6ee, 0.022);
  const camera = new T.PerspectiveCamera(39, 1, 0.1, 160);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  scene.add(new T.HemisphereLight(0xfcffff, 0x638c99, 2.35));
  const sun = new T.DirectionalLight(0xffefcd, 2.5);
  sun.position.set(-7, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 32 });
  sun.shadow.normalBias = 0.025;
  scene.add(sun);

  function mesh<M extends T.Material>(geometry: T.BufferGeometry, color: M, parent: T.Object3D, x: number, y: number, z: number,
    shadow = false) {
    const item = new T.Mesh(geometry, color);
    item.position.set(x, y, z);
    item.castShadow = shadow;
    item.receiveShadow = shadow;
    parent.add(item);
    return item;
  }
  function disk(r: number, y: number, color: number) {
    const ring = mesh(new T.CircleGeometry(r, 96), material(color), scene, 0, y, 0, true);
    ring.rotation.x = -pi / 2;
    ring.castShadow = false;
    return ring;
  }
  const water = new T.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    vertexShader: `
      varying vec2 surface;
      void main() { surface = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: `
      uniform float clock;
      varying vec2 surface;
      void main() {
        float wave = sin(surface.x * 1.24 + surface.y * 1.9 + sin(surface.y * .9) * .65 + clock * 1.5);
        float crosswave = cos(surface.x * 2.04 - surface.y * 1.1 - clock * 1.1);
        float swell = .55 + wave * .16 + crosswave * .10;
        vec3 col = mix(vec3(.035,.47,.67), vec3(.15,.75,.78), swell);
        col += smoothstep(1.58,1.94,wave + crosswave) * vec3(.12,.11,.09);
        float haze = smoothstep(24.,87.,length(surface));
        gl_FragColor = vec4(mix(col,vec3(.65,.85,.90),haze),1.);
        #include <colorspace_fragment>
      }
    `,
  });
  mesh(new T.PlaneGeometry(220, 220), water, scene, 0, waterY, 0).rotation.x = -pi / 2;

  mesh(new T.CylinderGeometry(radius, radius * 0.90, 1.15, 96), material(0x3c6779), scene, 0, -0.61, 0, true);
  mesh(new T.CylinderGeometry(radius + 0.015, radius - 0.01, 0.18, 96), material(0xf1e8ca), scene, 0, -0.15, 0);
  disk(radius, 0, 0x368b96);
  disk(radius - 0.22, 0.005, 0xfff2d7);
  disk(radius - 0.39, 0.010, 0x73aeb3);
  disk(radius - 0.46, 0.014, 0xc9e4d9);
  disk(1.32, 0.019, 0x7fabae);
  disk(1.18, 0.023, 0xd9eee1);
  const compass = new T.Shape();
  compass.moveTo(0, 0.92); compass.lineTo(0.26, 0.26); compass.lineTo(0.92, 0);
  compass.lineTo(0.26, -0.26); compass.lineTo(0, -0.92); compass.lineTo(-0.26, -0.26);
  compass.lineTo(-0.92, 0); compass.lineTo(-0.26, 0.26); compass.closePath();
  mesh(new T.ShapeGeometry(compass), material(0x4c8294), scene, 0, 0.029, 0).rotation.x = -pi / 2;
  for (const [z, tint] of [[1.5, 0x4d91cd], [-1.5, 0xcf7062]] as const) {
    const corner = mesh(new T.RingGeometry(.40, .53, 28), material(tint), scene, 0, .031, z);
    corner.rotation.x = -pi / 2;
  }

  const markers = material(0xfff6dd);
  const markGeometry = new T.BoxGeometry(.055, .014, .25);
  for (let i = 0; i < 48; i++) {
    const angle = i * pi / 24;
    mesh(markGeometry, markers, scene, Math.sin(angle) * 5.1, .025, Math.cos(angle) * 5.1).rotation.y = angle;
  }

  const rock = material(0x648698);
  const sand = material(0xf5cf9d);
  const leaves = material(0x429b88);
  const trunk = material(0x96735d);
  for (const [x, z, scale] of [[-19, -24, 1.3], [17, -33, 2.3], [-37, -40, 2.1], [34, -49, 1.7]]) {
    const island = new T.Group();
    island.position.set(x, waterY, z);
    island.scale.setScalar(scale);
    scene.add(island);
    const base = mesh(new T.SphereGeometry(4, 14, 6), rock, island, 0, -.42, 0);
    base.scale.set(1.35, .30, .76);
    const beach = mesh(new T.SphereGeometry(3.5, 20, 8), sand, island, 0, .16, 0);
    beach.scale.set(1.35, .22, .72);
    for (const offset of [-1.6, .72, 2.1]) {
      const stem = mesh(new T.CylinderGeometry(.10, .22, 3.0, 7), trunk, island, offset, 1.8, .2);
      stem.rotation.z = offset * .09;
      for (let i = 0; i < 6; i++) {
        const leaf = mesh(new T.SphereGeometry(1, 8, 5), leaves, island,
          offset + Math.cos(i) * .65, 3.18, .2 + Math.sin(i) * .65);
        leaf.scale.set(1.08, .17, .30);
        leaf.rotation.y = -i;
        leaf.rotation.z = -.19;
      }
    }
  }

  function makeAthlete(color: number, trim: number, skinColor: number, hairColor: number) {
    const root = new T.Group();
    const body = new T.Group();
    root.add(body);
    scene.add(root);
    const outfit = material(color);
    const light = material(trim);
    const skin = material(skinColor);
    const hair = material(hairColor);
    const dark = material(0x172d4b);
    const legs = [-1, 1].map(side => {
      const leg = new T.Group();
      leg.position.set(side * .23, .77, 0);
      body.add(leg);
      mesh(new T.BoxGeometry(.29, .55, .32), outfit, leg, 0, -.24, 0, true);
      const shoe = mesh(new T.SphereGeometry(.22, 14, 10), light, leg, 0, -.58, .064, true);
      shoe.scale.set(.75, .47, 1.14);
      mesh(new T.BoxGeometry(.34, .07, .47), dark, leg, 0, -.68, .064, true);
      return leg;
    });
    mesh(new T.CapsuleGeometry(.386, .16, 6, 14), outfit, body, 0, 1.02, 0, true).scale.set(1.22, .82, .84);
    mesh(new T.CylinderGeometry(.382, .38, .14, 8), light, body, 0, .73, 0, true);
    mesh(new T.BoxGeometry(.27, .06, .035), light, body, 0, 1.22, .46);
    mesh(new T.SphereGeometry(.375, 22, 16), skin, body, 0, 1.67, 0, true).scale.y = 1.09;
    mesh(new T.SphereGeometry(.371, 18, 10, 0, pi * 2, 0, pi * .52), hair, body, 0, 1.73, -.025, true);
    const band = mesh(new T.CylinderGeometry(.366, .369, .073, 18, 1, true), outfit, body, 0, 1.76, 0);
    band.material.side = T.DoubleSide;
    for (const side of [-1, 1]) {
      mesh(new T.SphereGeometry(.047, 9, 7), dark, body, side * .115, 1.66, .344).scale.y = 1.22;
      mesh(new T.SphereGeometry(.067, 10, 7), skin, body, side * .338, 1.61, 0);
    }
    mesh(new T.TorusGeometry(.062, .012, 7, 13, pi), hair, body, 0, 1.52, .345).rotation.z = pi;

    const arm = new T.Group();
    arm.position.set(-.46, 1.29, .04);
    body.add(arm);
    mesh(new T.CapsuleGeometry(.13, .34, 4, 9), skin, arm, 0, -.11, .25, true).rotation.x = -pi / 2;
    const hand = mesh(new T.SphereGeometry(.17, 14, 9), outfit, arm, 0, -.11, .49, true);
    hand.scale.set(1, .84, 1);
    mesh(new T.CapsuleGeometry(.12, .32, 4, 9), skin, body, .48, 1.06, .18, true).rotation.x = -.8;

    const sword = new T.Group();
    sword.position.set(0, -.08, .48);
    arm.add(sword);
    mesh(new T.CylinderGeometry(.075, .075, .28, 12), dark, sword, 0, 0, 0);
    mesh(new T.BoxGeometry(.39, .1, .19), light, sword, 0, .19, 0);
    const bladeColor = new T.MeshStandardMaterial({ color, emissive: trim, emissiveIntensity: .26, roughness: .3 });
    mesh(new T.CapsuleGeometry(.12, 1.20, 6, 12), bladeColor, sword, 0, .94, 0, true).scale.z = .7;
    mesh(new T.CapsuleGeometry(.027, 1.07, 3, 8), new T.MeshBasicMaterial({ color: trim }), sword, 0, .96, .081);
    return { root, body, legs, arm, sword };
  }
  const athletes = [makeAthlete(0x215bdb, 0x9cddff, 0xc8895e, 0x202d52), makeAthlete(0xc62e43, 0xffb4ac, 0xf0b387, 0x562f4b)];
  const splash = new T.Group();
  scene.add(splash);
  const rippleMeshes = [0, 1, 2].map(() => {
    const ripple = mesh(new T.RingGeometry(.88, 1, 36),
      new T.MeshBasicMaterial({ color: 0xe5ffff, transparent: true, side: T.DoubleSide }), splash, 0, .03, 0);
    ripple.rotation.x = -pi / 2;
    return ripple;
  });
  const flash = mesh(new T.IcosahedronGeometry(.25, 0), new T.MeshBasicMaterial({ color: 0xffe58e }), scene, 0, 1, 0);
  flash.visible = false;

  function render(state: DuelView, seconds: number) {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const ratio = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(clientWidth * ratio) || canvas.height !== Math.floor(clientHeight * ratio)) {
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      const narrow = Math.max(1, 1.50 / camera.aspect);
      camera.position.set(4.5 * narrow, 6.9 * narrow, 13.1 * narrow);
      camera.lookAt(0, .20, 0);
      camera.updateProjectionMatrix();
    }

    water.uniforms.clock.value = reduced.matches ? 0 : seconds;
    const entrants = [state.blue, state.red];
    entrants.forEach((entrant, index) => {
      const rig = athletes[index];
      const fall = entrant.fall;
      const sink = Math.min(3.4, fall * fall * 5.9);
      rig.root.position.set(entrant.position.x, -sink, entrant.position.z);
      rig.root.rotation.set(0, entrant.facing, fall ? Math.min(1.55, fall * 2.4) * (index ? -1 : 1) : 0);
      const walk = !reduced.matches && !fall && !entrant.guard ? Math.sin(seconds * 13 + index * 2) * .10 : 0;
      rig.body.position.y = reduced.matches ? 0 : Math.abs(walk) * 0.34;
      rig.body.rotation.x = entrant.stagger * -.48;
      rig.legs[0].rotation.x = walk;
      rig.legs[1].rotation.x = -walk;
      let sweep = 0;
      const age = entrant.age;
      const contact = index === 0 ? playerStrikeTick : rivalStrikeTick;
      if (entrant.strike) {
        const launch = Math.max(0, Math.min(1, (age - contact + 9) / 9));
        sweep = age < contact ? -.75 + launch * 1.82 : Math.max(0, 1.07 - (age - contact) / 14);
      }
      const sign = entrant.strike === 'right' ? -1 : 1;
      rig.arm.position.set(-.46, entrant.guard ? 1.38 : 1.29, entrant.guard ? .20 : .04);
      rig.arm.rotation.y = entrant.guard ? .14 : sign * sweep * 1.20;
      rig.arm.rotation.x = entrant.strike === 'high' ? sweep * 1.55 : entrant.guard ? -.17 : 0;
      rig.sword.rotation.z = entrant.guard ? -pi * .46 : -.21 + sweep * sign * 1.26;
      rig.sword.rotation.x = entrant.guard ? 0 : .26 + sweep * .24;
    });

    const dropped = entrants.find(entrant => entrant.fall > .53);
    splash.visible = Boolean(dropped);
    if (dropped) {
      splash.position.set(dropped.position.x, waterY + .02, dropped.position.z);
      rippleMeshes.forEach((item, index) => {
        const extent = Math.max(0, dropped.fall - .53 - index * .11);
        item.scale.setScalar(.23 + extent * (2.9 + index * .3));
        item.material.opacity = extent > 0 ? Math.max(0, .85 - extent) : 0;
      });
    }
    const impact = state.impact;
    const impactAge = impact ? state.time - impact.time : 1;
    flash.visible = Boolean(impact && impactAge < .16 && !state.result && !reduced.matches);
    if (impact && flash.visible) {
      flash.position.set(impact.position.x, 1.15, impact.position.z);
      flash.material.color.setHex(impact.kind === 'block' ? 0xb3edff : 0xffde7f);
      flash.scale.setScalar(0.5 + impactAge * 5);
      flash.rotation.y = seconds * 7;
    }
    renderer.render(scene, camera);
  }
  return { render };
}
