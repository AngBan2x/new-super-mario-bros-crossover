import unittest

from export_super_arm_geometry import extract_geometry


class SuperArmGeometryTests(unittest.TestCase):
    def setUp(self):
        self.manifest = {
            "MegaMan": {
                "labels": {"stand": 1, "shoot": 2},
                "frames": [
                    {
                        "frame": 1,
                        "label": "stand",
                        "subClips": [{
                            "clip": "MegaManArm", "x": 12, "y": -8,
                            "scaleX": 1, "scaleY": 1, "rotation": 0,
                        }],
                    },
                    {
                        "frame": 2,
                        "label": "shoot",
                        "subClips": [{
                            "clip": "MegaManArm", "x": 14, "y": -9,
                            "scaleX": 1, "scaleY": 1, "rotation": 0,
                        }],
                    },
                ],
            },
            "MegaManArm": {
                "labels": {"superArm": 1},
                "frames": [{
                    "frame": 1,
                    "label": "superArm",
                    "layers": [{
                        "name": "arm", "bmpCid": 17, "uv": [0, 0, 12, 20],
                        "x": 2, "y": 3, "scaleX": 1, "scaleY": 1, "rotation": 0,
                    }],
                }],
            },
            "Bass": {
                "labels": {"stand": 1},
                "frames": [{
                    "frame": 1,
                    "label": "stand",
                    "subClips": [{
                        "clip": "BassArm", "x": 11, "y": -25,
                        "scaleX": 1, "scaleY": 1, "rotation": 0,
                    }],
                }],
            },
            "BassArm": {
                "labels": {"superArm": 1},
                "frames": [{
                    "frame": 1,
                    "label": "superArm",
                    "layers": [{
                        "name": "arm", "bmpCid": 18, "uv": [0, 0, 12, 18],
                        "x": -5, "y": -22, "scaleX": 1, "scaleY": 1, "rotation": 0,
                    }],
                }],
            },
        }

    def test_exports_only_arm_parent_transforms_and_super_arm_bounds(self):
        result = extract_geometry(self.manifest)

        self.assertEqual(result["parentClip"]["name"], "MegaMan")
        self.assertEqual(len(result["parentClip"]["framesWithArmSubClip"]), 2)
        self.assertEqual(result["parentClip"]["framesWithArmSubClip"][1]["armSubClips"][0]["x"], 14)
        self.assertEqual(result["armClip"]["superArmFrame"], 1)
        self.assertEqual(result["armClip"]["runtimeCurrentMaxLayerHeight"], 40)
        self.assertNotIn("pixels", result)
        self.assertNotIn("image", result)

    def test_exports_bass_parent_and_arm_super_arm_geometry_when_present(self):
        result = extract_geometry(self.manifest)

        self.assertEqual(result["bass"]["candidateClipNames"], ["Bass", "BassArm"])
        self.assertEqual(
            result["bass"]["parentClipsWithArmSubClip"][0]["framesWithArmSubClip"][0]["armSubClips"][0]["x"],
            11,
        )
        self.assertEqual(result["bass"]["armClipsWithSuperArmLabel"][0]["name"], "BassArm")
        self.assertEqual(result["bass"]["armClipsWithSuperArmLabel"][0]["runtimeCurrentMaxLayerHeight"], 36)

    def test_bass_metadata_is_empty_when_source_manifest_has_no_bass_clips(self):
        del self.manifest["Bass"]
        del self.manifest["BassArm"]

        result = extract_geometry(self.manifest)

        self.assertEqual(result["bass"], {
            "candidateClipNames": [],
            "parentClipsWithArmSubClip": [],
            "armClipsWithSuperArmLabel": [],
        })

    def test_rejects_missing_super_arm_label(self):
        self.manifest["MegaManArm"]["labels"] = {}
        with self.assertRaisesRegex(ValueError, "superArm source label"):
            extract_geometry(self.manifest)

    def test_rejects_missing_parent_arm_reference(self):
        self.manifest["MegaMan"]["frames"] = [{"frame": 1, "label": "stand", "subClips": []}]
        with self.assertRaisesRegex(ValueError, "no MegaManArm subclip"):
            extract_geometry(self.manifest)


if __name__ == "__main__":
    unittest.main()
