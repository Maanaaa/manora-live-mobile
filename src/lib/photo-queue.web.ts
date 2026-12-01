// Sur le web (démo dans le navigateur), pas de stockage de fichiers : pas de file d'attente.
export function queuePhoto(_uri: string) {
  throw new Error("Pas de réseau : la photo n'a pas pu être envoyée.");
}

export function pendingCount() {
  return 0;
}

export async function flushQueue(_boothKey: string) {
  return 0;
}
