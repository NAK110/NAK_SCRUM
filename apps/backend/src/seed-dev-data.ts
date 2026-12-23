import { devUsers } from "@nak/shared";
import type { Repositories } from "./repositories";
import { createServices, type Result } from "./services";

function unwrap<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`could not seed the development data: ${result.refusal}`);
  return result.value;
}

export async function seedDevData(repositories: Repositories, now: Date): Promise<void> {
  const [administrator, ...others] = devUsers;
  // * Naming the development Administrator as the first one creates them without touching the person FIRST_ADMIN_EMAIL points to.
  const services = createServices({ repositories, firstAdminEmail: administrator.email });
  const signIn = async ({ email, name }: { email: string; name: string }) =>
    unwrap(await services.signIn({ email, name, emailVerified: true }, now));

  const admin = await signIn(administrator);
  const [owner, master, member] = await Promise.all(
    others.map(async (user) => {
      const invited = await services.invitePerson(admin, { email: user.email }, now);
      if (!invited.ok && invited.refusal !== "PersonAlreadyExists") unwrap(invited);
      return signIn(user);
    }),
  );

  if (unwrap(await services.listProjects(admin)).some((project) => project.key === "DEMO")) return;
  const project = unwrap(
    await services.createProject(admin, { name: "Demo", key: "DEMO", productOwnerId: owner!.id, scrumMasterId: master!.id }),
  );
  unwrap(await services.addTeamMember(master!, project.id, member!.id));
}
