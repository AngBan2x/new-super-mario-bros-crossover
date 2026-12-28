import json
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

class OriginalSkinMusicMapTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run(["python3", "scripts/build_skin_music_map.py"], cwd=ROOT, check=True, capture_output=True, text=True)
        source = (ROOT / "src/utils/music/originalSkinMusicGames.ts").read_text()
        payload = source.split("=", 1)[1].rsplit(" as const", 1)[0].strip()
        cls.data = json.loads(payload)

    def test_inventory_covers_original_character_and_map_skins(self):
        self.assertEqual(sum(len(skins) for skins in self.data["characters"].values()), 173)
        self.assertEqual(len(self.data["mapSkins"]["map"]), 17)
        self.assertEqual(self.data["unparsedLineNumbers"], [])

    def test_original_console_specific_mappings(self):
        self.assertEqual(self.data["characters"]["mario"]["0"]["games"][:3], ["GameSuperMarioBrosLostLevels", "GameSuperMarioBrosSnes", "GameSuperMarioBrosDeluxe"])
        self.assertEqual(self.data["characters"]["sophia"]["0"]["games"][:3], ["GameBlasterMaster", "GameBlasterMasterSnes", "GameBlasterMasterEnemyBelow"])
        self.assertEqual(self.data["mapSkins"]["map"]["6"]["games"][:3], ["GameBlasterMaster", "GameBlasterMasterSnes", "GameBlasterMasterEnemyBelow"])

    def test_skin_console_types_are_valid(self):
        entries = [entry for group in self.data["characters"].values() for entry in group.values()]
        entries += list(self.data["mapSkins"]["map"].values())
        self.assertTrue(entries)
        self.assertTrue(all(entry["consoleType"] in (0, 1, 2) for entry in entries))
        self.assertTrue(all(len(entry["games"]) == 4 for entry in entries))

if __name__ == "__main__":
    unittest.main()
