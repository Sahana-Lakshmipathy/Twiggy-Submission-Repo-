import { useAuth } from "../auth";
import { Cuisines } from "../components/browse/Cuisines";
import { Dishes } from "../components/browse/Dishes";
import { Filters } from "../components/browse/Filters";
import { MatchingRestaurants } from "../components/browse/MatchingRestaurants";
import { ProfileSummary } from "../components/browse/ProfileSummary";
import { Restaurants } from "../components/browse/Restaurants";
import { SearchBox } from "../components/browse/SearchBox";
import { useSearch } from "../search";

export function BrowsePage() {
  const { profile } = useAuth();
  const search = useSearch();
  const { params, forRestaurants, set } = search;
  const query = params.get("q") ?? "";
  return (
    <>
      <header className="grid grid-cols-1 gap-5">
        <div className="grid gap-2">
          {profile.data && <p className="font-semibold wrap-anywhere text-brand">Hi {profile.data.username}</p>}
          <h1 className="sm:text-4xl">What are you hungry for?</h1>
          {profile.data && <ProfileSummary profile={profile.data} />}
        </div>
        <SearchBox key={query} initial={query} onSearch={(q) => set("q", q)} />
      </header>
      <Cuisines chosen={params.get("cuisine")} onChoose={(cuisine) => set("cuisine", cuisine)} />
      <Filters search={search} />
      {forRestaurants ? (
        <Restaurants params={params} />
      ) : (
        <>
          {query && <MatchingRestaurants params={params} onSeeAll={() => set("show", "restaurants")} />}
          <Dishes params={params} />
        </>
      )}
    </>
  );
}
