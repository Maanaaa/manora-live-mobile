// File d'attente des photos de la borne quand le réseau est coupé.
// La photo est copiée dans le dossier de l'app (elle survit à un redémarrage),
// puis envoyée dès que l'API répond de nouveau.
import { Directory, File, Paths } from 'expo-file-system';

import { ApiError, uploadBoothPhoto } from './api';

const folder = () => new Directory(Paths.document, 'photos-en-attente');

/** Garde la photo sur la borne pour l'envoyer plus tard. */
export function queuePhoto(uri: string) {
  const dir = folder();
  dir.create({ intermediates: true, idempotent: true });
  new File(uri).copy(new File(dir, `${Date.now()}.jpg`));
}

/** Nombre de photos en attente d'envoi. */
export function pendingCount() {
  const dir = folder();
  return dir.exists ? dir.list().filter((item) => item instanceof File).length : 0;
}

let flushing = false;

/**
 * Envoie les photos en attente, de la plus ancienne à la plus récente.
 * S'arrête au premier échec réseau ; une photo refusée par le serveur est retirée.
 * Renvoie le nombre de photos envoyées.
 */
export async function flushQueue(boothKey: string) {
  const dir = folder();
  if (flushing || !dir.exists) return 0;
  flushing = true;
  let sent = 0;
  try {
    const files = dir
      .list()
      .filter((item): item is File => item instanceof File)
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const file of files) {
      try {
        await uploadBoothPhoto(file.uri, boothKey);
        file.delete();
        sent++;
      } catch (err) {
        if (err instanceof ApiError && err.offline) break; // toujours hors ligne : on réessaiera
        file.delete(); // refusée par le serveur (fichier illisible…) : inutile de la renvoyer
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}
