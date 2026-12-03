const TECHNICAL_PATTERNS = [
  /\bhttp\s*\d{3}\b/i,
  /\bstatus\s*code\b/i,
  /\brequest\s+failed\b/i,
  /\bnetwork\s+error\b/i,
  /\bfailed\s+to\s+fetch\b/i,
  /\bload\s+failed\b/i,
  /\btypeerror\b/i,
  /\bsyntaxerror\b/i,
  /\btraceback\b/i,
  /\bexception\b/i,
  /\bserializer\b/i,
  /\bcsrf\b/i,
  /\bsql\b/i,
  /\bjson\b/i,
  /\bundefined\b/i,
  /\bnull\b/i,
  /\beconn/i,
  /\btimeout\s+of\b/i,
  /\bthis\s+field\b/i,
  /\benter\s+a\s+valid\b/i,
  /\bensure\s+this\b/i,
  /\bauthentication\s+credentials\b/i,
  /\bnot\s+found\.?$/i,
  /\binternal\s+server\s+error\b/i,
  /\bbad\s+gateway\b/i,
  /\bservice\s+unavailable\b/i,
  /\bdemo-bf26\b/i,
  /\bdemo-ny27\b/i,
  /\bmaquette/i,
  /\bcôté\s+serveur\b/i,
];

function isCleanUserMessage(msg: string): boolean {
  const trimmed = msg.trim();
  if (!trimmed || trimmed.length > 260) return false;
  return !TECHNICAL_PATTERNS.some((pattern) => pattern.test(trimmed));
}

function extractFirstBackendText(data: unknown): string | null {
  if (!data) return null;
  if (typeof data === "string") return data.trim() || null;
  if (typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === "string" && record.detail.trim()) {
      return record.detail.trim();
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim();
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error.trim();
    }
    for (const val of Object.values(record)) {
      if (Array.isArray(val) && typeof val[0] === "string" && val[0].trim()) {
        return val[0].trim();
      }
      if (typeof val === "string" && val.trim()) {
        return val.trim();
      }
    }
  }
  return null;
}

/**
 * Retourne un message d'erreur clair et compréhensible pour les utilisateurs
 * du back-office, sans exposer de jargon technique (codes HTTP, Axios, Django...).
 */
export function getFriendlyErrorMessage(
  err: any,
  fallback = "L'opération n'a pas pu aboutir. Merci de réessayer dans quelques instants."
): string {
  const status: number | undefined = err?.response?.status;
  const backendMsg = extractFirstBackendText(err?.response?.data);

  if (backendMsg) {
    if (/demo/i.test(backendMsg)) {
      return "Ce code promotionnel n'est pas autorisé. Veuillez saisir un autre code.";
    }
    if (isCleanUserMessage(backendMsg)) {
      return backendMsg;
    }
  }

  if (!status) {
    if (err?.code === "ECONNABORTED" || /timeout/i.test(String(err?.message || ""))) {
      return "La demande prend plus de temps que prévu. Merci de vérifier votre connexion et de réessayer.";
    }
    if (/network|fetch|offline/i.test(String(err?.message || ""))) {
      return "Connexion impossible pour le moment. Vérifiez votre accès internet et réessayez.";
    }
    if (typeof err?.message === "string" && isCleanUserMessage(err.message)) {
      return err.message.trim();
    }
    return fallback;
  }

  if (status === 400 || status === 422) {
    return "Certaines informations saisies sont invalides. Merci de vérifier les champs et de réessayer.";
  }
  if (status === 401) {
    return "Votre session a expiré. Merci de vous reconnecter.";
  }
  if (status === 403) {
    return "Vous n'avez pas les droits nécessaires pour effectuer cette action.";
  }
  if (status === 404) {
    return "L'élément demandé est introuvable ou a déjà été supprimé.";
  }
  if (status === 413) {
    return "Le fichier sélectionné est trop volumineux.";
  }
  if (status === 429) {
    return "Vous avez effectué trop de tentatives rapprochées. Merci de patienter quelques instants.";
  }
  if (status >= 500) {
    return "Le service rencontre un problème temporaire. Merci de réessayer dans quelques instants.";
  }

  return fallback;
}
