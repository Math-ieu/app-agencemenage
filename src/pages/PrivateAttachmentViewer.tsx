import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Download, ExternalLink, FileText, Loader2, ShieldCheck } from 'lucide-react';
import { apiClient } from '../api/client';

function parseFilenameFromHeader(disposition?: string): string {
  if (!disposition) return 'document';
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const simpleMatch = disposition.match(/filename="?([^";]+)"?/i);
  return simpleMatch?.[1]?.trim() || 'document';
}

export default function PrivateAttachmentViewer() {
  const { attachmentId } = useParams<{ attachmentId: string }>();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('application/octet-stream');
  const [fileName, setFileName] = useState<string>('document');

  useEffect(() => {
    if (!attachmentId) {
      setErrorTitle('Identifiant manquant');
      setErrorMessage("Aucun identifiant de pièce jointe n'a été fourni.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    let createdUrl: string | null = null;

    const loadAttachment = async () => {
      setLoading(true);
      setErrorTitle(null);
      setErrorMessage(null);
      try {
        const response = await apiClient.get(`/api/attachments/${attachmentId}/download/`, {
          responseType: 'blob',
        });
        if (cancelled) return;

        const contentType =
          (response.headers?.['content-type'] as string | undefined)?.split(';')[0]?.trim() ||
          response.data?.type ||
          'application/octet-stream';
        const headerName = parseFilenameFromHeader(
          response.headers?.['content-disposition'] as string | undefined
        );

        const blob = new Blob([response.data], { type: contentType });
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
        setMimeType(contentType);
        setFileName(headerName);
      } catch (err: any) {
        if (cancelled) return;
        const status = err?.response?.status;
        if (status === 403) {
          setErrorTitle('Accès non autorisé');
          setErrorMessage(
            "Votre rôle back-office n'est pas habilité à consulter ce document privé (accès CV réservé aux utilisateurs habilités au recrutement)."
          );
        } else if (status === 410) {
          setErrorTitle('Document expiré');
          setErrorMessage(
            "Ce document a dépassé sa durée de conservation maximale et a été retiré conformément à la politique de rétention."
          );
        } else if (status === 404) {
          setErrorTitle('Document introuvable');
          setErrorMessage("Cette pièce jointe est introuvable ou a déjà été supprimée.");
        } else {
          setErrorTitle('Impossible de charger le document');
          setErrorMessage(
            "Une erreur est survenue lors du téléchargement sécurisé. Vérifiez votre connexion ou réessayez."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadAttachment();

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [attachmentId]);

  const isPdf = mimeType === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf');
  const isImage = mimeType.startsWith('image/');

  return (
    <div style={{ padding: '24px', maxWidth: 1120, margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 20,
          padding: '16px 20px',
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <button
            type="button"
            onClick={() => navigate('/leads?channel=recruitment_form')}
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px' }}
          >
            <ArrowLeft size={16} /> Candidatures &amp; Contacts
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <FileText size={18} style={{ color: '#0f766e', flexShrink: 0 }} />
              <h1
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: '#0f172a',
                  margin: 0,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
                title={fileName}
              >
                {loading ? 'Chargement du document sécurisé…' : fileName}
              </h1>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#0f766e', marginTop: 2 }}>
              <ShieldCheck size={14} /> Consultation privée authentifiée (session CRM)
            </div>
          </div>
        </div>

        {blobUrl && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <a
              href={blobUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', textDecoration: 'none' }}
            >
              <ExternalLink size={15} /> Ouvrir
            </a>
            <a
              href={blobUrl}
              download={fileName}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '8px 16px',
                backgroundColor: '#0f766e',
                color: '#ffffff',
                borderRadius: 8,
                textDecoration: 'none',
                fontWeight: 600,
              }}
            >
              <Download size={15} /> Télécharger
            </a>
          </div>
        )}
      </div>

      {loading && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '64px 24px',
            textAlign: 'center',
            color: '#475569',
          }}
        >
          <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 12px', color: '#0f766e' }} />
          <p style={{ margin: 0, fontWeight: 500 }}>Téléchargement sécurisé du document depuis le stockage privé…</p>
        </div>
      )}

      {!loading && errorTitle && (
        <div
          style={{
            background: '#fffbeb',
            border: '1px solid #fde68a',
            borderRadius: 12,
            padding: '32px 24px',
            textAlign: 'center',
            color: '#92400e',
          }}
        >
          <AlertTriangle size={32} style={{ margin: '0 auto 10px', color: '#d97706' }} />
          <h2 style={{ fontSize: 18, fontWeight: 700, margin: '0 0 8px' }}>{errorTitle}</h2>
          <p style={{ margin: '0 auto', maxWidth: 540, fontSize: 14, lineHeight: 1.5 }}>{errorMessage}</p>
        </div>
      )}

      {!loading && blobUrl && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            overflow: 'hidden',
            minHeight: isPdf ? '76vh' : 320,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isPdf ? (
            <iframe
              src={blobUrl}
              title={fileName}
              style={{ width: '100%', height: '76vh', border: 'none', display: 'block' }}
            />
          ) : isImage ? (
            <img
              src={blobUrl}
              alt={fileName}
              style={{ maxWidth: '100%', maxHeight: '76vh', objectFit: 'contain', padding: 16 }}
            />
          ) : (
            <div style={{ padding: '48px 24px', textAlign: 'center', color: '#334155' }}>
              <FileText size={40} style={{ margin: '0 auto 12px', color: '#0f766e' }} />
              <p style={{ margin: '0 0 16px', fontSize: 14 }}>
                L&apos;aperçu intégré n&apos;est pas disponible pour ce type de fichier (<code>{mimeType}</code>).
              </p>
              <a
                href={blobUrl}
                download={fileName}
                className="btn btn-primary"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '10px 20px',
                  backgroundColor: '#0f766e',
                  color: '#ffffff',
                  borderRadius: 8,
                  textDecoration: 'none',
                  fontWeight: 600,
                }}
              >
                <Download size={16} /> Télécharger {fileName}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
