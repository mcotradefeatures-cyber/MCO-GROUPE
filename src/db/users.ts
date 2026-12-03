import { db, ensureSchemaReady } from './index.ts';
import { users } from './schema.ts';

const SHARED_WORKSPACE_UID = 'shared-workspace';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = ''
) {
  try {
    await ensureSchemaReady();
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Impossible de synchroniser le profil utilisateur.', {
      cause: error,
    });
  }
}

export async function getSharedWorkspaceUserId(): Promise<number> {
  const user = await getOrCreateUser(
    SHARED_WORKSPACE_UID,
    'workspace@mcogroupe.mg',
    'Espace Partagé'
  );
  return user.id;
}
