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
| Pells Hut to Perry Refuge | osm to Croquet Green (1.1 km), then track (walked December 2026) | SummitPost "Standard route from Hoare Hut" |
| Perry Refuge to Adderley Street (high route) | approximate (no published route), then osm along Adderley Street | Claude's terrain line: held above ~1150 m, 400 m clear of the Witels and its campsites |
| Perry Refuge to Sentinel Peak | approximate | SummitPost "Standard route from Hoare Hut" |
| Sentinel Peak to Buffelshoekpiek | approximate | SummitPost "Buffelshoek Peak" |
| Perry Refuge to Pulpit Nek (via Mount Brodie) | track (walked December 2026) | Ghaznavid 2021 and 2020 trip reports; Leo Rust 2008; SummitPost "Buffelshoek Peak" |
| Pulpit Nek to Thomas Hut (via Fonteintjiesberg) | track (walked December 2026) | same trip reports |
| Fairy Glen to Thomas Hut | osm (`foot=permit`) | Leo Rust 2008 |
| Waaihoek Peak to Mostertshoek Twins | approximate | SummitPost "Mostertshoek Twins" |
| Matroosberg from the Ski Hut | osm (private reserve tracks) | sa-venues; dangerousroads |
| Adderley Street (farm road → jeep track → dam → Witels at The Alder Ring) | osm | UCT MSC Journal 1998; the user's account of the jeep track, signed dam and path |
| Adderley Street dam to Milner Vlakte | approximate | the user's itinerary; UCT MSC Journal 1998 |
| Eselfontein to Milner Vlakte | osm, then approximate | MCSA Cape Town "Buffels Dome" 2018; MCSA PW event; UCT MSC Journal 1998 |
| Milner Vlakte to Milner Peak (via the Needle) | approximate | MCSA Cape Town 2018; SummitPost "Milner Peak" |
| Milner Vlakte to Buffelshoekpiek via Milner Ridge Peak and the Shale Peaks | approximate | Ghaznavid trip report (order of summits only) |
| Matroosberg south route | osm (`sac_scale=mountain_hiking`) | mountain-forecast climbing notes (Tweespruit farm) |

Milner Vlakte itself is placed at the largest flat ground at about 1350 m below the Shale Peaks (DEM), not from a survey.

Left out on purpose, because no source places them:  Brandwacht /
Brandwagpiek, Ben Thomas ("no hiking trails"), Keeromsberg, the Shale Peaks and Milner Ridge.

URLs: https://www.summitpost.org/waaihoek/150667, https://www.summitpost.org/standard-route-from-hoare-hut/155920,
https://www.summitpost.org/buffelshoek-peak/151481, https://www.summitpost.org/mostertshoek-twins/151638,
https://jonathantheghaznavid.com/2020/12/22/cape-trip-days-3-to-5-hex-traverse/,
https://jonathantheghaznavid.com/2021/10/22/cape-trip-days-9-to-11-hex-mountains/,
https://leorust.com/2008/12/28/hex-traverse-13-dec-08/,
https://www.mountain-forecast.com/peaks/Matroosberg/climbing-notes,
https://www.sa-venues.com/things-to-do/westerncape/matroosberg-hiking-trail/,
https://www.dangerousroads.org/africa/south-africa/3973-matroosberg-peak.html
https://www.mcsacapetown.co.za/2018/04/buffels-dome/, https://www.mcsapw.co.za/event/hex-river-milner-vlakte-3-4-b/,
https://www.summitpost.org/milner-peak/151995, http://www.darklife.co.za/Caves/Western_Cape/Zuurberg/Milner_Vlakte_1_Cave/index.html,
https://archive.org/stream/UCTMountainAndSkiClubJournal1998/UCT%20Mountain%20and%20Ski%20Club%20Journal%201998_djvu.txt

Correction 2026-12-06: the first Pells-Perry line followed the mapped path down into the Witels (to 888 m). The described
route stays high and warns against that path, so the line now leaves it at Croquet Green and is held above 1450 m.

Correction 2026-12-17: the Hex traverse walked in December 2026 (`data/multi-day/hex-traverse.gpx`) replaces the three
approximate legs under it, `pells-perry-2`, `perry-pulpit` and `pulpit-thomas`, each following the walked line between its
own two end points (basis `track`, solid). They were made again with `build_network.py --replace-legs`; the other 31
features are byte-for-byte as they were. The two mapped legs under the walk, `fairy-glen-thomas` and `pells-perry-1`, stay:
the OSM ways are finer than the walked line.

Removed 2026-12-06: "Pells Hut down the Witels to Adderley Street". Entering the Witels needs a UCT MSC Witels permit
(experienced leader, club member in the party), and the servitude excludes the Witels River and its campsites in the
summer kloofing season (MCSA Cape Town, Zuurberg page: https://www.mcsacapetown.co.za/zuurberg/).

The user's trip (`data/trip-hex-river.geojson`) is built from `tools/network/hex-river-trip.json`: each day is a
stretch of network routes; distance, ascent and descent come from the DEM (30 m samples, 5-point smoothing).

## After a trip: recorded tracks into the network

Export the breadcrumb (Export GPX), copy it here, then:

    python tools/network/import-recorded.py <track.gpx>            # report what each day covers
    python tools/network/import-recorded.py <track.gpx> --apply    # swap covered dashed legs for the recording
    python tools/network/build_network.py ...                      # rebuild (same arguments as before)

A dashed leg counts as covered when at least 70 % of it lies within 60 m of the track (`--cover` changes that).
Checked against mostertshoek.gpx on 2026-12-06: the old dashed Waaihoek-Mostertshoek line scored 68 %, because it
started on Waaihoek's summit and the track went by Foucheshoek; with `--cover 0.6` it was replaced and rebuilt.

## Named OpenStreetMap routes (added 2026-12-14)

The Arangieskop, Heuweltjie, Grysbokkie and Shale trails are OpenStreetMap route relations. They were added with `build_network.py --add`, which appends to the file as it is: the hand-built lines above are left exactly as they were. An OSM route that repeats a hand-built line would be dropped; none did.

To rebuild them, run the WSL step for the region:

    sh tools/network/build-osm-routes.sh hex-river <dir>

Then append from Windows Python:

    build_network.py --add data/network-hex-river.geojson tools/network/hex-river-osm-routes.json <dir>/dem.npy <bbox>

Here `<bbox>` is the contents of `<dir>/bbox.txt`.
