// Each city's engraved map and its street graph, loaded once per visit and
// shared by the walk, the journey page's scenes and anything else that
// draws a city.
import { CityMap } from "@/features/world/cityMap";
import { RoadNet } from "@/features/explore/engine/roadnet";
import type { CityGeo } from "@/features/explore/engine/city";
import type { City } from "../pack";

export type Loaded = { map: CityMap; net: RoadNet | null };

const maps = new Map<string, Promise<Loaded>>();

export function cityMap(city: City): Promise<Loaded> {
  let p = maps.get(city);
  if (!p) {
    p = CityMap.load(city === "MAK" ? "mak" : "med").then((map) => ({ map, net: RoadNet.build(map.osm as unknown as CityGeo) }));
    p.catch(() => maps.delete(city));
    maps.set(city, p);
  }
  return p;
}
