# 3D Fractal

**Live demo:** https://ballerburg9005.github.io/3d-fractal/

An interactive, dependency-free browser generator for actual point clouds and indexed 3D meshes, not a ray-marched image. Includes quaternion 4D slice caching, orbit/escape/dimension coloring and Blender-ready GLB.

## Use

Choose a fractal from the grouped menu: five escape-time sets, the twenty-three 3D-printing, surface and sculptural models below, three classic geometric sets, or the reference sphere. **Generate points** displays actual field crossings. **Tessellate mesh** polygonizes the same sampled field. The **2×, 4×, 10×** shortcuts tessellate once at that multiple of the base grid resolution per axis without changing the saved grid (128³ → 256³, 512³, 1280³). Builds at 1024³ or more ask for confirmation because 10× linear resolution means 1000× as many cells. Actual limits depend on browser RAM, GPU slab size, and the geometry budget. Meshes at 512³ and above automatically use compact polygon triangulation where a safe cell-local diagonal is possible; this preserves the axis-edge samples and avoids many centroid vertices. The Advanced settings geometry budget can be increased from roughly 16M to 33M or 50M faces on high-RAM systems. If the geometry budget is reached, single builds automatically retry at a smaller actual grid and report the requested/completed values rather than returning a truncated surface. Both generation buttons (and Precompute 4D when Quaternion Julia is selected) stay in the sticky top toolbar while settings scroll. Grid resolution is shared across presets and remembered locally, with infrequently used field/refinement/compute controls collapsed at the bottom. Switch between Points, Surface and Wireframe. Left drag orbits, shift/right drag pans, scroll zooms.

### 3D-printing collection (version 6)

Six additional adjustable solid fields, with print-oriented defaults:

- Sphereflake sculpture – rounded recursive spherical lobes, overlapping connections and a flat round pedestal.
- Fractal coral tree – 3D branching rounded limbs on a flat base, with adjustable branch thickness.
- Fractal gyroid block – multiscale periodic labyrinth with a solid base and adjustable solid fraction.
- Recursive cube cage – nested cubes with connected rounded struts and a trimmed flat bottom.
- Twisted fractal rosette – solid tower with multiscale fluting, twist control, and a broad flat foot.
- Octahedral fractal crystal – six-copy octahedral IFS with adjustable contact thickness and a flattened bottom point.

Surface fractals & functional prints (all are finite volumes, not point clouds or raytraced images):

- **Fractal tree-bark pedestal** — multiscale cylindrical bark with root flare, flat foot and top platform.
- **Forked tree platform** — three sweeping limbs fork into finer supports under a circular plate.
- **Fractal bark vessel** — hollow cylindrical bark relief with a solid bottom.
- **Koch-fold spiral vase** — angular recursive folds mapped around a smooth open vessel.
- **Fractal shell bowl** — radial scalloped relief, opening and solid base.
- **Brain coral fractal sphere** — multiscale periodic ridges on a sphere, without a UV seam.
- **Recursive dragon egg** — hierarchical overlapping scale relief on a tapered sphere.
- **Fractal woven toroid** — braided periodic relief in both toroidal angles.
- **Sierpiński lace torus** — hollow ring with a hierarchy of doubly periodic carpet apertures.
- **Hilbert labyrinth coaster** — authentic recursively ordered space-filling curve raised on a plate.

These are printable-geometry starting points, not load-rated stands, sealed food/liquid containers, or certified electrical/lighting components. Scale and inspect supports, wall thickness and stability for your use.

Sculptural collection:

- Icosahedral fractal bloom — twelve golden-ratio directions in a recursive overlapping cluster.
- Recursive perforated geode — shrinking golden-ratio spherical cavities.
- Menger temple pyramid — nested cubic tunnels and a flat plinth.
- Fractal Schwarz labyrinth orb — spherical multiscale periodic sheets.
- Recursive Gothic lantern — eightfold fluted wall with nested pointed arches.
- Logarithmic fractal nautilus — continuous expanding whorls with hierarchical ribs.
- Fractal trefoil sculpture — continuous torus knot with harmonic relief.

The top **Optimize for 3D print** button rebuilds the current fractal using the STL size and feature-width inputs (default 100 mm / 0.4 mm). It chooses a practical grid, uses an approximate positive distance offset, estimates a shallow flat base cut, uses compact triangulation and a 2M-face budget, removes only tiny disconnected shells, and audits edge incidence and winding. The result is a separate optimized geometry; the saved base grid and fractal controls remain unchanged. This is not a guaranteed minimum-wall, support-free or self-intersection-free certification: examine your slicer preview before printing.

All use the same axis-edge tessellation and CPU/WebGPU/WebGL field equations. Default configurations are checked for closed consistent winding and connected mesh components at 64³ and 128³. Higher recursion, thin parts or coarse grids may create small separate shells or lose features; check the slicer preview and increase thickness/resolution as needed. Support requirements vary by model and printer.

### GPU acceleration (version 5)

**Compute → Auto** tries WebGPU first, then WebGL 2 float-texture computation, then the CPU. **WebGL 2 compute** requires the shader-based fallback; **WebGPU** requires WebGPU; **CPU** forces the original path. The viewport header reports the backend actually used. The timing panel identifies the graphics adapter (if disclosed), initialization, field sampling/readback, CPU contour construction, mesh polish and coloring. It also reports the reason for any fallback.

When Chromium cannot obtain a WebGPU adapter or Firefox does not expose WebGPU, WebGL 2 can nevertheless run the numerical field and edge-refinement shaders in a worker, using a floating-point framebuffer. This is GPGPU computation, not ray tracing, and uses the same real triangle mesh pipeline. WebGL also accelerates orbit and escape color attributes on the final vertices. Both GPU backends keep CPU contour topology, vertex welding, normals, polish, local dimension and export. CPU sampling/contouring is distributed across logical CPU cores minus two (with smaller-grid and transient-RAM limits); GPU sampling uses a single context and dispatches bounded slabs to the same CPU worker pool. Shared integer grid edges weld slab seams exactly. The timing panel reports active workers and overlapping GPU/contour pipeline wall time. Some browsers do not provide the required floating-point render target extension or a worker WebGL context; Auto falls back to CPU if either GPU path fails. Known software renderers are skipped in Auto.

GPU shaders use 32-bit floats whereas CPU sampling uses JavaScript double precision, so deep chaotic orbits can differ slightly. GPU modes sample exhaustively rather than using the heuristic empty-block skip. Adapter selection is controlled by the browser and OS, not the page. In Chromium, inspect chrome://gpu; in Firefox, inspect about:support (Graphics) for hardware renderer information if the reported renderer is not the RTX 3090. Compare the same settings, disabling CPU exterior skips for an exhaustive comparison.

The recommended Mandelbulb settings are **Distance envelope**, 128³ for interactive work, 256³ or 384³ for fine detail, an envelope of 0.25–0.5 cells, 5 edge refinement steps and 0–2 mesh polish passes. At 512³ a large build can take minutes and significant memory. Increasing iterations alone is not the same as increasing geometric resolution. Try a smaller sampling extent if zooming into a fractal feature around the origin.

### What's different in version 3?

The original marching-tetrahedra implementation always used the same cube body diagonal. It made a directional grid pattern especially visible on thin escape-time sets. The new contourer:
- samples only the 12 **axis-aligned edges** of each cube; no repeated body diagonal;
- uses a face-consistent bilinear asymptotic decider for ambiguous cube faces;
- builds oriented contour loops and triangulates non-triangular loops around local centroids, sharing lattice-edge vertices across cells;
- supports the 512³ base grid and boosted meshes up to **5120³** in principle, with rolling scalar planes rather than a full cubic float array; the density-color table is bounded at the old 512³-grid size, and high-resolution jobs may exceed device or geometry budgets;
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

Select **Quaternion Julia**, then choose the W interval, number of slices (9–1,025) and per-slice resolution (defaults to the shared grid; optional 48–512³ override) and press **Precompute 4D slices**. The default interval −1.6 to +1.6 includes empty ends of the chosen quaternion set. Every slice is independently tessellated in a worker. Once complete, drag the W slider or play the cache; it uploads an existing mesh without reevaluating the fractal. All frames are discrete slices, not interpolated between differing topologies. Exports apply to the currently displayed frame. The cache is local to the current browser session, capped by the selected 256 MiB–8 GiB limit (8 GiB default) for retained typed-array data, and can be cleared or canceled. Higher frame counts/resolution cost more time and memory; use 65 at 64³ for a small initial test. A large GPU does not eliminate system RAM and browser process limits. The cache budget does not count transient arrays, render buffers or browser overhead; high limits can exhaust memory, and the worker stops if the next mesh exceeds the budget, retaining all completed slices.

## Export to Blender

Click **GLB — Blender / glTF** and use Blender's File → Import → glTF 2.0. Vertex colors, mesh and normals are included; Blender's material preview can display the glTF material. Other export buttons:
- OBJ: indexed vertices, triangles and normals.
- STL: binary triangle mesh, scaled to the selected longest-side size (100 mm by default), rotated from viewer Y-up to slicer Z-up and placed at Z=0. STL has no inherent unit metadata; slicers normally interpret these coordinates as millimeters. GLB, OBJ and PLY retain their original coordinates.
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
- webgl-compute.js: WebGL 2 float framebuffer sampling, parallel root refinement and orbit attributes
- worker.js: mesh generation, optional polish and 4D cache computation
- viewer.js: rasterization, color, screen-space AO and camera
- exporters.js: binary/text geometry
- app.js: application and cache controls

## Separate 4D geometry experiment

The standalone, unlisted tesseract page is `tesseract.html` (public GitHub Pages URL, no navigation link and marked noindex). It uses exact intersections of the 32 edges of a rotated hypercube with W = slice, reconstructs convex polygon faces from its eight original cube cells, and renders the 3D section alongside a 4D-perspective wireframe. It is independent of the fractal sampling and mesh pipeline, and does not require precomputation or WebGPU.
