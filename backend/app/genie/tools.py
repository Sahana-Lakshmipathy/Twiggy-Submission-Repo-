"""Everything Genie can do for the signed-in user, under the same rules as the web app and the MCP server.

The profile comes from the login, never from the model, so nothing said in the chat can loosen a diet or allergy.
"""

from pydantic import ValidationError

from app.catalogue import service as catalogue
from app.errors import AppError
from app.genie.arguments import TOOLS
from app.genie.consent import Consent
from app.genie.lookups import Lookups
from app.genie.ordering import Ordering, Settled
from app.profile.models import Profile


class Toolbox(Lookups, Ordering):
    """The tools for one reply. It remembers the dishes it found, so only those can become cards."""

    def __init__(self, profile: Profile, consent: Consent | None = None, settled: dict[str, Settled] | None = None):
        self.profile = profile
        self.consent = consent or Consent()
        self.settled = {} if settled is None else settled
        self.found = {}
        self.summary = None  # the last outcome in a few words, or None if the call made no sense
        self.changes = {}
        self.added = set()
        self.limits = None
        self.preview = None
        self.orders = []

    def recall(self, dish_ids: list[str]) -> str:
        """The dishes suggested earlier in the chat, so that "add it" needs no new search."""
        with self._reading() as db:
            return self._list(catalogue.suitable_dishes(db, self.profile, dish_ids))

    def run(self, name: str, arguments: str) -> str:
        """The result as text. Mistakes and refusals are explained to the model so it can react to them."""
        self.summary = None
        if name not in TOOLS:
            return f"There is no tool called {name}."
        try:
            asked = TOOLS[name][0].model_validate_json(arguments or "{}")
            if name in self.settled:
                return self.use(self.settled[name])
            with self._reading() as db:
                return getattr(self, f"_{name}")(db, asked)
        except ValidationError as error:
            problems = [f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in error.errors()]
            return f"Wrong arguments. {'; '.join(problems)}"
        except AppError as error:
            self.summary = "Not possible"
            return f"Refused: {error.message}."
