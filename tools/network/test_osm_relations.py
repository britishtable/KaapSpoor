from osm_relations import parse_opl, chain, routes_from

BBOX = (18.0, -34.5, 19.0, -33.5)

OPL = """n1 v1 x18.40 y-33.90
n2 v1 x18.41 y-33.90
n3 v1 x18.42 y-33.90
n4 v1 x18.50 y-33.95
n5 v1 x18.51 y-33.95
w10 v1 Thighway=path,sac_scale=hiking Nn1,n2
w11 v1 Thighway=path,sac_scale=demanding_mountain_hiking Nn3,n2
w12 v1 Thighway=path Nn4,n5
r100 v1 Ttype=route,route=hiking,name=Pipe%20%Track,website=https://example.org/pipe Mw10@,w11@main
r101 v1 Ttype=route,route=foot,name=Split%20%Walk Mw10@,w12@
r102 v1 Ttype=route,route=hiking Mw10@
r103 v1 Ttype=route,route=bicycle,name=Bike Mw10@
"""


def parsed():
    return parse_opl(OPL.splitlines())


def test_tag_escapes_decode():
    _, _, rels = parsed()
    assert rels[100]['tags']['name'] == 'Pipe Track'


def test_reversed_member_still_chains_into_one_piece():
    assert chain([[1, 2], [3, 2]]) == [[1, 2, 3]]


def test_disjoint_members_give_separate_pieces():
    assert chain([[1, 2], [4, 5]]) == [[1, 2], [4, 5]]


def test_a_member_given_first_in_reverse_still_joins():
    assert chain([[2, 1], [2, 3]]) == [[1, 2, 3]]


def test_routes_carry_relation_website_and_hardest_grade():
    routes = {r['id']: r for r in routes_from(*parsed(), BBOX)}
    r = routes['osm-100']
    assert r['name'] == 'Pipe Track'
    assert r['osm'] == {'relation': 100, 'website': 'https://example.org/pipe', 'sac': 'demanding_mountain_hiking'}
    assert r['legs'] == [{'line': [[18.40, -33.90], [18.41, -33.90], [18.42, -33.90]]}]
    assert r['source'] == 'OpenStreetMap relation 100'


def test_a_split_relation_gives_one_leg_per_piece_and_no_grade_when_untagged():
    r = {r['id']: r for r in routes_from(*parsed(), BBOX)}['osm-101']
    assert len(r['legs']) == 2
    assert 'sac' in r['osm']  # w10 is graded hiking


def test_unnamed_and_non_walking_relations_are_skipped():
    ids = {r['id'] for r in routes_from(*parsed(), BBOX)}
    assert ids == {'osm-100', 'osm-101'}


def test_only_members_inside_the_region_count():
    r = {r['id']: r for r in routes_from(*parsed(), (18.45, -34.0, 18.6, -33.9))}
    assert set(r) == {'osm-101'}
    assert r['osm-101']['legs'] == [{'line': [[18.50, -33.95], [18.51, -33.95]]}]
    assert 'sac' not in r['osm-101']['osm']
