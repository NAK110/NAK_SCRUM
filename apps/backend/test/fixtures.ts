import { givenAdministrator, givenMember, rules } from "./helpers";

export async function givenProject() {
  const admin = await givenAdministrator();
  const owner = await givenMember(admin, "olga@nak.test", "Olga Owner");
  const master = await givenMember(admin, "sam@nak.test", "Sam Master");
  const dev = await givenMember(admin, "dev@nak.test", "Dev Member");
  const tester = await givenMember(admin, "tess@nak.test", "Tess Tester");
  const outsider = await givenMember(admin, "out@nak.test", "Out Sider");
  const created = await rules.createProject(admin, {
    name: "Nak",
    key: "NAK",
    productOwnerId: owner.id,
    scrumMasterId: master.id,
  });
  if (!created.ok) throw new Error(`could not create the Project: ${created.refusal}`);
  await rules.addTeamMember(master, created.value.id, dev.id);
  await rules.addTeamMember(master, created.value.id, tester.id);
  return { admin, owner, master, dev, tester, outsider, project: created.value };
}

export type People = Awaited<ReturnType<typeof givenProject>>;
