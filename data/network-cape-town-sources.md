# Cape Town route network: sources

`data/network-cape-town.geojson` holds the named OpenStreetMap hiking and walking routes
(`route=hiking|foot|walking` relations) inside the Cape Town map: 36 routes, as 56 lines.

To rebuild it, first run the WSL step for the region:

    sh tools/network/build-osm-routes.sh cape-town <dir>

Then build the network from Windows Python:

    python tools/network/build_network.py tools/network/cape-town-osm-routes.json <dir>/ways.geojson <dir>/dem.npy <bbox> data/network-cape-town.geojson

Here `<bbox>` is the contents of `<dir>/bbox.txt`.

Data: the OSM extract of 2026-07-25 and the Copernicus 30 m DEM.

- **Lines** are the relations' member ways, chained end to end. A route whose members do not join into one line is one line per joined piece. This happens with side trips, alternative stretches, or a gap in OSM.
- **Card details** are the relation id (with a link to it on OpenStreetMap), its `website` tag, and the hardest `sac_scale` among its paths.
- **Text:** none. Sourced notes come trail by trail, later (docs/superpowers/specs/2026-12-14-osm-trails-design.md).
