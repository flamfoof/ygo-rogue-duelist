"""The host's campaign backend for the three-client Tag room tests (tests/js/tag_room_world.mjs).

One JSON command per input line, one JSON answer per output line: the app's own mobile_backend.dispatch, with the saves
in the folder given as the first argument, never the player's. "test-profile" gives a fresh profile for a client.
"""

import json
import sys
from pathlib import Path

GAME = Path(__file__).resolve().parents[2] / "game"
sys.path.insert(0, str(GAME))

import game_path  # noqa: E402

game_path.install()

import campaign  # noqa: E402
import mobile_backend  # noqa: E402
import storage  # noqa: E402

TOP_LEVEL = 6
SPARE_CARDS = 60  # enough different cards for the largest minimum deck a boss leaves


def answer(request):
    """The result of one command, as the client's backend() gets it."""
    action, value = request["action"], request.get("value")
    if action == "test-profile":
        # Every test duelist unlocked, up to the highest level.
        return dict(
            storage.profile(),
            unlocked=value,
            character_levels={str(value[0]): TOP_LEVEL},
        )
    if action == "test-spare-cards":
        # A run whose players have enough cards for a deck, as the campaign tests use.
        spare = [cid for cid in campaign.BY_ID if not campaign.is_extra(cid)]
        for run in mobile_backend.tag_session.players:
            run["pool"] += spare[:SPARE_CARDS]
        return None
    if action == "test-coins":
        tag = mobile_backend.tag_session
        tag.shared["gold"] = value
        tag.sync()
        return None
    reply = json.loads(mobile_backend.dispatch(json.dumps(request)))
    return reply.get("result")


def main():
    storage.ROOT = Path(sys.argv[1])
    campaign.SAVE = storage.ROOT / "run.json"
    # The engine prints nothing to the pipe; anything the campaign prints goes to stderr.
    out, sys.stdout = sys.stdout, sys.stderr
    for line in sys.stdin:
        try:
            reply = {"result": answer(json.loads(line))}
        except Exception as error:  # the client shows the message, as in the app
            reply = {"error": str(error)}
        out.write(json.dumps(reply) + "\n")
        out.flush()


if __name__ == "__main__":
    main()
