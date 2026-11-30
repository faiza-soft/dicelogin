import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import type { Workspace } from "../../middlewares/workspace.js";

// Extension center — workspace-এর extension list; কোন profile-এ কোনটা চলবে (সব group / নির্দিষ্ট group)।
// Extension file server-এ নয় — desktop app official store থেকে নামায়।

export const ENGINES = ["chromium", "firefox"] as const;
export type Engine = (typeof ENGINES)[number];

/** Chrome Web Store id: ৩২টা a–p অক্ষর; Firefox add-on slug */
export const STORE_ID_RE: Record<Engine, RegExp> = {
  chromium: /^[a-p]{32}$/,
  firefox: /^[a-z0-9][a-z0-9._-]{1,99}$/i,
};

const MAX_EXTENSIONS = 100;

export type ExtensionInput = {
  engine: Engine;
  storeId: string;
  name: string;
  version?: string;
  enabled?: boolean;
  allGroups?: boolean;
  groupIds?: string[];
};

const select = {
  id: true,
  engine: true,
  storeId: true,
  name: true,
  version: true,
  enabled: true,
  allGroups: true,
  addedBy: true,
  createdAt: true,
  groups: { select: { group: { select: { id: true, name: true, color: true } } } },
} as const;

type Row = Prisma.ExtensionGetPayload<{ select: typeof select }>;
const shape = ({ groups, ...e }: Row) => ({ ...e, groups: groups.map((g) => g.group) });

const ownedGroups = async (ownerId: string, groupIds: string[] = []) => {
  const unique = [...new Set(groupIds)];
  if (!unique.length) return [];
  const rows = await prisma.profileGroup.findMany({ where: { id: { in: unique }, userId: ownerId }, select: { id: true } });
  if (rows.length !== unique.length) throw new AppError("One of the groups was not found.", 400, "GROUP_NOT_FOUND");
  return unique;
};

const findOwned = async (ownerId: string, id: string) => {
  const ext = await prisma.extension.findFirst({ where: { id, ownerId } });
  if (!ext) throw new AppError("Extension not found", 404, "EXTENSION_NOT_FOUND");
  return ext;
};

export const listExtensions = async (ws: Workspace) =>
  (await prisma.extension.findMany({ where: { ownerId: ws.ownerId }, select, orderBy: { name: "asc" } })).map(shape);

export const addExtension = async (ws: Workspace, actorEmail: string, input: ExtensionInput) => {
  if (!STORE_ID_RE[input.engine].test(input.storeId)) throw new AppError("That isn't a valid store id.", 400, "INVALID_STORE_ID");
  if ((await prisma.extension.count({ where: { ownerId: ws.ownerId } })) >= MAX_EXTENSIONS) {
    throw new AppError(`Up to ${MAX_EXTENSIONS} extensions per team.`, 400, "EXTENSION_LIMIT");
  }
  const groupIds = input.allGroups === false ? await ownedGroups(ws.ownerId, input.groupIds) : [];
  try {
    const row = await prisma.extension.create({
      data: {
        ownerId: ws.ownerId,
        engine: input.engine,
        storeId: input.storeId,
        name: input.name.slice(0, 120),
        version: (input.version ?? "").slice(0, 40),
        enabled: input.enabled ?? true,
        allGroups: input.allGroups ?? true,
        addedBy: actorEmail,
        groups: { create: groupIds.map((groupId) => ({ groupId })) },
      },
      select,
    });
    return shape(row);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new AppError("This extension is already in your list.", 409, "EXTENSION_EXISTS");
    }
    throw err;
  }
};

export const updateExtension = async (
  ws: Workspace,
  id: string,
  input: { enabled?: boolean; allGroups?: boolean; groupIds?: string[]; name?: string; version?: string },
) => {
  await findOwned(ws.ownerId, id);
  const groupIds = input.allGroups === false ? await ownedGroups(ws.ownerId, input.groupIds) : [];
  const ops: Prisma.PrismaPromise<unknown>[] = [];
  if (input.allGroups !== undefined) ops.push(prisma.extensionGroup.deleteMany({ where: { extensionId: id } }));
  ops.push(
    prisma.extension.update({
      where: { id },
      data: {
        ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
        ...(input.name ? { name: input.name.slice(0, 120) } : {}),
        ...(input.version !== undefined ? { version: input.version.slice(0, 40) } : {}),
        ...(input.allGroups !== undefined
          ? { allGroups: input.allGroups, groups: { create: groupIds.map((groupId) => ({ groupId })) } }
          : {}),
      },
    }),
  );
  await prisma.$transaction(ops);
  return shape(await prisma.extension.findUniqueOrThrow({ where: { id }, select }));
};

export const removeExtension = async (ws: Workspace, id: string) => {
  const ext = await findOwned(ws.ownerId, id);
  await prisma.extension.delete({ where: { id } });
  return ext;
};

/** Profile খোলার সময় — চালু, এই browser-এর, আর এই profile-এর group-এ (বা সব group-এ) */
export const extensionsForProfile = async (ownerId: string, engine: string, groupId: string | null) =>
  prisma.extension.findMany({
    where: {
      ownerId,
      engine,
      enabled: true,
      OR: [{ allGroups: true }, ...(groupId ? [{ groups: { some: { groupId } } }] : [])],
    },
    select: { id: true, storeId: true, name: true, version: true },
    orderBy: { name: "asc" },
  });
