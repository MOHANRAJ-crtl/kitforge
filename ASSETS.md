# KITFORGE V2 asset register

The original KITFORGE project supplied the campaign and athlete artwork. The sportswear meshes, UV panels, garment pattern drawings, thumbnail drawings and knit maps in this upgrade were generated specifically for this project. Four featured front packshots use AI-assisted studio imagery based on KITFORGE design references. The other catalogue images are renders of the bundled GLBs. No competitor artwork, models, environment maps or source code are bundled. Installed dependencies retain their own licenses.

## Replacing a garment with a professional cloth asset

The included upper-body meshes are original parametric garments. A cloth-simulated or scanned production garment can be substituted for higher tailoring fidelity. Export a licensed, static glTF 2.0 binary with positions, smooth normals and UV0. Use Y-up, front toward positive Z, and a centred bounding box approximately two scene units tall. Apply transforms before export. Keep front and back lettering upright from their respective camera views. Give each independently printable panel its own non-overlapping 0–1 UV layout. Match the existing direction of the torso UVs using a numbered checker before adding print artwork.

| Model family | Editable regions and construction |
| --- | --- |
| jersey, polo, long, sleeveless | Front, back, collar, sleeves and cuffs where present. Construction can select short, long or sleeveless cuts with crew, V, polo or mandarin necks. |
| hoodie | Printed front/back, sleeves, cuffs, collar and fixed hood. |
| shorts, trousers | Front/back panels and waistband. |
| kit, cricket-kit, tracksuit | Top and bottom components stored in one GLB. Lower-body meshes use the prefix “bottom ”. |

Replace the corresponding file in public/models. The construction variants use cut-neck.glb, for example short-v.glb. Preserve mesh names “front”, “back”, “collar”, “left sleeve”, “right sleeve”, “cuff” and “hood” where supported. The loader attaches the panel material by mesh name. Logo positions and type are stored relative to each panel UV. Standard front and back images share the same generated pattern function as the thumbnail picker. Normal and roughness tiles are in public/art/fabric. For supplied professional assets, use 2K UV/checker and texture sources, tileable tangent-space knit normals and non-metallic roughness. Render product imagery after replacing geometry, then check collar, armhole, waist and print seams in all camera views.

The current material uses a dynamic base-colour canvas and repeating knit normal and roughness textures. Lighting uses a hemisphere plus key and rim lights. The catalogue captures and the interactive studio use the same default garment, colours and panel design. Featured photographic interpretations can differ in drape, stitching and shadows. After changing catalogue defaults, the matching model renders are used for other colour variants.

Four sport-specific presets supply a V-neck jersey, football V-neck, fitted cycling jersey with dropped back hem, and running singlet. The machine-readable public/models/library.json lists every bundled mesh and its regions. The twelve interchangeable neckline and sleeve combinations are additional to the fourteen catalogue families.

Admins can select available families and presets in the dashboard. The Patterns tab can publish or replace image tiles and preview thumbnails under the existing categories, optionally restricted to a garment family. Selected artwork is embedded in saved configurations. Adding geometry files and editing master UV layouts are source-level operations. The models use static drape, with fixed garment sizing and no dynamic cloth simulation. Fine tailoring, fit grading, fully simulated lighting and manufacturing-ready panel accuracy require specialist apparel assets. The included sleeve choices cover length and cut, with fixed seam construction per mesh.

## V3 asset changes

The homepage campaign cover is AI-generated artwork created for KitForge. The Atlas turntable uses frames rendered from the supplied polo mesh. Design thumbnails use the garment family shown in the studio. Connected trouser geometry uses a continuous upper section and a shared front/back artwork layout across both legs. The mesh generator supplies the fabric surface details. The studio uses procedural textile rendering. A scanned fabric or supplier print-proof library is still a production handoff item.

The public Spized football collection and configurator informed the light workspace, garment framing and visual design browsing. KitForge uses its own garment files, graphics, thumbnails and interface. Reference pages: https://www.spized.com/en/custom-football-kit and https://www.spized.com/en/configurator .

For V3 the catalogue selects the shared GLB renders for all garment cards and colour variants. The four V2 photographic studies remain available in public/art/packshots as source artwork.


## V1.2.1 homepage photography and renders

New photographs were downloaded locally and exported as responsive 640/1280 WebP variants. They are editorial sports imagery. The interactive kit preview and inspection crops are rendered from the approved jersey GLB and existing Studio templates.

| Local asset | Photographer and original | License |
| --- | --- | --- |
| `public/art/forge/football-*.webp` | [Franco Monsalvo, football training](https://www.pexels.com/photo/football-player-kicking-ball-on-field-30612730/) | [Pexels License](https://www.pexels.com/license/) |
| `public/art/forge/volleyball-*.webp` | [Pavel Danilyuk, indoor volleyball](https://www.pexels.com/photo/volleyball-player-in-black-shirt-spiking-a-ball-6203501/) | [Pexels License](https://www.pexels.com/license/) |
| `public/art/forge/team-*.webp` | [Ollie Craig, rugby team huddle](https://www.pexels.com/photo/rugby-team-huddle-on-training-field-outdoors-34085835/) | [Pexels License](https://www.pexels.com/license/) |

Cricket, basketball, badminton, tennis, field hockey, and kabaddi draw on the original project-supplied athlete library. The homepage uses a tighter editorial crop of the supplied kabaddi image. The existing campaign video and poster remain unmodified.
