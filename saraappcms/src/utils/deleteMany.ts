import { apiRequest } from './api';
import { notify } from './notify';

/** Deletes a few at a time, so the server is not flooded, and tells what could not be deleted and why. */
export async function deleteMany(path: string, ids: string[], token: string): Promise<void> {
  const problems: string[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    await Promise.all(
      ids.slice(i, i + 5).map((id) =>
        apiRequest(`${path}/${id}`, token, { method: 'DELETE' }).catch((err: unknown) => {
          problems.push(err instanceof Error ? err.message : 'Failed to delete');
        }),
      ),
    );
  }
  if (problems.length > 0) {
    notify.error(`${ids.length - problems.length} deleted, ${problems.length} could not be deleted.\n\n${[...new Set(problems)].slice(0, 5).join('\n')}`);
  }
}
