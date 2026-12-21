import type { MembershipRole, Project, RefusalName } from "@nak/shared";
import { UniqueViolation, type ProjectRow, type Repositories, type Tx } from "../repositories";
import { createAdministratorAccess } from "./access";
import { statusOf, type Actor } from "./person";
import { ok, refuse, type Result } from "./result";

export type CreateProjectInput = {
  name: string;
  key: string;
  sprintLengthDays?: number;
  productOwnerId: number;
  scrumMasterId: number;
};

export type ProjectServices = {
  createProject(actor: Actor, input: CreateProjectInput): Promise<Result<Project>>;
  listProjects(actor: Actor): Promise<Result<Project[]>>;
  showProject(actor: Actor, projectId: number): Promise<Result<Project>>;
  replaceProductOwner(actor: Actor, projectId: number, personId: number): Promise<Result<Project>>;
  replaceScrumMaster(actor: Actor, projectId: number, personId: number): Promise<Result<Project>>;
  addTeamMember(actor: Actor, projectId: number, personId: number): Promise<Result<Project>>;
  removeTeamMember(actor: Actor, projectId: number, personId: number, now: Date): Promise<Result<Project>>;
};

type Leader = Exclude<MembershipRole, "team_member">;

async function refusingOnConflict(refusal: RefusalName, action: () => Promise<Result<Project>>) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof UniqueViolation) return refuse(refusal);
    throw error;
  }
}

function toProject(row: ProjectRow, actorId: number): Project {
  return {
    id: row.id,
    name: row.name,
    key: row.key,
    sprintLengthDays: row.sprintLengthDays,
    myRole: row.memberships.find((member) => member.personId === actorId)?.role ?? null,
    members: row.memberships.map((member) => ({
      personId: member.personId,
      name: member.person.name,
      email: member.person.email,
      role: member.role,
    })),
  };
}

export function createProjectServices(repositories: Repositories): ProjectServices {
  const { people, projects, memberships, transaction } = repositories;
  const { isAdministrator, asAdministrator } = createAdministratorAccess(repositories);

  async function reload(tx: Tx, projectId: number, actorId: number): Promise<Result<Project>> {
    const row = await projects.findRowById(tx, projectId);
    return row ? ok(toProject(row, actorId)) : refuse("NotFound");
  }

  async function checkAssignable(tx: Tx, personId: number): Promise<Result<null>> {
    const row = await people.findRowById(tx, personId);
    if (!row) return refuse("NotFound");
    const status = statusOf(row);
    if (status === "deactivated") return refuse("PersonDeactivated");
    if (status === "invitation_cancelled") return refuse("NotInvited");
    return ok(null);
  }

  async function asScrumMaster(
    actor: Actor,
    projectId: number,
    action: (tx: Tx) => Promise<Result<Project>>,
  ): Promise<Result<Project>> {
    return transaction(async (tx) => {
      // * Two changes to one Project's members wait for each other, so none reads a role that another just changed.
      await projects.lockById(tx, projectId);
      const project = await projects.findRowById(tx, projectId);
      if (!project) return refuse("NotFound");
      const own = project.memberships.find((member) => member.personId === actor.id);
      if (own?.role !== "scrum_master") return refuse("NotScrumMaster");
      return action(tx);
    });
  }

  async function replaceLeader(
    role: Leader,
    actor: Actor,
    projectId: number,
    personId: number,
  ): Promise<Result<Project>> {
    return refusingOnConflict("PersonHoldsAnotherRole", () =>
      asAdministrator(actor, async (tx) => {
        await projects.lockById(tx, projectId);
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const assignable = await checkAssignable(tx, personId);
        if (!assignable.ok) return assignable;

        const existing = await memberships.findByPerson(tx, projectId, personId);
        if (existing && !existing.removedAt && existing.role !== "team_member") {
          return refuse("PersonHoldsAnotherRole");
        }

        // ! Demote first: the unique index allows one current holder per role, and it checks every statement.
        const replaced = project.memberships.find((member) => member.role === role);
        if (replaced) await memberships.update(tx, replaced.id, { role: "team_member" });
        if (existing) await memberships.update(tx, existing.id, { role, removedAt: null });
        else await memberships.create(tx, { projectId, personId, role });
        return reload(tx, projectId, actor.id);
      }),
    );
  }

  return {
    async createProject(actor, input) {
      if (input.productOwnerId === input.scrumMasterId) return refuse("PersonHoldsAnotherRole");
      return refusingOnConflict("ProjectKeyTaken", () =>
        asAdministrator(actor, async (tx) => {
          for (const personId of [input.productOwnerId, input.scrumMasterId]) {
            const assignable = await checkAssignable(tx, personId);
            if (!assignable.ok) return assignable;
          }
          if (await projects.keyExists(tx, input.key)) return refuse("ProjectKeyTaken");

          const projectId = await projects.create(tx, {
            name: input.name,
            key: input.key,
            sprintLengthDays: input.sprintLengthDays,
          });
          await memberships.create(tx, { projectId, personId: input.productOwnerId, role: "product_owner" });
          await memberships.create(tx, { projectId, personId: input.scrumMasterId, role: "scrum_master" });
          return reload(tx, projectId, actor.id);
        }),
      );
    },

    listProjects: (actor) =>
      transaction(async (tx) => {
        const rows = (await isAdministrator(tx, actor))
          ? await projects.listRows(tx)
          : await projects.listRowsFor(tx, actor.id);
        return ok(rows.map((row) => toProject(row, actor.id)));
      }),

    showProject: (actor, projectId) =>
      transaction(async (tx) => {
        const project = await projects.findRowById(tx, projectId);
        if (!project) return refuse("NotFound");
        const isMember = project.memberships.some((member) => member.personId === actor.id);
        if (!isMember && !(await isAdministrator(tx, actor))) return refuse("NotProjectMember");
        return ok(toProject(project, actor.id));
      }),

    replaceProductOwner: (actor, projectId, personId) => replaceLeader("product_owner", actor, projectId, personId),
    replaceScrumMaster: (actor, projectId, personId) => replaceLeader("scrum_master", actor, projectId, personId),

    async addTeamMember(actor, projectId, personId) {
      return refusingOnConflict("PersonAlreadyMember", () =>
        asScrumMaster(actor, projectId, async (tx) => {
          const assignable = await checkAssignable(tx, personId);
          if (!assignable.ok) return assignable;

          const existing = await memberships.findByPerson(tx, projectId, personId);
          if (existing && !existing.removedAt) return refuse("PersonAlreadyMember");
          if (existing) await memberships.update(tx, existing.id, { role: "team_member", removedAt: null });
          else await memberships.create(tx, { projectId, personId, role: "team_member" });
          return reload(tx, projectId, actor.id);
        }),
      );
    },

    removeTeamMember: (actor, projectId, personId, now) =>
      asScrumMaster(actor, projectId, async (tx) => {
        const existing = await memberships.findByPerson(tx, projectId, personId);
        if (!existing || existing.removedAt) return refuse("NotFound");
        if (existing.role !== "team_member") return refuse("NotTeamMember");

        await memberships.update(tx, existing.id, { removedAt: now });
        return reload(tx, projectId, actor.id);
      }),
  };
}
