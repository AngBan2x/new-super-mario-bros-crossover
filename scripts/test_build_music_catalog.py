import unittest

from scripts.build_music_catalog import build_catalog


class BuildMusicCatalogTests(unittest.TestCase):
    def setUp(self):
        self.inventory = {
            "gameClasses": 1,
            "totals": {"activeEmbeds": 1, "songs": 1},
            "games": [{
                "gameClass": "GameExample",
                "embeds": {
                    "Nsf": {
                        "matchedResourceClass": "com.example.Game_Nsf",
                    },
                },
                "songs": [{
                    "name": "SngOverworld",
                    "bankVariable": "Nsf",
                    "track": 1,
                    "volumeValue": 60,
                    "startValue": 250,
                    "fadeStartValue": 10000,
                }],
                "typePlaylists": [{"musicType": "LT_NORMAL", "songs": ["SngOverworld"]}],
                "themeGroups": [],
                "themePlaylists": [],
                "hurryVersions": [],
                "overridableMusicTypes": ["LT_NORMAL"],
                "declaredOverridableMusicTypes": ["LT_NORMAL"],
                "playlistSource": None,
                "playlistSourceGameClass": None,
                "playlistSourceResolved": None,
            }],
        }
        self.manifest = {
            "resources": [{
                "characterId": 7,
                "className": "com.example.Game_Nsf",
                "format": "nsf",
                "bytes": 1024,
                "sha256": "abc123",
                "url": "/assets/extracted/music/7-com.example.Game_Nsf.nsf",
            }],
        }

    def test_resolves_embed_and_song_resource(self):
        catalog = build_catalog(self.inventory, self.manifest)
        game = catalog["games"][0]
        self.assertEqual(game["banks"]["Nsf"]["resource"]["url"], self.manifest["resources"][0]["url"])
        self.assertTrue(game["songs"][0]["resourceAvailable"])
        self.assertEqual(game["songs"][0]["format"], "nsf")
        self.assertEqual(game["songs"][0]["volume"], 60)
        self.assertEqual(game["songs"][0]["start"], 250)
        self.assertEqual(game["songs"][0]["fadeStart"], 10000)
        self.assertEqual(game["typePlaylists"], self.inventory["games"][0]["typePlaylists"])

    def test_preserves_unresolved_source_without_guessing_a_resource(self):
        inventory = {
            **self.inventory,
            "games": [{
                **self.inventory["games"][0],
                "embeds": {"Nsfe": {"matchedResourceClass": None}},
                "songs": [{**self.inventory["games"][0]["songs"][0], "bankVariable": "Nsfe"}],
            }],
        }
        catalog = build_catalog(inventory, {"resources": []})
        song = catalog["games"][0]["songs"][0]
        self.assertFalse(song["resourceAvailable"])
        self.assertIsNone(song["format"])
        self.assertIsNone(catalog["games"][0]["banks"]["Nsfe"]["resource"])

    def test_rejects_duplicate_resource_symbol_classes(self):
        duplicate = self.manifest["resources"][0].copy()
        with self.assertRaisesRegex(ValueError, "Duplicate music SymbolClass"):
            build_catalog(self.inventory, {"resources": [self.manifest["resources"][0], duplicate]})


    def test_full_source_inventory_has_only_the_documented_gradius2_gap(self):
        from pathlib import Path
        import json

        root = Path(__file__).resolve().parents[1]
        inventory = json.loads((root / "docs/actionscript-music-inventory-2026-12-06.json").read_text())
        binary_inventory = json.loads((root / "docs/audio-binary-symbol-inventory-2026-12-06.json").read_text())
        supported = {"SPC", "NSF", "NSFE", "GBS", "SAP", "KSS"}
        resources = [
            {
                "characterId": item["characterId"],
                "className": item["symbolClass"],
                "format": item["kind"].lower(),
                "bytes": item["bytes"],
                "sha256": item["sha256"],
                "url": f"/assets/extracted/music/{item['characterId']}-{item['symbolClass']}.{item['kind'].lower()}",
            }
            for item in binary_inventory["binaryData"]
            if item["kind"] in supported and item["symbolClass"]
        ]

        catalog = build_catalog(inventory, {"resources": resources})
        songs = [song for game in catalog["games"] for song in game["songs"]]
        missing = [(game["gameClass"], song["name"]) for game in catalog["games"] for song in game["songs"] if not song["resourceAvailable"]]

        self.assertEqual(len(catalog["games"]), 83)
        self.assertEqual(len(catalog["resources"]), 436)
        self.assertEqual(len(songs), 1601)
        self.assertEqual(sum(song["resourceAvailable"] for song in songs), 1585)
        self.assertEqual(len(missing), 16)
        self.assertEqual({game for game, _ in missing}, {"GameGradius2"})


if __name__ == "__main__":
    unittest.main()
