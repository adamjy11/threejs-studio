export function disposeMaterial(material) {
  if (!material) return;
  for (const value of Object.values(material)) {
    if (value && value.isTexture) {
      value.dispose();
    }
  }
  material.dispose();
}

export function disposeObject3D(root) {
  if (!root) return;
  const geometries = new Set();
  const materials = new Set();

  root.traverse((obj) => {
    if (obj.geometry) geometries.add(obj.geometry);
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) materials.add(m);
      } else {
        materials.add(obj.material);
      }
    }
    if (typeof obj.dispose === 'function' && obj !== root) {
      obj.dispose();
    }
  });

  for (const g of geometries) g.dispose();
  for (const m of materials) disposeMaterial(m);
}
