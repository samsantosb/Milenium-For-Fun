import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
export function display(root) {
  let r;
  try {
    r = new T.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return;
  }
  const s = new T.Scene(),
    c = new T.PerspectiveCamera(34, 1, 0.1, 100),
    fan = new T.Group();
  root.append(r.domElement);
  s.add(fan);
  c.position.z = 10;
  r.setPixelRatio(Math.min(devicePixelRatio, 2));
  let tex = new T.TextureLoader().load("/cards.webp", () => {
    for (let j = -1; j <= 1; j++) {
      let map = tex.clone();
      map.colorSpace = T.SRGBColorSpace;
      map.repeat.set(0.3, 0.31);
      map.offset.set([0.35, 0.017, 0.683][j + 1], 0.676);
      map.needsUpdate = true;
      let group = new T.Group(),
        edge = new T.MeshBasicMaterial({ color: 0xeec873 });
      group.add(
        new T.Mesh(new RoundedBoxGeometry(2.53, 3.62, 0.09, 4, 0.075), edge),
      );
      for (let [w, h, z, m] of [
        [2.44, 3.53, 0.05, new T.MeshBasicMaterial({ color: 0x100f17 })],
        [2.29, 3.34, 0.06, new T.MeshBasicMaterial({ map })],
      ]) {
        let q = new T.Mesh(new T.PlaneGeometry(w, h), m);
        q.position.z = z;
        group.add(q);
      }
      group.position.set(
        j * 1.78,
        -Math.abs(j) * 0.35,
        0.7 - Math.abs(j) * 0.6,
      );
      group.rotation.z = -j * 0.31;
      fan.add(group);
    }
    root.style.background = "none";
  });
  let stars = new T.BufferGeometry();
  stars.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 1800 }, () => Math.random() * 15 - 7.5),
      3,
    ),
  );
  let dust = new T.Points(
    stars,
    new T.PointsMaterial({ color: 0xffdc8f, size: 0.021 }),
  );
  s.add(dust);
  let x = 0,
    y = 0;
  root.onpointermove = (e) => {
    let b = root.getBoundingClientRect();
    x = (e.clientX - b.left) / b.width - 0.5;
    y = (e.clientY - b.top) / b.height - 0.5;
  };
  root.onpointerleave = () => (x = y = 0);
  let ro = new ResizeObserver(() => {
    let w = root.clientWidth,
      h = root.clientHeight;
    if (!h) return;
    c.aspect = w / h;
    c.position.z = Math.max(9, 13 / c.aspect);
    c.updateProjectionMatrix();
    r.setSize(w, h);
  });
  ro.observe(root);
  r.setAnimationLoop((t) => {
    if (!root.isConnected) {
      ro.disconnect();
      r.setAnimationLoop(null);
      s.traverse((q) => {
        q.geometry?.dispose();
        q.material?.map?.dispose();
        q.material?.dispose();
      });
      r.dispose();
      return;
    }
    fan.rotation.y += (x * 0.6 - fan.rotation.y) * 0.07;
    fan.rotation.x += (y * 0.4 - fan.rotation.x) * 0.07;
    fan.position.y = Math.sin(t * 0.0015) * 0.105;
    dust.rotation.z = t * 0.00003;
    r.render(s, c);
  });
}
