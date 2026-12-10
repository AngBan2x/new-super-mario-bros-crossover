import unittest
from scripts.extract_smbc_assets import validate_sprite_manifest

def valid_data():
    sprites = {
        "Parent": {
            "totalFrames": 1,
            "labels": {"idle": 1},
            "frames": [{
                "frame": 1,
                "layers": [{
                    "bmpCid": 10, "uv": [1, 2, 3, 4],
                    "x": 0.0, "y": 0.0, "scaleX": 1.0, "scaleY": 1.0, "rotation": 0.0,
                }],
                "subClips": [{
                    "clip": "Child", "x": 0.0, "y": 0.0,
                    "scaleX": 1.0, "scaleY": 1.0, "rotation": 0.0,
                }],
                "hRect": [-1, -2, 3, 4],
            }],
        },
        "Child": {"totalFrames": 1, "labels": {}, "frames": [{"frame": 1}]},
    }
    assets = {"spritesheetsByCid": {"10": {"width": 16, "height": 16}}}
    return sprites, assets

class SpriteManifestValidationTests(unittest.TestCase):
    def test_accepts_valid_timeline_references(self):
        sprites, assets = valid_data()
        self.assertEqual(validate_sprite_manifest(sprites, assets), [])

    def test_rejects_non_sequential_frames(self):
        sprites, assets = valid_data()
        sprites["Parent"]["frames"][0]["frame"] = 2
        self.assertTrue(any("sequential" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_labels_outside_clip(self):
        sprites, assets = valid_data()
        sprites["Parent"]["labels"]["missing"] = 2
        self.assertTrue(any("label" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_missing_bitmap_sheet(self):
        sprites, assets = valid_data()
        sprites["Parent"]["frames"][0]["layers"][0]["bmpCid"] = 999
        self.assertTrue(any("missing bitmap CID" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_missing_subclip(self):
        sprites, assets = valid_data()
        sprites["Parent"]["frames"][0]["subClips"][0]["clip"] = "Absent"
        self.assertTrue(any("missing subClip" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_non_finite_layer_transform(self):
        sprites, assets = valid_data()
        sprites["Parent"]["frames"][0]["layers"][0]["x"] = float("nan")
        self.assertTrue(any("layer x" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_recursive_subclip_cycle(self):
        sprites, assets = valid_data()
        sprites["Child"]["frames"][0]["subClips"] = [{
            "clip": "Parent", "x": 0.0, "y": 0.0,
            "scaleX": 1.0, "scaleY": 1.0, "rotation": 0.0,
        }]
        self.assertTrue(any("cyclic subClip" in e for e in validate_sprite_manifest(sprites, assets)))

    def test_rejects_invalid_collision_rect(self):
        sprites, assets = valid_data()
        sprites["Parent"]["frames"][0]["hRect"] = [0, 0, -1, 4]
        self.assertTrue(any("hRect" in e for e in validate_sprite_manifest(sprites, assets)))

if __name__ == "__main__":
    unittest.main()
