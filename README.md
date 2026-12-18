# 3D Fractal

An interactive, dependency-free 3D fractal generator, point-cloud viewer and mesh tessellator. The browser calculates actual geometry instead of ray marching a shader.

**Demo:** https://ballerburg9005.github.io/3d-fractal/

## Getting started

Open the demo in a modern browser with WebGL 2. Choose a fractal, adjust its power, iteration count and lattice resolution, and click **Sample points** to make a surface point cloud. **Tessellate mesh** turns the sampled field into an indexed surface with smooth vertex normals. Switch between Points, Surface and Wireframe; use left drag to orbit, shift/right drag to pan, scroll to zoom, and the fit button to reset the camera.

Everything runs client-side, with sampling and tessellation offloaded to a dedicated Web Worker. No build step, dependencies, external assets, API or server-side computation.

To run locally:

```sh
git clone https://github.com/ballerburg9005/3d-fractal.git
cd 3d-fractal
python3 -m http.server 8000
```

Open http://localhost:8000. Use a local HTTP server rather than opening index.html directly with file://, because browser module workers require a valid origin.

## Fractals

| Type | Method |
| --- | --- |
| Mandelbulb | Spherical polar power map |
| Bulb Julia | Fixed-constant spherical power Julia set |
| Burning Bulb | Absolute-coordinate 3D Burning Ship-inspired variant |
| Mandelbox | Box and sphere folding with configurable scale and clip bounds |
| Quaternion Julia | 3D slice of a 4D quadratic Julia set |
| Menger sponge | Recursive cross-shaped subtraction |
| Sierpiński tetrahedron | Tetrahedral iterated function system |
| Vicsek cross | Seven-copy 3D cross IFS |
| Sphere | Analytic reference surface for testing |

Depth, power, and map-specific parameters are adjustable. Surface offset shifts the sampled isovalue; it is an approximate field offset, not necessarily a uniform geometric distance (especially for escape-time fractals). The finite Julia constant and slice controls are intentionally compact rather than exposing every possible coefficient.

## Mesh generation

1. Sample a scalar field on a regular `(N+1)^3` point lattice. Negative samples mean solid; positive samples mean exterior. Escape-time sets use a finite iteration/bailout classification; finite IFS sets use implicit fields.
2. Split every mixed-sign cell into six conforming tetrahedra. Locate sign changes on their edges. Optional bisection re-evaluates the original field along each edge for better placement (especially across escape discontinuities).
3. Cache each crossing using its pair of global point IDs. Point mode displays precisely these boundary points, without constructing any faces.
4. Tessellate each tetrahedron by the sign pattern, reusing cached crossing vertices. Set outward winding and calculate area-weighted vertex normals.
5. Optionally apply bounded Taubin-style mesh polishing to reduce sampling artifacts while retaining the original crossing points for point rendering and PLY export. Set Mesh polish to 0 for the original unmodified positions and sharper corners.
6. Rasterize the indexed triangles using WebGL 2. The rendered mesh positions and indices are sent to the polygon export functions; point-cloud exports retain the raw crossings.

A conforming decomposition avoids mismatched diagonals between cells and allows actual tunnels and disconnected components. Unlike nearest-neighbor triangulation on a scattered XYZ cloud, it retains spatial connectivity from the original sampled field. Arbitrary unordered imported point sets are not supported by this first version.

## Export to Blender

Click **GLB — Blender / glTF** (binary glTF 2.0, with mesh, normals and viewport-selected material). In Blender choose **File → Import → glTF 2.0** and open the downloaded file.

- **OBJ**: indexed vertices, faces and normals. Use File → Import → Wavefront (.obj).
- **STL**: binary triangle mesh for slicers and CAD workflows. Units are the fractal's dimensionless coordinates; rescale for a physical print.
- **PLY polygon mesh**: binary little-endian vertices, normals and faces.
- **PLY point cloud**: binary little-endian positions, no faces.
- **JSON**: reproducible generator parameters, importable in this app.

Exports are based on the last completed generation, not pending slider changes. Tessellate before downloading a polygon-based format.

## Resolution and limitations

A mathematical fractal has detail at arbitrary scales; a finite mesh cannot. Mesh polish is an approximation; it can soften fine features and does not guarantee geometric intersection-free triangles. A fine grid and more edge refinement can improve the surface, but thin features below grid spacing can disappear or fuse. Iterations change the finite approximation and do not automatically increase mesh resolution. A high grid resolution has cubic sampling cost and can use substantial memory. Generation can be canceled.

For a closed mesh, leave a margin of empty space around the solid. The UI warns when solid samples reach the volume boundary. The Mandelbox is intentionally clipped. Open or pinched features, self-contact configurations, and pathological parameter choices still require mesh inspection/repair before manufacturing. This is a uniform-grid mesher, not an adaptive octree or decimator.

## Development

```sh
npm test
```

Uses Node's built-in test runner (no npm install). Tests cover all default fields, mesh topology and winding, sphere volume/normals, exact point/mesh vertex equality, clipping detection, and export file structures.

- `fractals.js`: scalar field functions and presets
- `mesher.js`: lattice sampling and isosurface extraction
- `worker.js`: asynchronous generation with lattice reuse
- `viewer.js`: WebGL 2 rasterization and camera
- `exporters.js`: binary and text mesh exporters
- `app.js`: controls and application state

For GitHub Pages, publish the default branch from the repository root. No workflow or bundler is required.
