# Optional Graphics Packs

Drop a directory named after its pack ID here before building. For `ice`, place
`manifest.json` and the sheets under `ice/`. In Settings, enter `ice` in Pack ID
and choose Load static pack. No file is fetched for the default artwork. The
imported version stays local until you load a replacement or reset it.

Settings also accepts one ZIP containing a single manifest and its relative
files, or a selection of the manifest plus PNG/WebP files. The template download
provides a working example and separate guide images with crosshairs. Export
the four track frames in one horizontal row, left to right. In Hangar, select a
tank or open the shell and landscape preview to check other slots.

## Schema version 1

Use the following minimal manifest to replace one hull.

```json
{
  "schemaVersion": 1,
  "packId": "ice",
  "name": "Ice",
  "author": "Local artist",
  "scale": 0.219,
  "chassis": {
    "kavir": {
      "hull": {
        "sheet": "hull.png", "x": 0, "y": 0, "w": 256, "h": 160,
        "pivotX": 137, "pivotY": 66
      }
    }
  }
}
```

All slots are optional. Offsets and pivots use source pixels. The scale defaults
to 0.219. Use relative sheet names, with no external URLs or parent paths.

| Slot | Fields |
| --- | --- |
| `chassis.<id>.hull` | Sprite as in the example |
| `chassis.<id>.barrel` | Sprite plus `muzzlePx`, the absolute horizontal muzzle coordinate. Use 178 with a (32, 32) pivot on a 192 × 64 source. The renderer aligns the muzzle to 32 world units. |
| `chassis.<id>.tracks` | Strip with `sheet, x, y, frameW, frameH, frames, fps, pivotX, pivotY`. Use 4 frames at 12 fps. |
| `projectiles.<weaponId>` or `projectiles.<family>` | Sprite. A weapon override has priority over its family. |
| `explosions` | Horizontal strip, 1–64 frames, up to 120 fps |
| `skyBackdrop.<mapId>`, `terrainTexture` | Rectangle with `sheet, x, y, w, h`. The sky fills the field. The terrain rectangle tiles. |

The importer limits local archives and extracted files to 32 MiB and the
manifest to 256 KiB. Each image is limited to 8192 pixels per side with a
24 megapixel total budget. Missing, unreadable or out-of-bounds slots use
the built-in art. Invalid manifests leave the current pack in place. These
files never supply collision geometry or other game parameters.
