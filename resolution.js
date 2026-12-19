// Multiply the linear resolution, not merely the number of cells or triangles.
export const MAX_BASE_GRID=512;
export const MAX_MESH_GRID=MAX_BASE_GRID*10;
export const GRID_MULTIPLIERS=[1,2,4,10];
export function boostedResolution(base,multiplier){
  if(!Number.isInteger(base)||base<32||base>MAX_BASE_GRID||!GRID_MULTIPLIERS.includes(multiplier))throw Error('Invalid grid multiplier or base resolution.');
  return base*multiplier;
}
// Bound the density/color volume at the old 512-grid size, while still
// counting every active high-resolution contour cell. Keep color scales
// approximately fixed in world space instead of allocating cubic gigabytes.
export function densityCellSize(n){return 4*Math.max(1,Math.ceil(n/MAX_BASE_GRID));}
