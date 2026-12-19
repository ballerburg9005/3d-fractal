# 3D Fractal

**Live demo:** https://ballerburg9005.github.io/3d-fractal/

An interactive, dependency-free browser generator for actual point clouds and indexed 3D meshes, not a ray-marched image. Includes quaternion 4D slice caching, orbit/escape/dimension coloring and Blender-ready GLB.

## Use

Choose one of eight fractals (Mandelbulb, Bulb Julia, Mandelbox, Burning Bulb, Quaternion Julia, Menger sponge, Sierpiński tetrahedron, Vicsek cross) or the reference sphere. **Sample points** displays actual field crossings. **Tessellate mesh** polygonizes the same sampled field. Switch between Points, Surface and Wireframe. Left drag orbits, shift/right drag pans, scroll zooms.

### GPU acceleration (version 4)

**Compute → Auto** prefers WebGPU with a high-performance adapter; **WebGPU** requires a successful GPU build and **CPU** forces the original path. On an RTX 3090 this uses the GPU via browser WebGPU, not the native CUDA API. GPU compute runs in the worker, evaluates all scalar field locations in bounded slabs, and refines crossing edges in parallel with a second compute shader. CPU contour topology, vertex welding, normals, polishing, color measurements and exports remain unchanged. The status below the viewer shows the selected adapter (as reported by the browser), GPU sampling/readback time, or the CPU fallback reason.

The GPU uses 32-bit floating point, so deep chaotic orbits can differ slightly from the CPU double-precision field. GPU mode intentionally samples exhaustively rather than using heuristic empty-block skips. WebGPU requires a supporting browser, driver and secure origin (GitHub Pages is HTTPS). Adapter selection is controlled by the browser/OS; high-performance preference is not a guarantee of a specific GPU. In Auto mode, no adapter, a software adapter, or a GPU failure falls back to the CPU. For fair speed comparisons, disable CPU exterior skips and keep all settings identical.

The recommended Mandelbulb settings are **Distance envelope**, 128³ for interactive work, 256³ or 384³ for fine detail, an envelope of 0.25–0.5 cells, 5 edge refinement steps and 0–2 mesh polish passes. At 512³ a large build can take minutes and significant memory. Increasing iterations alone is not the same as increasing geometric resolution. Try a smaller sampling extent if zooming into a fractal feature around the origin.

### What's different in version 3?

The original marching-tetrahedra implementation always used the same cube body diagonal. It made a directional grid pattern especially visible on thin escape-time sets. The new contourer:
- samples only the 12 **axis-aligned edges** of each cube; no repeated body diagonal;
- uses a face-consistent bilinear asymptotic decider for ambiguous cube faces;
- builds oriented contour loops and triangulates non-triangular loops around local centroids, sharing lattice-edge vertices across cells;
- supports up to **512³** cells with rolling scalar planes rather than a full cubic float array;
- renders actual triangles with smooth normals and optional screen-space ambient occlusion.

Raw point exports contain *only* the field crossings, not triangle-fan centers or polished vertices. Polygon exports contain the complete indexed mesh. Tessellating after point preview deterministically reevaluates the same lattice; it does not retain a massive volume in memory.

### Surface field

**Distance envelope** (default for escape sets) uses a derivative-based exterior distance estimator. A small positive isovalue in units of cell spacing approximates the finite surface a distance-estimated ray marcher would usually reveal. It avoids many numerical spikes from chasing every crossing of a discontinuous escape-time membership field. The distance estimates are approximate rather than mathematically exact signed distances. A zero envelope or **Exact escape boundary** can reveal thinner features, but can also look noisier. With exact escape boundary the cell offset and empty-space optimization are disabled.

Optional **Skip distant empty blocks** evaluates the distance at block centers, then skips samples only when the estimate exceeds a conservative safety margin (three enclosing radii plus two cells). This is a heuristic for fractal DEs, not a provably conservative bound: disable it for exhaustive lattice sampling, especially when testing unusual powers. No variable-resolution transition seams are introduced.

Analytic finite IFS sets retain their implicit fields. The Mandelbox is intentionally clipped to a cube. Bounded alternating mesh polish is optional and does not change connectivity, but can soften detail and does not guarantee freedom from geometric self-intersections.

### Colored fractal geometry

- **Local surface dimension:** an explicitly finite-scale mass/box-density proxy. Count mixed-sign fine cells in two nested spatial neighborhoods (3 and 7 coarse bins across), estimate the log-count/log-scale slope, then interpolate the estimate smoothly at vertices. The palette spans approximate D=1.5–3.0. This is not an exact mathematical pointwise Hausdorff dimension.
- **Orbit trap:** proximity to coordinate planes during the escape orbit, using a log-scaled minimum.
- **Smooth escape bands:** continuous escape iteration count, rendered as repeated bands.
- **Solid:** traditional color swatches.

All three color attributes are computed during meshing, so palette changes don't regenerate geometry. GLB stores RGB as normalized vertex colors; PLY stores RGB bytes for mesh and raw points. OBJ/STL are standard uncolored geometry. Screen-space ambient occlusion changes viewport lighting, not exported geometry.

### Explore 4D

Select **Quaternion Julia**, then choose the W interval, number of slices (9–1,025) and per-slice resolution (48–512³) and press **Precompute 4D slices**. The default interval −1.6 to +1.6 includes empty ends of the chosen quaternion set. Every slice is independently tessellated in a worker. Once complete, drag the W slider or play the cache; it uploads an existing mesh without reevaluating the fractal. All frames are discrete slices, not interpolated between differing topologies. Exports apply to the currently displayed frame. The cache is local to the current browser session, capped by the selected 256 MiB–8 GiB limit (1 GiB default) for retained typed-array data, and can be cleared or canceled. Higher frame counts/resolution cost more time and memory; use 65 at 64³ first. A large GPU does not eliminate system RAM and browser process limits. The cache budget does not count transient arrays, render buffers or browser overhead; high limits can exhaust memory, and the worker stops if the next mesh exceeds the budget.

## Export to Blender

Click **GLB — Blender / glTF** and use Blender's File → Import → glTF 2.0. Vertex colors, mesh and normals are included; Blender's material preview can display the glTF material. Other export buttons:
- OBJ: indexed vertices, triangles and normals.
- STL: binary triangle mesh (dimensionless coordinates; scale for print).
- PLY mesh / point cloud: binary little-endian geometry, plus RGB if using a fractal palette.
- JSON: generator parameters and palette. Version 1 presets migrate to the new field units.

## Local run and development

```sh
git clone https://github.com/ballerburg9005/3d-fractal.git
cd 3d-fractal
python3 -m http.server 8000
# open http://localhost:8000
npm test
```

No dependencies, bundler or server-side computation. WebGL 2 and module workers require a modern browser and HTTP(S) origin. GitHub Pages serves the root of main.

The tests check the original mesher for regression, the new cube contourer for axis-only crossings and winding/topology, sphere volume and symmetry, approximate skip-vs-exhaustive parity for a representative bulb, bounded polishing, all presets, and export structures including vertex colors. Ambiguous cube faces are resolved consistently, but this is not the full MC33 algorithm for interior ambiguity; tiny components below grid spacing can disappear or merge and extreme configurations can self-contact. Inspect and repair exported geometry before manufacturing.

- fractals.js: finite escape/implicit fractal field definitions
- distance.js: distance estimators and orbit measures
- cubes.js: rolling-plane axis-edge contourer
- colors.js: finite-scale dimension and orbit palettes
- gpu.js: WebGPU slab sampling and parallel axis-edge root refinement
- worker.js: mesh generation, optional polish and 4D cache computation
- viewer.js: rasterization, color, screen-space AO and camera
- exporters.js: binary/text geometry
- app.js: application and cache controls
