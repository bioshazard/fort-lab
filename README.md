# Fort Lab

[Open the builder](https://bios.dev/fort-lab/) · [New tunnel maze](https://bios.dev/fort-lab/#maze) · [Offline HTML](https://github.com/bioshazard/fort-lab/releases/download/v0.2.0/fort-lab.html)

An independent Three.js construction sandbox sized for one Superspace Family Bundle. Try the starter cabin, randomize a new design or start with an empty floor under **Designs**. All six shapes share their geometry across nine trim colors.

## Tunnel mazes

Use **Maze** to build a tunnel with the full set. **Randomize** keeps the selected layout. **Forts** returns to full-kit fort generation. All of these changes support Undo.

- **Hex + square** combines a square grid with an elongated hexagonal section. Four trapezoids and six triangles tile its flat roof. Use **Lift roof**, tap a colored square or press A or B, then **Lower roof** for the next run. The two squares pivot 60° on fixed vertical edges in the hex section.
- **Square** uses a 4 × 4 grid, two 90° gates and a raised corner roof. It opens with the roof lifted.
- The floor plan and dotted route follow the current walls. **Hide path** conceals the solution. The length is an estimate along cell centers between the openings.
- Each gate setting keeps one path between the entrance and exit. All four settings give distinct routes. Saving or sharing a maze preserves its layout, seed and gate settings. **Edit panels** converts the full design to ordinary editable panels.

## Build

- Select a panel from the tray, then click or tap a **+** to connect it. Dragging the panel onto the joint also works. On an empty floor, place the first panel on the grid.
- The orange line indicates the hinge. **T** cycles attachment spans. Fold with **R** and **F**. The default step is 45°. The bottom toolbar also offers 15°, 30°, 60° and 90°.
- **Align** (**C**) searches for an exact second seam around the active hinge. Use this to close angled roofs. A fold moves one panel, so check other connections after editing.
- Use **M** to reattach a panel or **Delete** to return it. Change the selected trim, or apply a single trim to the whole kit.
- Drag to orbit, right-drag to pan, and pinch or scroll to zoom. Tap an axis for an elevation or plan view. **Space** fits the design. **Esc** cancels placement.
- The magnet in the bottom toolbar checks dimensions, isolated sections, ground contact and shared seams. Measurements are along the world axes.
- The current design autosaves locally. Save and open JSON files under **Designs**. A share link carries the design in its URL fragment. Opening it replaces the current design, which you can immediately restore with Undo.

## Geometry and evidence

The [Family Bundle listing](https://www.getsuperspace.com/products/the-family-bundle) specifies 10 solid squares, two window squares, six triangles, four trapezoids, seven solid rectangles and two door rectangles. The [manufacturer FAQ](https://www.getsuperspace.com/pages/faqs) gives nominal 500 and 1000 mm sides and approximately 12 mm maximum thickness. The [design team's description](https://designawards.core77.com/sports-recreation/112804/SUPERSPACE) describes self-aligning rotating magnets in molded connectors and stitched PET felt. Product photographs informed the opening proportions, tape and molded corners. Those dimensions and trim colors are estimates.

One scene unit is 500 mm. The equilateral triangle and the symmetric trapezoid have an altitude of √3 / 2 units. Long sides expose two independent unit spans. This is a geometric interpretation of the joints. We use shared span endpoints in either direction and allow multiple panels at a seam. Exact magnet locations, clearance, holding force, balance and structural stability have not been measured or simulated.

Local frames align the two unit spans and a quaternion folds the new panel about their common axis. The alignment search compares vertices with equal axial coordinates and radii about that hinge, then tests the resulting angles for additional coincident spans. A separating-axis test on thin convex panels rejects intersecting final poses, treating openings as solid and allowing seam clearance. It does not check the entire swept motion.

**Randomize** uses all 31 panels. The fort solver chooses a cabin, tower or clubhouse, reserves roof and floor panels, and fits the remaining pieces to the walls by backtracking. The maze solvers carve spanning trees, search for pairs of pivots and check the four resulting routes, panel collisions and edge connections. Search has a fixed budget and a known valid fallback seed. Route checks describe the idealized digital layout. They do not establish clearance for a person or certify physical builds.

## Development

Use Node.js 22 and npm.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:browser
```

The build produces a standalone HTML document with inline scripts, styles and fonts. The browser test uses Chrome at /usr/bin/google-chrome or the executable specified by CHROME. Set LIVE=1 to test the published site.

After committing changes, run `npm run deploy:pages` to test, build and push the artifact to the gh-pages branch. GitHub's built-in Pages workflow publishes that branch. The public site uses no server-side storage.
