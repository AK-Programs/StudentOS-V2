# 3D Model Assets & Licenses Attribution Record

All 3D models in `public/models/vehicles/` are stored locally as versioned glTF 2.0 `.glb` project assets for offline/production reliability.

| Asset File | Role | Source | License | Author / Attribution | Local Forward | Notes |
|---|---|---|---|---|---|---|
| `family-sedan-lod1.glb`, `family-sedan-lod2.glb` | Sedan (`sedan`) | `iruizsalinas/tevy` (`tevy.dev/models/family-sedan`) | **CC0 1.0 Universal** | Tevy Project Contributors | `+Z` (Y-up, meters) | `wheel_FL/FR/RL/RR`, `steer_FL/FR`, `steering_wheel`. Meshopt + KTX2; `lod2` on mobile. |
| `hypercar.glb` | Sports (`sports`) | `drcollect/collect-cars` (`models/hypercar.glb`) | **CC BY 4.0** | `drcollect` (`https://github.com/drcollect/collect-cars`) | `+Z` (Y-up, meters) | Attribution: "Hypercar 3D model by drcollect (collect-cars), CC BY 4.0". Draco-compressed. |
| `pickup-truck-lod1.glb`, `pickup-truck-lod2.glb` | Truck (`truck`) | `iruizsalinas/tevy` (`tevy.dev/models/pickup-truck`) | **CC0 1.0 Universal** | Tevy Project Contributors | `+Z` (Y-up, meters) | `wheel_FL/FR/RL/RR`. Meshopt + KTX2; `lod2` on mobile. |
| `electric-gt-lod1.glb`, `electric-gt-lod2.glb` | EV (`ev`) | `iruizsalinas/tevy` (`tevy.dev/models/electric-gt`) | **CC0 1.0 Universal** | Tevy Project Contributors | `+Z` (Y-up, meters) | `wheel_FL/FR/RL/RR`, `steering_wheel`. Meshopt + KTX2; `lod2` on mobile. |
| `diesel-locomotive-lod1.glb`, `diesel-locomotive-lod2.glb` | Locomotive (`train`) | `iruizsalinas/tevy` (`tevy.dev/models/diesel-locomotive`) | **CC0 1.0 Universal** | Tevy Project Contributors | `+Z` (Y-up, meters) | Bogies + `wheelset_1..6`. Meshopt + KTX2; `lod2` on mobile. |
| `passenger-coach-lod1.glb`, `passenger-coach-lod2.glb` | Train Coaches (`train.carriages`) | `iruizsalinas/tevy` (`tevy.dev/models/passenger-coach`) | **CC0 1.0 Universal** | Tevy Project Contributors | `+Z` (Y-up, meters) | Coupled bogie coaches + `wheelset_1..4`. Meshopt + KTX2; `lod2` on mobile. |

## Bundled Local Decoders

- **Draco glTF Decoder** (`public/draco/gltf/`): Copied from `three@0.186.1/examples/jsm/libs/draco/gltf/` (Apache 2.0).
- **Basis Universal / KTX2 Transcoder** (`public/basis/`): Copied from `three@0.186.1/examples/jsm/libs/basis/` (Apache 2.0).
- **Meshopt Decoder**: Imported from `three/examples/jsm/libs/meshopt_decoder.module.js` (MIT).
