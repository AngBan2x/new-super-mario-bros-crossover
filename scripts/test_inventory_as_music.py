import unittest
from pathlib import Path

from scripts.inventory_as_music import (
    evaluate_numeric_expression,
    extract_calls,
    inventory,
    split_arguments,
)


ROOT = Path(__file__).resolve().parents[1]


class MusicInventoryTests(unittest.TestCase):
    def test_split_arguments_preserves_nested_arrays(self):
        self.assertEqual(
            split_arguments("TG_OVERWORLD, SngOverworld, [ LT_NORMAL, LT_PLATFORM ]"),
            ["TG_OVERWORLD", "SngOverworld", "[ LT_NORMAL, LT_PLATFORM ]"],
        )

    def test_numeric_constants_and_expressions(self):
        constants = {"VOLUME": "60", "VOLUME_ALT": "VOLUME + 20"}
        self.assertEqual(evaluate_numeric_expression("VOLUME_ALT - 10", constants), 70)
        self.assertEqual(evaluate_numeric_expression("VOLUME / 2", constants), 30)
        self.assertIsNone(evaluate_numeric_expression("UNKNOWN + 1", constants))

    def test_extract_calls_skips_method_declarations(self):
        source = (
            "protected function addToThemePlayList(a:*, b:*, c:*):void {}\n"
            "addToThemePlayList(TG_A, SngA, [ LT_NORMAL, LT_PLATFORM ]);"
        )
        self.assertEqual(
            list(extract_calls(source, "addToThemePlayList")),
            [["TG_A", "SngA", "[ LT_NORMAL, LT_PLATFORM ]"]],
        )

    def test_source_inventory_matches_original_swf_symbols(self):
        result = inventory(
            ROOT / "src/com/explodingRabbit/cross/games",
            ROOT / "docs/audio-binary-symbol-inventory-2026-12-06.json",
        )
        self.assertEqual(result["gameClasses"], 83)
        self.assertEqual(result["gameClassesWithSongs"], 78)
        self.assertEqual(result["gameClassesWithEmbeds"], 78)
        playlist_inheritors = {game["gameClass"]: game["playlistSourceGameClass"] for game in result["games"] if game["playlistSource"]}
        self.assertEqual(playlist_inheritors, {
            "GameDemonReturns": "GameGimmick",
            "GameInvisible": "GameSuperMarioBros",
            "GameSuperMarioBrosAllNightNippon": "GameSuperMarioBros",
            "GameSuperMarioBrosLostLevels": "GameSuperMarioBros",
            "GameSuperMarioBrosSpecial": "GameSuperMarioBrosDeluxe",
        })
        self.assertTrue(all(game["playlistSourceResolved"] for game in result["games"] if game["playlistSource"]))
        self.assertEqual(sum(len(game["declaredOverridableMusicTypes"]) for game in result["games"]), 83)
        self.assertEqual(
            sum(len(game["overridableMusicTypes"]) for game in result["games"]),
            83 - sum(len(game["declaredOverridableMusicTypes"]) for game in result["games"] if game["playlistSource"]),
        )
        self.assertTrue(all(not game["overridableMusicTypes"] for game in result["games"] if game["playlistSource"]))
        self.assertEqual(result["totals"]["songs"], 1601)
        self.assertEqual(result["totals"]["typePlaylistLinks"], 1672)
        self.assertEqual(result["totals"]["themePlaylistLinks"], 76)
        self.assertEqual(result["totals"]["hurryVersionLinks"], 55)

        songs = [song for game in result["games"] for song in game["songs"]]
        self.assertTrue(all(song["volumeValue"] is not None for song in songs))
        self.assertEqual(
            sum(
                not game["embeds"][song["bankVariable"]]["resourceClassMatched"]
                for game in result["games"]
                for song in game["songs"]
            ),
            16,
        )
        self.assertEqual(
            sum(len(game["themeGroups"]) for game in result["games"]),
            426,
        )


if __name__ == "__main__":
    unittest.main()
