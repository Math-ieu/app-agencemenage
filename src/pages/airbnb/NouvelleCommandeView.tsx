import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Clock,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  Info,
  Shirt,
  Sparkles,
  Plus,
  AlertTriangle,
  Lock,
  Save,
} from 'lucide-react';
import {
  getBiens,
  getBien,
  getCurrentAirbnbConfig,
  calculateCommandePrice,
  createCommandeAirbnb,
  extractResults,
} from '../../api/airbnb';
import { getClient } from '../../api/client';
import { useAuthStore } from '../../store/auth';
import { useToastStore } from '../../store/toast';
import type {
  Bien,
  AirbnbConfig,
  NatureLinge,
  CreneauCommande,
  OptionCommande,
} from '../../types/airbnb';
import type { Client } from '../../types';
import './AirbnbCore.css';
import './NouvelleCommande.css';

type ReassortChoice = 'aucun' | 'essentiel' | 'confort';
type PriceCalcResponse = Awaited<ReturnType<typeof calculateCommandePrice>>['data'];

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

function getClientDisplayName(c?: Client | null): string {
  if (!c) return '';
  return (
    c.display_name ||
    c.full_name ||
    c.entity_name ||
    `${c.first_name || ''} ${c.last_name || ''}`.trim()
  );
}

function getApiErrorMessage(err: unknown, fallback: string): string {
  const e = err as {
    response?: { data?: { detail?: string; error?: string; [k: string]: unknown } };
    message?: string;
  };
  const data = e?.response?.data;
  if (data?.detail && typeof data.detail === 'string') return data.detail;
  if (data?.error && typeof data.error === 'string') return data.error;
  if (data && typeof data === 'object') {
    const firstKey = Object.keys(data)[0];
    if (firstKey) {
      const val = data[firstKey];
      if (Array.isArray(val) && val.length > 0) return String(val[0]);
      if (typeof val === 'string') return val;
    }
  }
  return e?.message || fallback;
}

export default function NouvelleCommandeView() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialBienId = searchParams.get('bienId') || '';

  const user = useAuthStore((s) => s.user);
  const addToast = useToastStore((s) => s.addToast);
  const role = (user?.role || '').toLowerCase();

  const canCreateCommande = ['admin', 'moderateur', 'responsable_commercial', 'commercial'].includes(role);
  const canDerogerHorsDelai = ['admin', 'responsable_commercial'].includes(role);

  const [biens, setBiens] = useState<Bien[]>([]);
  const [config, setConfig] = useState<AirbnbConfig | null>(null);
  const [loadingBiens, setLoadingBiens] = useState(true);

  const [selectedBienId, setSelectedBienId] = useState<string>(initialBienId);
  const [selectedBienDetail, setSelectedBienDetail] = useState<Bien | null>(null);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  const [date, setDate] = useState<string>(getTomorrowIso());
  const [heure, setHeure] = useState<string>('11:00');
  const [natureLinge, setNatureLinge] = useState<NatureLinge>('depot_ramassage');
  const [reassort, setReassort] = useState<ReassortChoice>('aucun');
  const [videoOption, setVideoOption] = useState(false);
  const [materielOption, setMaterielOption] = useState(false);
  const [ramassageSpecifique, setRamassageSpecifique] = useState(false);
  const [consignePonctuelle, setConsignePonctuelle] = useState('');

  const [forcerHorsDelai, setForcerHorsDelai] = useState(false);
  const [motifDerogation, setMotifDerogation] = useState('');

  const [priceData, setPriceData] = useState<PriceCalcResponse | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const creneau: CreneauCommande = useMemo(() => {
    const h = parseInt(heure.split(':')[0], 10);
    return !Number.isNaN(h) && h < 12 ? 'matin' : 'apres_midi';
  }, [heure]);

  useEffect(() => {
    let cancelled = false;
    setLoadingBiens(true);

    Promise.all([
      getBiens({ is_active: true, page_size: 200 }),
      getCurrentAirbnbConfig().catch(() => null),
    ])
      .then(([biensRes, cfgRes]) => {
        if (cancelled) return;
        const list = extractResults<Bien>(biensRes.data);
        setBiens(list);
        if (cfgRes?.data) setConfig(cfgRes.data);

        if (initialBienId && list.some((b) => b.id === initialBienId)) {
          setSelectedBienId(initialBienId);
        } else if (list.length > 0 && !selectedBienId) {
          setSelectedBienId(list[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast(getApiErrorMessage(err, 'Erreur lors du chargement des biens actifs.'), 'error');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingBiens(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialBienId, addToast]);

  useEffect(() => {
    if (!selectedBienId) {
      setSelectedBienDetail(null);
      setSelectedClient(null);
      return;
    }

    let cancelled = false;
    getBien(selectedBienId)
      .then(async (bienRes) => {
        if (cancelled) return;
        const bien = bienRes.data;
        setSelectedBienDetail(bien);

        if (bien.ville === 'Rabat') {
          setNatureLinge('sans_linge');
          setRamassageSpecifique(false);
        }

        try {
          const clientRes = await getClient(bien.client);
          if (!cancelled) setSelectedClient(clientRes.data);
        } catch {
          if (!cancelled) setSelectedClient(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          addToast(getApiErrorMessage(err, 'Impossible de charger les détails du bien.'), 'error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBienId, addToast]);

  const selectedBien = useMemo(
    () => selectedBienDetail || biens.find((b) => b.id === selectedBienId) || null,
    [selectedBienDetail, biens, selectedBienId]
  );

  const selectedCityNorm = (selectedBien?.ville || '').trim().toLowerCase();
  const isRabat = selectedCityNorm === 'rabat' || selectedCityNorm === 'marrakech';
  const restrictedCityLabel = selectedCityNorm === 'marrakech' ? 'Marrakech' : 'Rabat';
  const isVilla = selectedBien?.typologie === 'villa_riad';
  const isClientSuspendu = selectedClient?.statut_airbnb === 'suspendu';
  const isFirstPassage = Boolean(
    selectedBien && !isRabat && (selectedBien.stock_filets_count ?? 0) === 0
  );

  useEffect(() => {
    if (isRabat) {
      if (natureLinge !== 'sans_linge') {
        setNatureLinge('sans_linge');
        setRamassageSpecifique(false);
      }
      if (reassort !== 'aucun') {
        setReassort('aucun');
      }
    }
  }, [isRabat, natureLinge, reassort]);

  const cutoffInfo = priceData?.cutoff;
  const isCutoffValid = cutoffInfo
    ? cutoffInfo.is_valid ?? cutoffInfo.allowed ?? !(cutoffInfo.is_late ?? false)
    : true;
  const isCutoffInvalid = Boolean(cutoffInfo && !isCutoffValid);

  useEffect(() => {
    if (isCutoffValid) {
      setForcerHorsDelai(false);
      setMotifDerogation('');
    }
  }, [isCutoffValid]);

  // Debounced server-side pricing & cut-off validation
  useEffect(() => {
    if (!selectedBienId || !date || !heure) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setCalculating(true);
      try {
        const effectiveNature: NatureLinge = isRabat ? 'sans_linge' : natureLinge;
        const effectiveRamassageSpec =
          !isRabat && effectiveNature === 'ramassage_seul' && ramassageSpecifique;
        const res = await calculateCommandePrice({
          bien_id: selectedBienId,
          date_prestation: date,
          heure_prestation: heure,
          creneau,
          reassort: isRabat || reassort === 'aucun' ? null : reassort,
          video: videoOption,
          materiel: materielOption,
          ramassage_specifique: effectiveRamassageSpec,
          menage_inclus: !effectiveRamassageSpec,
        });
        if (!cancelled) {
          setPriceData(res.data);
        }
      } catch (err) {
        if (!cancelled) {
          addToast(getApiErrorMessage(err, 'Erreur lors du calcul du tarif.'), 'error');
        }
      } finally {
        if (!cancelled) setCalculating(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    selectedBienId,
    date,
    heure,
    creneau,
    natureLinge,
    isRabat,
    reassort,
    videoOption,
    materielOption,
    ramassageSpecifique,
    addToast,
  ]);

  const prixEssentiel = Number(config?.prix_reassort_essentiel ?? 49);
  const prixConfort = Number(config?.prix_reassort_confort ?? 79);
  const prixVideo = Number(config?.prix_video ?? 10);
  const prixMateriel = Number(config?.prix_materiel ?? 29);
  const prixRamassageSpec = 50;

  const derogationComplete = !isCutoffInvalid || (forcerHorsDelai && motifDerogation.trim().length > 0);
  const canSubmitOrder =
    canCreateCommande &&
    Boolean(selectedBienId) &&
    !isClientSuspendu &&
    !submitting &&
    derogationComplete;

  const handleSubmit = async (targetStatut: 'confirmee' | 'brouillon') => {
    if (!canCreateCommande) {
      addToast('Votre profil ne dispose pas des droits pour créer une commande.', 'error');
      return;
    }
    if (!selectedBienId || !selectedBien) {
      addToast('Veuillez sélectionner un bien.', 'error');
      return;
    }
    if (isClientSuspendu) {
      addToast('Client suspendu — création de commande bloquée.', 'error');
      return;
    }
    if (isCutoffInvalid && (!canDerogerHorsDelai || !forcerHorsDelai || !motifDerogation.trim())) {
      addToast(
        canDerogerHorsDelai
          ? 'Veuillez activer la dérogation hors délai et saisir un motif obligatoire.'
          : 'Hors délai cut-off — veuillez contacter le Responsable Commercial.',
        'error'
      );
      return;
    }

    const optionsList: OptionCommande[] = [];
    if (!isRabat && reassort === 'essentiel') {
      optionsList.push({ code: 'reassort_essentiel', label: 'Réassort Essentiel', prix: prixEssentiel });
    } else if (!isRabat && reassort === 'confort') {
      optionsList.push({ code: 'reassort_confort', label: 'Réassort Confort', prix: prixConfort });
    }
    if (videoOption) {
      optionsList.push({ code: 'video', label: 'Vidéo avant/après', prix: prixVideo });
    }
    if (materielOption) {
      optionsList.push({ code: 'materiel', label: 'Matériel fourni', prix: prixMateriel });
    }
    const effectiveRamassageSpec = !isRabat && natureLinge === 'ramassage_seul' && ramassageSpecifique;
    if (effectiveRamassageSpec) {
      optionsList.push({
        code: 'ramassage_specifique',
        label: 'Ramassage spécifique',
        prix: prixRamassageSpec,
      });
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        bien: selectedBienId,
        date_prestation: date,
        heure_prestation: heure.length === 5 ? `${heure}:00` : heure,
        creneau,
        nature_linge: isRabat ? 'sans_linge' : natureLinge,
        options: optionsList,
        ramassage_specifique: effectiveRamassageSpec,
        menage_inclus: !effectiveRamassageSpec,
        consigne_ponctuelle: consignePonctuelle.trim(),
        statut: targetStatut,
        source: 'manuel',
      };

      if (isCutoffInvalid && canDerogerHorsDelai && forcerHorsDelai) {
        payload.forcer_hors_delai = true;
        payload.motif_derogation = motifDerogation.trim();
      }

      const res = await createCommandeAirbnb(payload);
      addToast(
        `Commande ${res.data.numero} ${
          targetStatut === 'brouillon' ? 'enregistrée en brouillon' : 'créée et confirmée'
        }.`,
        'success'
      );
      if (res.data.avertissement_premier_passage) {
        addToast(res.data.avertissement_premier_passage, 'warning');
      }
      navigate(`/airbnb/commandes?commandeId=${res.data.id}`);
    } catch (err) {
      addToast(getApiErrorMessage(err, 'Erreur lors de la création de la commande.'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const pricing = priceData?.pricing;

  return (
    <div className="nc-container">
      <div className="nc-banner-presentation">
        <Sparkles size={20} style={{ color: '#0d9488', flexShrink: 0, marginTop: 2 }} />
        <div>
          <div className="nc-banner-presentation-title">
            Saisie d’une commande de turnover Airbnb / Conciergerie
          </div>
          <div style={{ fontSize: '0.82rem', color: '#475569' }}>
            Tarification automatique selon la grille et le seuil des 3 biens. Le coût du linge n’est
            jamais estimé à la saisie : il sera figé après recomptage à la laverie.
          </div>
        </div>
      </div>

      {!canCreateCommande && (
        <div className="nc-banner-alert danger">
          <Lock size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Accès lecture seule :</strong> Votre profil ({role || 'non défini'}) ne permet
            pas de créer des commandes commerciales.
          </div>
        </div>
      )}

      <div className="nc-layout-grid">
        {/* LEFT COLUMN: FORM */}
        <div className="nc-form-col">
          {/* Card 1: Bien & Créneau */}
          <div className="nc-card">
            <div className="nc-card-header">
              <Calendar size={18} color="#00473E" />
              <h3>1. Sélection du bien, date et heure d’intervention</h3>
            </div>
            <div className="nc-card-body">
              <div className="nc-form-group">
                <label className="nc-form-label">
                  Bien actif <span className="req">*</span>
                </label>
                <select
                  className="nc-form-select"
                  value={selectedBienId}
                  onChange={(e) => setSelectedBienId(e.target.value)}
                  disabled={loadingBiens || biens.length === 0}
                >
                  <option value="">
                    {loadingBiens ? 'Chargement des biens...' : '-- Choisir un bien actif --'}
                  </option>
                  {biens.map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.code}] {b.nom_bien || b.quartier} — {b.ville} ({b.quartier}) · {b.client_name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedBien && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
                  {isClientSuspendu && (
                    <div className="nc-banner-alert danger">
                      <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <strong>Client suspendu ({getClientDisplayName(selectedClient)}) :</strong>{' '}
                        La création de commande est bloquée tant que le compte reste suspendu.
                      </div>
                    </div>
                  )}

                  {isRabat && (
                    <div className="nc-banner-alert warning">
                      <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <strong>Rabat : ménage uniquement</strong> — Le module linge et le ramassage
                        sont désactivés sur cette ville. Nature du passage verrouillée sur « Sans linge ».
                      </div>
                    </div>
                  )}

                  {isVilla && (
                    <div className="nc-banner-alert info">
                      <Info size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <strong>Villa / Riad :</strong> 2 intervenantes requises à l’assignation.
                      </div>
                    </div>
                  )}

                  {isFirstPassage && (
                    <div className="nc-banner-alert warning">
                      <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                      <div>
                        <strong>1er passage détecté (0 filet lavé en stock au bureau) :</strong>{' '}
                        Le mode <em>Ramassage seul</em> est recommandé pour initier le cycle de
                        traitement du linge du client.
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="nc-form-grid-3">
                <div className="nc-form-group" style={{ marginBottom: 0 }}>
                  <label className="nc-form-label">
                    Date d’intervention <span className="req">*</span>
                  </label>
                  <input
                    type="date"
                    className="nc-form-input"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                  />
                </div>

                <div className="nc-form-group" style={{ marginBottom: 0 }}>
                  <label className="nc-form-label">
                    Heure sur place <span className="req">*</span>
                  </label>
                  <input
                    type="time"
                    className="nc-form-input"
                    value={heure}
                    onChange={(e) => setHeure(e.target.value)}
                  />
                </div>

                <div className="nc-form-group" style={{ marginBottom: 0 }}>
                  <label className="nc-form-label">Créneau auto-synchronisé</label>
                  <div className="nc-creneau-badge">
                    <Clock size={15} />
                    {creneau === 'matin' ? 'Matin (< 12h00)' : 'Après-midi (≥ 12h00)'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Chaîne du Linge */}
          <div className="nc-card">
            <div className="nc-card-header">
              <Shirt size={18} color="#00473E" />
              <h3>2. Nature du passage linge</h3>
            </div>
            <div className="nc-card-body">
              <div className="nc-nature-grid">
                {[
                  {
                    val: 'depot_ramassage' as NatureLinge,
                    title: 'Dépôt & Ramassage',
                    desc: 'Dépose le filet lavé du passage précédent et ramasse le linge sale.',
                    disabled: isRabat,
                  },
                  {
                    val: 'depot_seul' as NatureLinge,
                    title: 'Dépôt seul',
                    desc: 'Dépose uniquement un filet propre disponible en stock bureau.',
                    disabled: isRabat,
                  },
                  {
                    val: 'ramassage_seul' as NatureLinge,
                    title: 'Ramassage seul',
                    desc: isFirstPassage
                      ? 'Recommandé 1er passage : collecte le linge sale initial.'
                      : 'Collecte le linge sale sans déposer de filet propre.',
                    disabled: isRabat,
                  },
                  {
                    val: 'sans_linge' as NatureLinge,
                    title: 'Sans linge',
                    desc: isRabat
                      ? `Ménage uniquement (obligatoire à ${restrictedCityLabel}).`
                      : 'Turnover ménage sans prestation linge.',
                    disabled: false,
                  },
                ].map((opt) => {
                  const selected = natureLinge === opt.val;
                  return (
                    <div
                      key={opt.val}
                      className={`nc-nature-card ${selected ? 'selected' : ''} ${
                        opt.disabled ? 'disabled' : ''
                      }`}
                      onClick={() => {
                        if (opt.disabled) return;
                        setNatureLinge(opt.val);
                        if (opt.val !== 'ramassage_seul') setRamassageSpecifique(false);
                      }}
                      title={opt.disabled ? `Désactivé à ${restrictedCityLabel} : Casablanca uniquement` : opt.title}
                    >
                      <div className="nc-nature-title">
                        <span>{opt.title}</span>
                        {selected && <CheckCircle2 size={16} color="#0d9488" />}
                      </div>
                      <div className="nc-nature-desc">
                        {opt.disabled ? `Indisponible à ${restrictedCityLabel} (Casablanca uniquement).` : opt.desc}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Card 3: Options exclusives Réassort + Add-ons + Consigne ponctuelle */}
          <div className="nc-card">
            <div className="nc-card-header">
              <Plus size={18} color="#00473E" />
              <h3>3. Réassort (exclusif), Options &amp; Consigne ponctuelle</h3>
            </div>
            <div className="nc-card-body">
              <div className="nc-form-group">
                <label className="nc-form-label">
                  Pack Réassort (choix exclusif{isRabat ? ` — indisponible à ${restrictedCityLabel}` : ''})
                </label>
                <div className="nc-radio-grid">
                  {[
                    {
                      val: 'aucun' as ReassortChoice,
                      label: 'Aucun réassort',
                      price: '0 DH',
                      desc: 'Pas de consommables fournis',
                      disabled: false,
                    },
                    {
                      val: 'essentiel' as ReassortChoice,
                      label: 'Réassort Essentiel',
                      price: `+${prixEssentiel} DH`,
                      desc: '2 papier hygiénique, 2 eaux, 2 cafés + sucre, 2 thés verts, 1 sac-poubelle, recharge savon mains',
                      disabled: isRabat,
                    },
                    {
                      val: 'confort' as ReassortChoice,
                      label: 'Réassort Confort',
                      price: `+${prixConfort} DH`,
                      desc: 'Tout le pack Essentiel + recharge shampoing, après-shampoing et gel douche',
                      disabled: isRabat,
                    },
                  ].map((item) => {
                    const active = reassort === item.val;
                    return (
                      <button
                        key={item.val}
                        type="button"
                        disabled={item.disabled}
                        className={`nc-radio-card ${active ? 'selected' : ''}`}
                        style={item.disabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                        onClick={() => {
                          if (!item.disabled) setReassort(item.val);
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                          <strong style={{ fontSize: '0.86rem', color: '#0f172a' }}>{item.label}</strong>
                          <span
                            style={{
                              fontWeight: 800,
                              color: active ? '#00473E' : '#475569',
                              fontSize: '0.82rem',
                            }}
                          >
                            {item.price}
                          </span>
                        </div>
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                          {item.disabled ? `Indisponible à ${restrictedCityLabel} (Casablanca uniquement)` : item.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="nc-options-list" style={{ marginBottom: '1rem' }}>
                <div
                  className={`nc-option-row ${videoOption ? 'selected' : ''}`}
                  onClick={() => setVideoOption((v) => !v)}
                >
                  <div className="nc-checkbox-custom">
                    {videoOption && <CheckCircle2 size={14} />}
                  </div>
                  <div className="nc-option-info">
                    <div className="nc-option-label">Vidéo avant / après intervention</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Capture vidéo complémentaire transmise après intervention
                    </div>
                  </div>
                  <span className="nc-option-price">+{prixVideo} DH</span>
                </div>

                <div
                  className={`nc-option-row ${materielOption ? 'selected' : ''}`}
                  onClick={() => setMaterielOption((v) => !v)}
                >
                  <div className="nc-checkbox-custom">
                    {materielOption && <CheckCircle2 size={14} />}
                  </div>
                  <div className="nc-option-info">
                    <div className="nc-option-label">Matériel &amp; produits fournis par l’agence</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Lorsque le logement ne dispose pas de produits sur place
                    </div>
                  </div>
                  <span className="nc-option-price">+{prixMateriel} DH</span>
                </div>

                {!isRabat && natureLinge === 'ramassage_seul' && (
                  <div
                    className={`nc-option-row ${ramassageSpecifique ? 'selected' : ''}`}
                    onClick={() => setRamassageSpecifique((v) => !v)}
                  >
                    <div className="nc-checkbox-custom">
                      {ramassageSpecifique && <CheckCircle2 size={14} />}
                    </div>
                    <div className="nc-option-info">
                      <div className="nc-option-label">
                        Ramassage spécifique seul (sans prestation ménage)
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Déplacement dédié du runner (+{prixRamassageSpec} DH) sans facturation ménage
                      </div>
                    </div>
                    <span className="nc-option-price">+{prixRamassageSpec} DH</span>
                  </div>
                )}
              </div>

              <div className="nc-form-group" style={{ marginBottom: 0 }}>
                <label className="nc-form-label">Consigne ponctuelle (uniquement pour ce passage)</label>
                <textarea
                  rows={3}
                  className="nc-form-textarea"
                  placeholder="Ex: Arrivée VIP à 15h00, vérifier particulièrement la terrasse..."
                  value={consignePonctuelle}
                  onChange={(e) => setConsignePonctuelle(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Cut-Off Override for R.C. / Admin when past deadline */}
          {isCutoffInvalid && (
            <div className="nc-derogation-card">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  color: '#92400e',
                  fontWeight: 700,
                }}
              >
                <AlertTriangle size={18} />
                {canDerogerHorsDelai
                  ? 'Dépassement du délai cut-off détecté'
                  : 'Hors délai cut-off — veuillez contacter le Responsable Commercial'}
              </div>
              {cutoffInfo?.message && (
                <div style={{ fontSize: '0.82rem', color: '#78350f' }}>{cutoffInfo.message}</div>
              )}

              {canDerogerHorsDelai && (
                <>
                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontWeight: 700,
                      fontSize: '0.84rem',
                      color: '#0f172a',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={forcerHorsDelai}
                      onChange={(e) => setForcerHorsDelai(e.target.checked)}
                    />
                    Dérogation hors délai (R.C. / Admin)
                  </label>

                  {forcerHorsDelai && (
                    <div className="nc-form-group" style={{ marginBottom: 0 }}>
                      <label className="nc-form-label">
                        Motif de dérogation obligatoire <span className="req">*</span>
                      </label>
                      <textarea
                        rows={2}
                        className="nc-form-textarea"
                        placeholder="Ex: Demande urgente validée par le Responsable Commercial..."
                        value={motifDerogation}
                        onChange={(e) => setMotifDerogation(e.target.value)}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Submit actions */}
          <div className="nc-actions-row">
            <button
              type="button"
              className="nc-btn-draft"
              disabled={!canSubmitOrder}
              onClick={() => handleSubmit('brouillon')}
            >
              <Save size={17} />
              Enregistrer Brouillon
            </button>
            <button
              type="button"
              className="nc-btn-submit"
              style={{ flex: 1 }}
              disabled={!canSubmitOrder}
              onClick={() => handleSubmit('confirmee')}
            >
              <CheckCircle2 size={18} />
              {submitting ? 'Création en cours...' : 'Créer & Confirmer la Commande'}
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: LIVE PRICING & CUT-OFF */}
        <div className="nc-pricing-col">
          <div className="nc-pricing-box">
            <div className="nc-pricing-box-title">
              <ShieldCheck size={18} color="#34d399" />
              <span>Calcul Tarifaire Live</span>
              {calculating && (
                <span style={{ fontSize: '0.72rem', color: '#cbd5e1', marginLeft: 'auto' }}>
                  Calcul...
                </span>
              )}
            </div>

            {pricing ? (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: '0.85rem' }}>
                  {pricing.grille_version && (
                    <span className="cb-pill teal" style={{ fontSize: '0.7rem' }}>
                      Grille : {pricing.grille_version}
                    </span>
                  )}
                  {pricing.tarif_repli_applique && (
                    <span className="cb-pill amber" style={{ fontSize: '0.7rem' }}>
                      Grille Hôte (1–2 biens)
                    </span>
                  )}
                  {!pricing.tarif_repli_applique && (
                    <span className="cb-pill teal" style={{ fontSize: '0.7rem' }}>
                      Grille Conciergerie ({pricing.devise_mention || 'DH HT'})
                    </span>
                  )}
                </div>

                <div className="nc-pricing-rows">
                  <div className="nc-p-row">
                    <span>Prestation ménage ({selectedBien?.typologie || '—'})</span>
                    <strong>{pricing.prix_menage} {pricing.devise_mention || 'DH'}</strong>
                  </div>
                  <div className="nc-p-row">
                    <span>Supplément zone éloignée</span>
                    <strong>{pricing.supplement_zone} {pricing.devise_mention || 'DH'}</strong>
                  </div>
                  <div className="nc-p-row">
                    <span>Options (Réassort / Vidéo / Matériel)</span>
                    <strong>{pricing.prix_options} {pricing.devise_mention || 'DH'}</strong>
                  </div>
                  <div className="nc-p-row linen-row">
                    <span>Chaîne du linge</span>
                    <strong>Non chiffré (après lavage)</strong>
                  </div>
                </div>

                <div className="nc-pricing-total-box">
                  <div className="nc-p-total-lbl">
                    Sous-total ferme {pricing.is_b2b_ht && !pricing.tva_active ? 'HT' : 'TTC'} hors linge
                  </div>
                  <div className="nc-p-total-val">
                    {pricing.total_ttc_hors_linge} {pricing.tva_active ? 'DH TTC' : (pricing.devise_mention || 'DH')}
                  </div>
                  <div className="nc-p-total-sub">
                    Client : {getClientDisplayName(selectedClient) || selectedBien?.client_name || '—'}
                  </div>
                </div>

                {cutoffInfo && (
                  <div className={`nc-cutoff-box ${isCutoffValid ? 'valid' : 'invalid'}`}>
                    <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Clock size={14} />
                      Cut-off : {isCutoffValid ? 'Respecté' : 'Hors délai'}
                    </div>
                    {cutoffInfo.message && <div>{cutoffInfo.message}</div>}
                    {cutoffInfo.cutoff_time && (
                      <div style={{ fontSize: '0.72rem', opacity: 0.9 }}>
                        Limite de saisie : {new Date(cutoffInfo.cutoff_time).toLocaleString('fr-FR')}
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: '0.84rem', color: '#cbd5e1', padding: '1rem 0' }}>
                Sélectionnez un bien, une date et une heure pour afficher le calcul officiel du serveur.
              </div>
            )}

            <div className="nc-pricing-notes" style={{ marginTop: '1rem' }}>
              <Info size={15} />
              <span>
                Règle cut-off : intervention avant 12h00 → saisie/annulation jusqu’à 21h00 la veille ;
                à partir de 12h00 → à tout moment la veille.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
