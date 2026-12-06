# Hex River route network: sources

`data/network-hex-river.geojson` is built by `tools/network/build_network.py` from
`tools/network/hex-river-routes.json`, OSM (extract of 2026-07-25) and the Copernicus 30 m DEM.

- **basis `osm`** follows OSM ways (ids in each feature's `source`).
- **basis `approximate`** is a least-time line over the DEM (Tobler's hiking function, slopes over 45°
  penalised) through landmarks the descriptions name. It is a guess at the line the description implies:
  it can cross ground the real route avoids. It is dashed on the map and every popup says so.

| Route | Basis | Sources |
|---|---|---|
| Waaihoek path, Pells Hut to Waaihoek Peak | osm | SummitPost "Waaihoek"; "Buffelshoek Peak" |
| Pells Hut to Perry Refuge | osm, then approximate for the last ~4 km | SummitPost "Standard route from Hoare Hut" |
| Perry Refuge to Sentinel Peak | approximate | SummitPost "Standard route from Hoare Hut" |
| Sentinel Peak to Buffelshoekpiek | approximate | SummitPost "Buffelshoek Peak" |
| Perry Refuge to Pulpit Nek (via Mount Brodie) | approximate | Ghaznavid 2021 and 2020 trip reports; Leo Rust 2008; SummitPost "Buffelshoek Peak" |
| Pulpit Nek to Thomas Hut (via Fonteintjiesberg) | approximate | same trip reports |
| Fairy Glen to Thomas Hut | osm (`foot=permit`) | Leo Rust 2008 |
| Waaihoek Peak to Mostertshoek Twins | approximate | SummitPost "Mostertshoek Twins" |
| Matroosberg from the Ski Hut | osm (private reserve tracks) | sa-venues; dangerousroads |
| Matroosberg south route | osm (`sac_scale=mountain_hiking`) | mountain-forecast climbing notes (Tweespruit farm) |

Left out on purpose, because no source places them: Milner Peak (only a climbing itinerary), Brandwacht /
Brandwagpiek, Ben Thomas ("no hiking trails"), Keeromsberg, the Shale Peaks and Milner Ridge.

URLs: https://www.summitpost.org/waaihoek/150667, https://www.summitpost.org/standard-route-from-hoare-hut/155920,
https://www.summitpost.org/buffelshoek-peak/151481, https://www.summitpost.org/mostertshoek-twins/151638,
https://jonathantheghaznavid.com/2020/12/22/cape-trip-days-3-to-5-hex-traverse/,
https://jonathantheghaznavid.com/2021/10/22/cape-trip-days-9-to-11-hex-mountains/,
https://leorust.com/2008/12/28/hex-traverse-13-dec-08/,
https://www.mountain-forecast.com/peaks/Matroosberg/climbing-notes,
https://www.sa-venues.com/things-to-do/westerncape/matroosberg-hiking-trail/,
https://www.dangerousroads.org/africa/south-africa/3973-matroosberg-peak.html
