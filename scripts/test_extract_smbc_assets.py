import struct
import unittest
from scripts.extract_smbc_assets import (
    get_display_obj_local_bounds,
    parse_place_object3,
    placed_character_id,
    validate_sprite_manifest,
    decode_swf_adpcm,
)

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

class PlaceObject3BoundsTests(unittest.TestCase):
    def test_parses_character_reference_and_depth(self):
        body = bytes([0x02, 0x00]) + struct.pack("<HH", 3, 42)
        flags, depth, character_id, matrix, name = parse_place_object3(body)
        self.assertEqual((flags, depth, character_id, matrix, name), (0x02, 3, 42, None, None))

    def test_extracts_character_id_from_both_placement_tags(self):
        self.assertEqual(placed_character_id(26, bytes([0x02]) + struct.pack("<HH", 3, 42)), 42)
        self.assertEqual(placed_character_id(70, bytes([0x02, 0x00]) + struct.pack("<HH", 3, 42)), 42)
        self.assertIsNone(placed_character_id(70, bytes([0x00, 0x00, 0x03, 0x00])))

    def test_bounds_include_place_object3_children(self):
        # DefineShape with a tiny RECT: Nbits=2, x/y bounds 0..1 twip.
        shape_body = struct.pack("<H", 10) + bytes([0x10, 0x88])
        place_object3 = bytes([0x02, 0x00]) + struct.pack("<HH", 1, 10)
        sprite_body = (
            struct.pack("<HH", 20, 1)
            + struct.pack("<H", (70 << 6) | len(place_object3)) + place_object3
            + struct.pack("<H", 1 << 6)
            + struct.pack("<H", 0)
        )
        tags_by_cid = {10: (2, shape_body), 20: (39, sprite_body)}
        sprite_parsed = {20: (1, [(70, place_object3), (1, b"")])}
        bounds = get_display_obj_local_bounds(20, tags_by_cid, sprite_parsed, {})
        self.assertEqual(bounds, (0.0, 0.05, 0.0, 0.05))


class SwfAdpcmDecoderTests(unittest.TestCase):
    def test_decodes_reference_mono_vector(self):
        # Generated from a 2-bit SWF ADPCM stream and cross-checked with
        # FFmpeg's adpcm_swf decoder. Header: 2-bit codes, predictor=1000,
        # step index=0; codes: 00, 01, 10, 11.
        encoded = bytes.fromhex("00fa001b")
        self.assertEqual(
            decode_swf_adpcm(encoded, sample_count=5, stereo=False),
            struct.pack("<5h", 1000, 1003, 1013, 1009, 997),
        )


if __name__ == "__main__":
    unittest.main()
