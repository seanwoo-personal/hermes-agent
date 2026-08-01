from pathlib import Path


def test_profile_organization_metadata_round_trips(tmp_path):
    from hermes_cli.profiles import read_profile_meta, write_profile_meta

    profile_dir = tmp_path / "ceo"
    profile_dir.mkdir()

    write_profile_meta(
        profile_dir,
        description="Coordinates executive work.",
        display_name="CEO Staff",
        organization="CEO Office",
        organization_order=10,
        profile_order=20,
        subgroup="Executive Support",
        subgroup_order=5,
    )

    assert read_profile_meta(profile_dir) == {
        "description": "Coordinates executive work.",
        "description_auto": False,
        "display_name": "CEO Staff",
        "organization": "CEO Office",
        "organization_order": 10,
        "profile_order": 20,
        "subgroup": "Executive Support",
        "subgroup_order": 5,
    }

    write_profile_meta(profile_dir, description="Updated role.")
    meta = read_profile_meta(profile_dir)
    assert meta["display_name"] == "CEO Staff"
    assert meta["organization"] == "CEO Office"
    assert meta["organization_order"] == 10
    assert meta["profile_order"] == 20
    assert meta["subgroup"] == "Executive Support"
    assert meta["subgroup_order"] == 5


def test_profile_api_dict_exposes_organization_metadata(tmp_path):
    from hermes_cli.profiles import ProfileInfo
    from hermes_cli.web_server import _profile_to_dict

    info = ProfileInfo(
        name="cmo_writer",
        path=Path(tmp_path),
        is_default=False,
        gateway_running=False,
        display_name="Writer",
        organization="CMO Organization",
        organization_order=30,
        profile_order=20,
        subgroup="Editorial",
        subgroup_order=10,
    )

    payload = _profile_to_dict(info)
    assert payload["display_name"] == "Writer"
    assert payload["organization"] == "CMO Organization"
    assert payload["organization_order"] == 30
    assert payload["profile_order"] == 20
    assert payload["subgroup"] == "Editorial"
    assert payload["subgroup_order"] == 10


def test_fallback_profile_api_preserves_organization_metadata(tmp_path):
    import re
    from types import SimpleNamespace

    from hermes_cli.profiles import read_profile_meta, write_profile_meta
    from hermes_cli.web_server import _fallback_profile_dicts

    default_home = tmp_path / "default"
    default_home.mkdir()
    profiles_root = tmp_path / "profiles"
    squad_profile = profiles_root / "sq1_po"
    squad_profile.mkdir(parents=True)
    write_profile_meta(
        squad_profile,
        display_name="SQ1_PO",
        organization="CPO Organization",
        organization_order=20,
        profile_order=10,
        subgroup="Squad 1",
        subgroup_order=10,
    )

    profiles_mod = SimpleNamespace(
        _PROFILE_ID_RE=re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$"),
        _get_default_hermes_home=lambda: default_home,
        _get_profiles_root=lambda: profiles_root,
        _read_config_model=lambda _path: (None, None),
        _count_skills=lambda _path: 0,
        _check_gateway_running=lambda _path: False,
        read_profile_meta=read_profile_meta,
    )

    payload = _fallback_profile_dicts(profiles_mod)
    squad = next(item for item in payload if item["name"] == "sq1_po")
    assert squad["organization"] == "CPO Organization"
    assert squad["subgroup"] == "Squad 1"
    assert squad["subgroup_order"] == 10
