import registry from '../../assets/registry.json';
// Registry asset id -> public file path (single source of truth).
export const assetFile = (id: string): string => {
  const a = (registry as {assets: {id: string; file: string}[]}).assets.find((x) => x.id === id);
  if (!a) throw new Error(`asset ${id} not in registry`);
  return a.file.replace(/^public\//, '');
};
