// Aplica animações do pacote "mixamo" num personagem rigado no Mixamo (mesmos nomes de ossos)
import * as THREE from 'three';
export function preparaRetarget(modelo) {
  modelo.updateMatrixWorld(true);
  let hips = null; modelo.traverse(o => { if (o.isBone && /Hips$/.test(o.name)) hips = o; });
  const pai = hips.parent;
  const qPai = new THREE.Quaternion(), sPai = new THREE.Vector3(), pPai = new THREE.Vector3();
  pai.matrixWorld.decompose(pPai, qPai, sPai);
  const qPaiInv = qPai.clone().invert();
  const hipsW = new THREE.Vector3(); hips.getWorldPosition(hipsW);
  const raizY = new THREE.Box3().setFromObject(modelo).min.y;
  const ossos = new Set(); modelo.traverse(o => { if (o.isBone) ossos.add(o.name); });
  return { hips, qPaiInv, escalaPai: sPai.x, alturaHips: hipsW.y - raizY, ossos, hipsNome: hips.name };
}
export function converteClipe(clip, rt, { noLugar = true } = {}) {
  const tracks = [];
  let y0 = null;
  for (const tr of clip.tracks) { const [no0, prop] = tr.name.split('.'); const no = no0.replace(/_\d+$/, ''); if (/Hips$/.test(no) && prop === 'position') y0 = tr.values[1]; }
  const k = y0 ? rt.alturaHips / y0 : 1;
  const q = new THREE.Quaternion(), v = new THREE.Vector3();
  for (const tr of clip.tracks) {
    // num arquivo com várias animações o carregador renomeia os ossos repetidos (mixamorigHips_3): tira o sufixo
    const [no0, prop] = tr.name.split('.'); const no = no0.replace(/_\d+$/, '');
    const nome = rt.ossos.has(no) ? no : [...rt.ossos].find(n => n.replace(/[^a-z0-9]/gi, '') === no.replace(/[^a-z0-9]/gi, ''));
    if (!nome) continue;
    const ehHips = nome === rt.hipsNome;
    if (prop === 'quaternion') {
      const t = tr.clone(); t.name = nome + '.quaternion';
      if (ehHips) for (let i = 0; i < t.values.length; i += 4) { q.fromArray(t.values, i); q.premultiply(rt.qPaiInv); q.toArray(t.values, i); }
      tracks.push(t);
    } else if (prop === 'position' && ehHips) {
      const t = tr.clone(); t.name = nome + '.position';
      const x0 = tr.values[0], z0 = tr.values[2];
      for (let i = 0; i < t.values.length; i += 3) {
        v.set(noLugar ? x0 : t.values[i], t.values[i + 1], noLugar ? z0 : t.values[i + 2]).multiplyScalar(k / rt.escalaPai).applyQuaternion(rt.qPaiInv);
        v.toArray(t.values, i);
      }
      tracks.push(t);
    }
  }
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
