import { describe, expect, it } from "vitest";
import { groupProfiles } from "./profile-groups";
import type { ProfileInfo } from "./api";

function profile(
  name: string,
  organization: string | null,
  displayName: string | null,
  organizationOrder: number | null,
  profileOrder: number | null,
  subgroup: string | null = null,
  subgroupOrder: number | null = null,
): ProfileInfo {
  return {
    name,
    path: `/profiles/${name}`,
    is_default: name === "default",
    model: null,
    provider: null,
    has_env: false,
    skill_count: 0,
    gateway_running: false,
    description: "",
    description_auto: false,
    distribution_name: null,
    distribution_version: null,
    distribution_source: null,
    has_alias: false,
    display_name: displayName,
    organization,
    organization_order: organizationOrder,
    profile_order: profileOrder,
    subgroup,
    subgroup_order: subgroupOrder,
  };
}

describe("groupProfiles", () => {
  it("groups and orders profiles by explicit organization metadata", () => {
    const groups = groupProfiles([
      profile("cmo_writer", "CMO Organization", "Writer", 30, 20),
      profile("sq1_builder", "CPO Organization", "SQ1_Builder", 20, 30, "Squad 1", 10),
      profile("default", "CEO Office", "CEO Staff", 10, 10),
      profile("orchestrator", "CEO Office", "Orchestrator", 10, 20),
      profile("cpo", "CPO Organization", "CPO", 20, 10),
    ]);

    expect(groups.map((group) => group.name)).toEqual([
      "CEO Office",
      "CPO Organization",
      "CMO Organization",
    ]);
    expect(groups[0].profiles.map((item) => item.display_name)).toEqual([
      "CEO Staff",
      "Orchestrator",
    ]);
    expect(groups[1].profiles.map((item) => item.display_name)).toEqual(["CPO"]);
    expect(groups[1].subgroups.map((item) => item.name)).toEqual(["Squad 1"]);
    expect(groups[1].subgroups[0].profiles.map((item) => item.display_name)).toEqual(["SQ1_Builder"]);
  });

  it("keeps profiles without metadata visible in Other Profiles", () => {
    const groups = groupProfiles([
      profile("default", null, null, null, null),
      profile("cmo", "CMO Organization", "CMO", 30, 10),
    ]);

    expect(groups.map((group) => group.name)).toEqual([
      "CMO Organization",
      "Other Profiles",
    ]);
    expect(groups[1].profiles[0].name).toBe("default");
    expect(groups[1].subgroups).toEqual([]);
  });
});
