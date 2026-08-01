import type { ProfileInfo } from "./api";

export interface ProfileSubgroup {
  name: string;
  order: number;
  profiles: ProfileInfo[];
}

export interface ProfileGroup {
  name: string;
  order: number;
  profiles: ProfileInfo[];
  subgroups: ProfileSubgroup[];
}

const OTHER_PROFILES = "Other Profiles";
const DEFAULT_ORDER = 999;

function safeOrder(value: number | null | undefined): number {
  return Number.isInteger(value) ? (value as number) : DEFAULT_ORDER;
}

function profileLabel(profile: ProfileInfo): string {
  return profile.display_name?.trim() || profile.name;
}

function sortProfiles(profiles: ProfileInfo[]): ProfileInfo[] {
  return [...profiles].sort((a, b) => {
    const byOrder = safeOrder(a.profile_order) - safeOrder(b.profile_order);
    return byOrder || profileLabel(a).localeCompare(profileLabel(b));
  });
}

export function groupProfiles(profiles: ProfileInfo[]): ProfileGroup[] {
  const groups = new Map<string, { name: string; order: number; profiles: ProfileInfo[] }>();

  for (const profile of profiles) {
    const organization = profile.organization?.trim();
    const name = organization || OTHER_PROFILES;
    const order = organization ? safeOrder(profile.organization_order) : DEFAULT_ORDER;
    const current = groups.get(name);
    if (current) {
      current.order = Math.min(current.order, order);
      current.profiles.push(profile);
    } else {
      groups.set(name, { name, order, profiles: [profile] });
    }
  }

  return [...groups.values()]
    .map((group): ProfileGroup => {
      const direct: ProfileInfo[] = [];
      const subgroupMap = new Map<string, ProfileSubgroup>();

      for (const profile of group.profiles) {
        const subgroupName = profile.subgroup?.trim();
        if (!subgroupName) {
          direct.push(profile);
          continue;
        }
        const subgroupOrder = safeOrder(profile.subgroup_order);
        const subgroup = subgroupMap.get(subgroupName);
        if (subgroup) {
          subgroup.order = Math.min(subgroup.order, subgroupOrder);
          subgroup.profiles.push(profile);
        } else {
          subgroupMap.set(subgroupName, {
            name: subgroupName,
            order: subgroupOrder,
            profiles: [profile],
          });
        }
      }

      const subgroups = [...subgroupMap.values()]
        .map((subgroup) => ({ ...subgroup, profiles: sortProfiles(subgroup.profiles) }))
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

      return {
        name: group.name,
        order: group.order,
        profiles: sortProfiles(direct),
        subgroups,
      };
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}
